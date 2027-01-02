import { ApiConventions, AuthContract, Endpoint, InterfaceDesign, Page, UiCommon, type DataDesign, type ProjectInput, type RequirementAnalysis } from '@aipco/blueprint';
import { z } from 'zod';
import { COMMON, rewriteUnlessAi } from '../agents/analysis';
import { sha256, stableJson } from '../../util';
import { askStructured } from '../llm-task';
import { IMPACT_BATCH, IMPACT_SYSTEM, ImpactOut, linkedTo, type LinkWorld, type SemanticChange } from './impact';
import { isAuthPath } from './legacy';
import { calledElsewhere, mergeEndpoints, mergePages, pageDeps, relatedTables, restoreObjects, type ApiObj } from './drift';
import type { AgentContext } from '../types';
import { mapLimit } from '../ux/limit';

/**
 * Agent Thiết kế theo từng module (S2-78): đề lớn không còn một lời gọi khổng lồ cho API và trang của cả web (chạm trần
 * token, trượt G2 là viết lại cả bài). Lượt nền chốt hợp đồng chung; API từng module chạy song song theo tầng phụ thuộc;
 * trang từng module chạy song song; code ghép thành đúng InterfaceDesign như trước nên G2, Dựng khung, UX/UI không đổi.
 */
export const DESIGN_PROMPTS = { core: 'interface-core.v1', api: 'interface-api-module.v1', ui: 'interface-ui-module.v1', impact: 'interface-impact.v1' } as const;

/** Số lời gọi thiết kế cùng lúc (như UX/UI): đủ nhanh mà không chạm giới hạn tốc độ của gói Claude. */
export const DESIGN_CONCURRENCY = 4;

type In<T extends z.ZodType> = z.input<T>;
type Analysis = In<typeof RequirementAnalysis>;
type Mod = Analysis['modules'][number];
type Ep = z.infer<typeof Endpoint>;
type Pg = z.infer<typeof Page>;

const ApiObject = z.object({ name: z.string(), shape: z.string() });
export const CoreOut = z.object({
  defaults: z.record(z.string(), z.string()).default({}),
  api: ApiConventions,
  /** Chỉ endpoint đăng nhập: POST /auth/login, /auth/refresh, GET /auth/me (và /auth/register khi có vai trò customer). */
  endpoints: z.array(Endpoint).default([]),
  ui: UiCommon,
  auth: AuthContract,
  /** Chỉ trang đăng nhập và trang 404. */
  pages: z.array(Page).default([]),
});
export type CoreOut = z.infer<typeof CoreOut>;
const ApiOut = z.object({ endpoints: z.array(Endpoint).default([]), objects: z.array(ApiObject).default([]) });
type ApiOut = z.infer<typeof ApiOut>;
const UiOut = z.object({ pages: z.array(Page).default([]) });
type UiOut = z.infer<typeof UiOut>;

/** Kết quả các lượt của lần thử trước trong cùng lần chạy: làm lại theo cổng thì chỉ hỏi lại phần có lỗi. */
export interface DesignMemo {
  /** Bản ghép lần trước (vị trí pages.N, endpoints.N trong lỗi cổng trỏ vào đây). */
  last?: { endpoints: Ep[]; pages: Pg[] };
  /** Câu trả lời từng phần, mã băm dữ liệu riêng (`h`) và hợp đồng của phần khác mà nó dựa vào (`deps`). Ghi vào bản thiết kế. */
  parts: DesignParts;
}
export type DesignParts = Record<string, { h: string; deps?: string | undefined; out?: unknown }>;
export const newDesignMemo = (): DesignMemo => ({ parts: {} });

export interface ByModuleInput {
  project: ProjectInput;
  analysis: Analysis;
  data: In<typeof DataDesign>;
  answers: Record<string, string>;
  ports: { api: string; frontend: string };
  /** Dữ liệu thêm cho AI: mô hình nghiệp vụ, kiến trúc, luồng màn hình, yêu cầu bổ sung. */
  extra?: { moHinhNghiepVu?: { rules?: { code: string; statement: string; requirements: string[] }[]; states?: unknown[]; entities?: { name: string; module: string }[] }; luongManHinh?: unknown; kienTruc?: unknown; yeuCauBoSung?: string[] };
  /** Yêu cầu bổ sung: module giữ nguyên API và trang của bản trước (không gọi AI). */
  reuse?: { iface: In<typeof InterfaceDesign>; keep: Set<string> };
  /** `parts` của bản thiết kế trước. */
  before?: DesignParts;
  /** Câu trả lời dựng lại từ bản thiết kế chưa có `parts` (L-73), chỉ dùng cho phần chưa ghi. */
  legacy?: DesignParts;
  /** Requirement, quy tắc, trạng thái đổi so với bản đặc tả lúc thiết kế lần trước (L-72). */
  changes?: SemanticChange[];
}

/**
 * Quy tắc chất lượng (S2-157), nối vào prompt lúc gọi AI. Cố ý KHÔNG vào mã băm (hashOf): dự án đã thiết kế giữ nguyên,
 * không tốn token làm lại; module được thiết kế từ nay mới theo.
 */
export const DESIGN_QUALITY: Record<string, string> = {
  [DESIGN_PROMPTS.api]: `
Quy tắc chất lượng, áp cho mọi endpoint phù hợp:
- Mọi endpoint ghi dữ liệu có auth đúng vai trò; chỉ để public khi requirement cho người chưa đăng nhập làm. Dữ liệu riêng của người dùng kiểm quyền sở hữu: của người khác trả 404.
- Endpoint trả danh sách có phân trang và nêu thứ tự sắp xếp.
- Trường chữ người dùng nhập có độ dài tối đa, trường số có khoảng hợp lệ; mỗi ràng buộc có một lỗi 400.
- Giá, tổng tiền, trạng thái, vai trò do server tính hoặc quyết định, không nhận từ client.
- Endpoint nhận file nêu loại được nhận và dung lượng tối đa. Webhook, thanh toán gọi lại nhiều lần vẫn ra một kết quả.
- Không trả mật khẩu, khóa bí mật hay dữ liệu của người khác trong response.`,
  [DESIGN_PROMPTS.ui]: `
Quy tắc chất lượng, áp cho mọi trang phù hợp:
- Trang đọc dữ liệu nêu đủ trạng thái đang tải, trống, lỗi (kèm nút thử lại).
- Thao tác xóa, hủy, hoàn tiền phải xác nhận trước khi xóa hay đổi; nút gửi bị khóa trong lúc đang gửi.
- Ô nhập có nhãn đọc được, lỗi hiện ngay dưới ô; thao tác chính làm được bằng bàn phím.
- Chữ trên màn hình là tiếng Việt đời thường, không hiện mã lỗi, tên trường hay id kỹ thuật.
- Trang dùng được trên điện thoại: bảng nhiều cột chuyển thành thẻ hoặc cuộn trong khung riêng.`,
};

const RULES_API = `- endpoints: id dạng "<module>.<action>" với <module> đúng id module đang thiết kế; path bắt đầu "/" (không gồm /api); auth là public, auth (mọi người đã đăng nhập) hoặc id vai trò có trong roles, nhiều vai trò nối bằng dấu phẩy; requirements là mã R của module; errors liệt kê MỌI lỗi với status + message nguyên văn (field khi là lỗi validate).
- Chỉ thiết kế endpoint mà requirement của module cần; không trùng id hay method+path với "endpointCo".
- objects: object trả về dùng lại nhiều lần mà "quyUoc.objects" chưa có (tên PascalCase).`;

const RULES_UI = `- pages: trang cho requirement của module; route theo đúng requirement và luồng màn hình; auth là guest, public, auth hoặc id vai trò; group là nhóm nghiệp vụ; layout shop|admin|auth|none; apis là id endpoint có trong "endpointCuaModule" hoặc "endpointKhac"; testids cho MỌI phần tử tương tác và mọi giá trị cần kiểm tra; messages nguyên văn; behaviors (điều hướng sau thao tác).
- Không tạo trang đăng nhập hay 404 (đã có); không trùng route trong "routeDaCo"; chỉ thêm trang requirement cần (ngoại lệ: trang chi tiết mở từ danh sách).`;

const coreSystem = (ports: ByModuleInput['ports']) => `${COMMON}

VAI TRÒ: Agent thiết kế, lượt NỀN (hợp đồng chung cho mọi module).
NHIỆM VỤ: quy ước API, mặc định nghiệp vụ, phần chung của giao diện, hợp đồng đăng nhập.
- api.baseUrl = "${ports.api}"; api.objects là object dùng chung nhiều module (User, Pagination…).
- defaults: bảng mặc định nghiệp vụ (tiền, thời gian, số bản ghi mỗi trang…).
- endpoints: CHỈ POST /auth/login (trả accessToken, refreshToken, user), POST /auth/refresh, GET /auth/me; POST /auth/register chỉ khi roles có vai trò kind "customer". Module của các endpoint này là module chứa đăng nhập.
- ui.testids: phần tử dùng chung (header-…, toast-success, toast-error, confirm-dialog, confirm-ok, confirm-cancel, empty-state, empty-state-action, not-found).
- pages: CHỈ trang đăng nhập (route "/login", auth guest, testid login-email, login-password, login-submit, login-error) và trang 404 (route "*", group "core").
- auth: loginEndpoint "/auth/login", registerEndpoint "/auth/register", tokenField "accessToken", loginRoute "/login", registerBody dùng "{{email}}" và "{{password}}", actors lấy đúng tài khoản trong seed (admin, customer, customer2).`;

const apiSystem = (m: Mod) => `${COMMON}

VAI TRÒ: Agent thiết kế module "${m.id}" (${m.name}), lượt API.
NHIỆM VỤ: contract REST cho MỌI requirement của module này, theo quy ước chung đã chốt.
${RULES_API}`;

const uiSystem = (m: Mod) => `${COMMON}

VAI TRÒ: Agent thiết kế module "${m.id}" (${m.name}), lượt trang giao diện.
NHIỆM VỤ: các trang của module dùng đúng các endpoint đã có.
${RULES_UI}`;

/** Tầng phụ thuộc: module chỉ phụ thuộc module tầng trước (API của module trước đã chốt khi tới lượt nó). */
export function levelsOf(mods: Mod[]): Mod[][] {
  const ids = new Set(mods.map((m) => m.id));
  const level = new Map<string, number>();
  const visit = (m: Mod, seen: string[]): number => {
    if (level.has(m.id)) return level.get(m.id)!;
    if (seen.includes(m.id)) return 0;
    const deps = (m.dependsOn ?? []).filter((d) => ids.has(d) && d !== m.id).map((d) => visit(mods.find((x) => x.id === d)!, [...seen, m.id]) + 1);
    const l = Math.max(0, ...deps);
    level.set(m.id, l);
    return l;
  };
  for (const m of mods) visit(m, []);
  const out: Mod[][] = [];
  for (const m of mods) (out[level.get(m.id)!] ??= []).push(m);
  return out.filter(Boolean);
}

const compact = (e: Ep) => ({ id: e.id, module: e.module, method: e.method, path: e.path, auth: e.auth });

/** Module sở hữu một trang theo requirement (nhiều requirement nhất; hòa thì module đứng trước); không có thì trang chung. */
export function pageModule(p: { requirements?: string[] }, mods: Mod[]): string | null {
  let best: string | null = null;
  let n = 0;
  for (const m of mods) {
    const k = (p.requirements ?? []).filter((r) => (m.requirements ?? []).includes(r)).length;
    if (k > n) [best, n] = [m.id, k];
  }
  return best;
}

/** Gán dòng phản hồi (lỗi cổng G2) về module: theo id endpoint, route trang, mã requirement; không gán được thì về lượt nền. */
export function routeFeedback(lines: string[], o: { mods: Mod[]; endpoints: Ep[]; pages: Pg[] }): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (k: string, l: string) => out.set(k, [...(out.get(k) ?? []), l]);
  const epMod = new Map(o.endpoints.map((e) => [e.id, e.module]));
  const pgMod = new Map(o.pages.map((p) => [p.route, pageModule(p, o.mods) ?? 'core']));
  const reqMod = new Map(o.mods.flatMap((m) => (m.requirements ?? []).map((r) => [r, m.id] as const)));
  for (const l of lines) {
    const hits = new Set<string>();
    for (const m of l.matchAll(/\b[a-z][a-zA-Z0-9-]*\.[a-zA-Z0-9-]+\b/g)) if (epMod.has(m[0])) hits.add(epMod.get(m[0])!);
    for (const m of l.matchAll(/(?:^|[\s"'`(])(\/[^\s"'`),;]*)/g)) if (pgMod.has(m[1]!)) hits.add(pgMod.get(m[1]!)!);
    for (const m of l.matchAll(/\bR\d{2,}\b/g)) if (reqMod.has(m[0])) hits.add(reqMod.get(m[0])!);
    // Vị trí trong bản ghép (cổng chữ bị cấm, zod): pages.3, endpoints.12.
    for (const m of l.matchAll(/\b(pages|endpoints)\.(\d+)\b/g)) {
      const k = Number(m[2]);
      if (m[1] === 'pages' && o.pages[k]) hits.add(pgMod.get(o.pages[k]!.route) ?? 'core');
      if (m[1] === 'endpoints' && o.endpoints[k]) hits.add(o.endpoints[k]!.module);
    }
    if (!hits.size) add('core', l);
    for (const h of hits) add(h, l);
  }
  return out;
}

const FIX_API = `
- Đang SỬA LỆCH: "apiHienTai" đã thiết kế, "bangLienQuan" là bảng của module khác vừa đổi. Trả lại các endpoint trong apiHienTai, chỉ sửa chỗ lệch; giữ nguyên id, method, path, auth; không thêm endpoint.`;
const FIX_UI = `
- Đang SỬA LỆCH: "trangHienTai" đã thiết kế, "endpointKhacDangDung" là hợp đồng mới của API module khác mà các trang này gọi ("khongCon": API đó đã bỏ, dùng API khác trong endpointKhac). Trả lại các trang trong trangHienTai, chỉ sửa chỗ lệch; giữ nguyên route, tên, testid, thông báo còn đúng; không thêm trang.`;

const quiet = (ctx: AgentContext, feedback: string[]): AgentContext => (feedback.length ? { ...ctx, feedback } : { ...ctx, feedback: [], level: 'normal' });

const hashOf = (version: string, system: string, data: unknown) => sha256(stableJson({ version, system, data }));

/** Dấu vân tay của lượt nền: đổi là mọi module phải thiết kế lại. */
export function coreHash(o: Pick<ByModuleInput, 'project' | 'analysis' | 'data' | 'answers' | 'ports'>): string {
  const modules = o.analysis.modules.filter((m) => !m.internal).map((m) => m.id);
  return hashOf(DESIGN_PROMPTS.core, coreSystem(o.ports), { ten: o.project.name, vaiTro: o.analysis.roles, accounts: o.data.seed.accounts, modules, traLoi: o.answers });
}

export async function designByModule(ctx: AgentContext, o: ByModuleInput, memo: DesignMemo = newDesignMemo()): Promise<In<typeof InterfaceDesign>> {
  const mods = o.analysis.modules.filter((m) => !m.internal);
  const keep = o.reuse?.keep ?? new Set<string>();
  const prev = o.reuse?.iface;
  // Module nội bộ không được thiết kế: API của chúng (nếu bản trước có) phải được giữ.
  const hidden = new Set(o.analysis.modules.filter((m) => m.internal).map((m) => m.id));
  const reqs = (m: Mod) => o.analysis.requirements.filter((r) => (m.requirements ?? []).includes(r.id));
  // Phản hồi của lần thử trước: chỉ phần được nêu hỏi lại (phần khác dùng kết quả đã có, không tốn token).
  const fb = routeFeedback(ctx.feedback, { mods, endpoints: memo.last?.endpoints ?? [], pages: memo.last?.pages ?? [] });
  const redo = (k: string) => !!fb.get(k)?.length;
  // Phần có dữ liệu riêng không đổi so với lần trước thì giữ (L-70). Mã băm không tính danh sách API, trang của module khác
  // (đổi một module là đổi mọi mã băm); phần phụ thuộc module khác nằm ở `deps`, lệch thì chỉ sửa chỗ lệch (L-71).
  const stored = { ...o.before, ...memo.parts };
  const prior = <T>(part: string, h: string, schema: z.ZodType<T>, k: string): { out: T; deps: string | undefined } | null => {
    const p = stored[part] ?? o.legacy?.[part];
    if (!p || (stored[part] && p.h !== h) || redo(k)) return null;
    const r = schema.safeParse(p.out);
    return r.success ? { out: r.data, deps: p.deps } : null;
  };
  const ask = <T>(k: string, promptVersion: string, system: string, schema: z.ZodType<T>, data: unknown, maxTokens = 32_000) =>
    askStructured(quiet(ctx, fb.get(k) ?? []), { promptVersion, system: system + (DESIGN_QUALITY[promptVersion] ?? ''), schema, data, maxTokens });

  // 1. Lượt nền.
  let core: CoreOut;
  if (prev && !redo('core')) {
    core = CoreOut.parse({ defaults: prev.defaults, api: prev.api, endpoints: prev.endpoints.filter((e) => isAuthPath(e) || hidden.has(e.module)), ui: prev.ui, auth: prev.auth, pages: prev.pages.filter((p) => pageModule(p, mods) === null) });
  } else {
    const data = { duAn: o.project, vaiTro: o.analysis.roles, seed: { accounts: o.data.seed.accounts }, modules: mods.map((m) => ({ id: m.id, name: m.name, requirements: m.requirements ?? [] })), traLoi: o.answers };
    const h = coreHash(o);
    core = prior('core', h, CoreOut, 'core')?.out ?? (await ask('core', DESIGN_PROMPTS.core, coreSystem(o.ports), CoreOut, data, 16_000));
    memo.parts.core = { h, out: core };
  }

  // 2. API từng module theo tầng phụ thuộc, song song trong tầng.
  const seen = new Set(Object.keys(memo.parts));
  /** API giữ lại nguyên từ bản trước (ứng viên kiểm ảnh hưởng) và API chỉ được sửa một phần (trang cũng chỉ sửa theo). */
  const keptAsIs = new Set<string>();
  const aligned = new Set<string>();
  const apis = new Map<string, ApiOut>();
  const known: Ep[] = [...core.endpoints];
  const keptApi = (m: Mod): ApiOut => ({ endpoints: (prev?.endpoints ?? []).filter((e) => e.module === m.id) as Ep[], objects: [] });
  for (const m of mods) if (keep.has(m.id)) known.push(...keptApi(m).endpoints);
  const entities = (m: Mod) => o.data.entities.filter((e) => (m.entities ?? []).includes(e.name));
  for (const level of levelsOf(mods)) {
    const got = await mapLimit(level, DESIGN_CONCURRENCY, async (m) => {
      if (keep.has(m.id)) {
        keptAsIs.add(m.id);
        return [m.id, keptApi(m)] as const;
      }
      const mine = new Set(m.requirements ?? []);
      const data = {
        duAn: { name: o.project.name },
        module: { id: m.id, name: m.name, responsibility: m.responsibility, dependsOn: m.dependsOn ?? [] },
        requirements: reqs(m),
        vaiTro: o.analysis.roles,
        enums: o.data.enums ?? [],
        bang: entities(m),
        bangKhac: o.data.entities.filter((e) => !(m.entities ?? []).includes(e.name)).map((e) => e.name),
        quyTac: (o.extra?.moHinhNghiepVu?.rules ?? []).filter((b) => b.requirements.some((x) => mine.has(x))),
        quyUoc: core.api,
        macDinh: core.defaults,
        endpointCo: known.map(compact),
        traLoi: o.answers,
        ...(o.extra?.yeuCauBoSung ? { yeuCauBoSung: o.extra.yeuCauBoSung } : {}),
      };
      const part = `api:${m.id}`;
      const h = hashOf(DESIGN_PROMPTS.api, apiSystem(m), { ...data, endpointCo: undefined });
      const related = relatedTables(o.data.entities, m.entities ?? []);
      const deps = sha256(stableJson(related));
      const old = prior(part, h, ApiOut, m.id);
      let r: ApiOut;
      if (!old) r = await ask(m.id, DESIGN_PROMPTS.api, apiSystem(m), ApiOut, data);
      else if (old.deps === undefined || old.deps === deps) {
        r = old.out;
        if (!seen.has(part)) keptAsIs.add(m.id);
      } else {
        aligned.add(m.id);
        const fix = await ask(m.id, DESIGN_PROMPTS.api, apiSystem(m) + FIX_API, ApiOut, { ...data, apiHienTai: old.out.endpoints, bangLienQuan: related });
        r = { endpoints: mergeEndpoints(old.out.endpoints as Ep[], fix.endpoints as Ep[]), objects: [...fix.objects, ...old.out.objects.filter((x) => !fix.objects.some((y) => y.name === x.name))] };
      }
      // Endpoint luôn thuộc đúng module đang thiết kế.
      const fixed = { ...r, endpoints: r.endpoints.map((e) => ({ ...e, module: m.id })) };
      memo.parts[part] = { h, deps, out: fixed };
      return [m.id, fixed] as const;
    });
    for (const [id, r] of got) {
      apis.set(id, r);
      known.push(...r.endpoints);
    }
  }

  const keptUi = (m: Mod): UiOut => ({ pages: (prev?.pages ?? []).filter((p) => pageModule(p, mods) === m.id) as Pg[] });
  // Trang đã có của lần trước (trong bản thiết kế hoặc lần thử trước).
  const storedPages = (m: Mod) => (keep.has(m.id) ? keptUi(m).pages : ((UiOut.safeParse((stored[`ui:${m.id}`] ?? o.legacy?.[`ui:${m.id}`])?.out).data?.pages ?? []) as Pg[]));

  // 3. Nghiệp vụ đổi: hỏi một lần xem phần giữ lại nào sai; không đổi hoặc không phần nào dính tới thì không gọi (L-72).
  const why = new Map<string, string>();
  if (o.changes?.length) {
    const changes = o.changes;
    const domain = o.extra?.moHinhNghiepVu;
    const all = [...known];
    const owner = new Map(mods.flatMap((m) => (m.entities ?? []).map((e) => [e, m.id] as const)));
    const world: LinkWorld = {
      dependsOn: new Map(mods.map((m) => [m.id, m.dependsOn ?? []])),
      calls: new Map(mods.map((m) => [m.id, storedPages(m).flatMap((p) => p.apis ?? []).flatMap((id) => all.find((e) => e.id === id)?.module ?? [])])),
      tables: new Map(mods.map((m) => [m.id, relatedTables(o.data.entities, m.entities ?? []).flatMap((t) => owner.get(t.name) ?? [])])),
      text: new Map(mods.map((m) => [m.id, JSON.stringify([reqs(m), (domain?.rules ?? []).filter((b) => b.requirements.some((r) => (m.requirements ?? []).includes(r)))])])),
      names: new Map(mods.map((m) => [m.id, (domain?.entities ?? []).filter((e) => e.module === m.id).map((e) => e.name)])),
    };
    const touching = (m: Mod) => changes.filter((c) => linkedTo(m.id, c, world));
    const candidates = mods.flatMap((m) => {
      if (!touching(m).length) return [];
      const api = keptAsIs.has(m.id) ? [{ module: m.id, phan: 'api' as const, api: (apis.get(m.id)?.endpoints.length ? apis.get(m.id)!.endpoints : keptApi(m).endpoints).map((e) => ({ id: e.id, auth: e.auth, summary: e.summary, body: e.body, errors: e.errors })) }] : [];
      const pages = !seen.has(`ui:${m.id}`) ? storedPages(m) : [];
      const ui = pages.length ? [{ module: m.id, phan: 'ui' as const, trang: pages.map((p) => ({ route: p.route, name: p.name, description: p.description, behaviors: p.behaviors, messages: p.messages, testids: p.testids })) }] : [];
      return [...api, ...ui];
    });
    for (let k = 0; k < candidates.length; k += IMPACT_BATCH) {
      const phan = candidates.slice(k, k + IMPACT_BATCH);
      const asked = new Set(phan.flatMap((p) => touching(mods.find((m) => m.id === p.module)!).map((c) => c.ma)));
      // Lượt kiểm thêm: hỏng (sai định dạng, bị cắt) thì bỏ qua và báo, không làm trượt cả việc Thiết kế (L-74).
      const out = await askStructured(quiet(ctx, []), { promptVersion: DESIGN_PROMPTS.impact, system: IMPACT_SYSTEM, schema: ImpactOut, data: { thayDoi: changes.filter((c) => asked.has(c.ma)), phan }, maxTokens: 4_000 }).catch(rewriteUnlessAi);
      if (!out) {
        ctx.progress?.(`bỏ qua lượt kiểm ảnh hưởng chéo của ${phan.length} phần (AI trả sai): nên soát tay`);
        continue;
      }
      for (const x of out.canSua) if (phan.some((p) => p.module === x.module && p.phan === x.phan)) why.set(`${x.phan}:${x.module}`, x.lyDo);
    }
  }
  const reason = (k: string, id: string) => (why.has(`${k}:${id}`) ? { thayDoiNghiepVu: o.changes!.filter((c) => c.modules.length), lyDo: why.get(`${k}:${id}`) } : {});

  // API bị nêu: sửa đúng chỗ, trang của module đó cũng chỉ sửa theo.
  await mapLimit(mods.filter((m) => why.has(`api:${m.id}`)), DESIGN_CONCURRENCY, async (m) => {
    const cur = apis.get(m.id)?.endpoints.length ? apis.get(m.id)!.endpoints : keptApi(m).endpoints;
    const fix = await ask(m.id, DESIGN_PROMPTS.api, apiSystem(m) + FIX_API, ApiOut, { module: { id: m.id, name: m.name }, requirements: reqs(m), quyUoc: core.api, apiHienTai: cur, ...reason('api', m.id) });
    const merged = mergeEndpoints(cur as Ep[], fix.endpoints as Ep[], true);
    apis.set(m.id, { endpoints: merged, objects: [...fix.objects, ...(apis.get(m.id)?.objects ?? []).filter((x) => !fix.objects.some((y) => y.name === x.name))] });
    const at = memo.parts[`api:${m.id}`];
    if (at) memo.parts[`api:${m.id}`] = { ...at, out: apis.get(m.id) };
    for (const e of merged) {
      const n = known.findIndex((x) => x.id === e.id);
      if (n >= 0) known[n] = e;
    }
    aligned.add(m.id);
  });

  // 4. Trang từng module, song song (đã có đủ API của mọi module).
  const endpoints = dedupeEndpoints(known);
  let objects: ApiObj[] = [...core.api.objects];
  for (const m of mods) {
    for (const ob of apis.get(m.id)?.objects ?? []) {
      const at = objects.findIndex((x) => x.name === ob.name);
      if (at < 0) objects.push(ob);
      // Yêu cầu bổ sung: `quyUoc` chép từ bản trước, hình dạng mới của module vừa làm lại phải thắng.
      else if (prev && !keep.has(m.id)) objects[at] = ob;
    }
  }
  const previous = [...Object.values(o.before ?? {}), ...Object.values(o.legacy ?? {})].flatMap((p) => ApiOut.safeParse(p.out).data?.objects ?? []);
  objects = restoreObjects(objects, endpoints, previous);

  const routes = [...core.pages.map((p) => p.route), ...mods.filter((m) => keep.has(m.id)).flatMap((m) => keptUi(m).pages.map((p) => p.route))];
  const uis = await mapLimit(mods, DESIGN_CONCURRENCY, async (m) => {
    const data = {
      duAn: { name: o.project.name },
      module: { id: m.id, name: m.name },
      requirements: reqs(m),
      vaiTro: o.analysis.roles,
      endpointCuaModule: endpoints.filter((e) => e.module === m.id),
      endpointKhac: endpoints.filter((e) => e.module !== m.id).map(compact),
      uiChung: core.ui,
      auth: { loginRoute: core.auth.loginRoute },
      routeDaCo: routes,
      luongManHinh: o.extra?.luongManHinh ?? [],
      frontendUrl: o.ports.frontend,
      ...(o.extra?.yeuCauBoSung ? { yeuCauBoSung: o.extra.yeuCauBoSung } : {}),
    };
    const align = async (pages: Pg[]) => {
      const fix = await ask(m.id, DESIGN_PROMPTS.ui, uiSystem(m) + FIX_UI, UiOut, { ...data, trangHienTai: pages, endpointKhacDangDung: calledElsewhere(pages, endpoints, m.id), ...reason('ui', m.id) });
      const gone = calledElsewhere(pages, endpoints, m.id).some((c) => 'khongCon' in c);
      return { pages: mergePages(pages, fix.pages as Pg[], why.has(`ui:${m.id}`) || gone) };
    };
    if (keep.has(m.id)) {
      const kept = keptUi(m);
      const same = pageDeps(kept.pages, prev!.endpoints as Ep[], prev!.api.objects ?? [], m.id) === pageDeps(kept.pages, endpoints, objects, m.id);
      return same && !why.has(`ui:${m.id}`) ? kept : align(kept.pages);
    }
    const part = `ui:${m.id}`;
    const h = hashOf(DESIGN_PROMPTS.ui, uiSystem(m), { ...data, endpointKhac: undefined, routeDaCo: undefined, luongManHinh: undefined });
    const old = prior(part, h, UiOut, m.id);
    let r: UiOut;
    // API của chính module chỉ sửa một phần, hoặc trang bị nêu: sửa trang đã có, không thiết kế lại.
    const mending = (why.has(`ui:${m.id}`) || aligned.has(m.id)) && !redo(m.id) ? storedPages(m) : [];
    if (mending.length) r = await align(mending);
    else if (!old) r = await ask(m.id, DESIGN_PROMPTS.ui, uiSystem(m), UiOut, data);
    else if (old.deps === undefined || old.deps === pageDeps(old.out.pages as Pg[], endpoints, objects, m.id)) r = old.out;
    else r = await align(old.out.pages as Pg[]);
    memo.parts[part] = { h, deps: pageDeps(r.pages as Pg[], endpoints, objects, m.id), out: r };
    return r;
  });

  const pages = dedupePages([...core.pages, ...uis.flatMap((u) => u.pages)]);
  memo.last = { endpoints, pages };
  return { defaults: core.defaults, api: { ...core.api, objects }, endpoints, ui: core.ui, pages, auth: core.auth };
}

/** Bỏ endpoint trùng id hoặc trùng method+path (giữ bản đầu: nền, rồi module theo thứ tự). */
export function dedupeEndpoints(xs: Ep[]): Ep[] {
  const ids = new Set<string>();
  const routes = new Set<string>();
  return xs.filter((e) => {
    const r = `${e.method} ${e.path}`;
    if (ids.has(e.id) || routes.has(r)) return false;
    ids.add(e.id);
    routes.add(r);
    return true;
  });
}

/** Bỏ trang trùng route (giữ bản đầu). */
export function dedupePages(xs: Pg[]): Pg[] {
  const seen = new Set<string>();
  return xs.filter((p) => (seen.has(p.route) ? false : (seen.add(p.route), true)));
}

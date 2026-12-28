import { ApiConventions, AuthContract, Endpoint, InterfaceDesign, Page, UiCommon, type DataDesign, type ProjectInput, type RequirementAnalysis } from '@aipco/blueprint';
import { z } from 'zod';
import { COMMON } from '../agents/analysis';
import { sha256, stableJson } from '../../util';
import { askStructured } from '../llm-task';
import type { AgentContext } from '../types';
import { mapLimit } from '../ux/limit';

/**
 * Agent Thiết kế theo từng module (S2-78): đề lớn không còn một lời gọi khổng lồ cho API và trang của cả web (chạm trần
 * token, trượt G2 là viết lại cả bài). Lượt nền chốt hợp đồng chung; API từng module chạy song song theo tầng phụ thuộc;
 * trang từng module chạy song song; code ghép thành đúng InterfaceDesign như trước nên G2, Dựng khung, UX/UI không đổi.
 */
export const DESIGN_PROMPTS = { core: 'interface-core.v1', api: 'interface-api-module.v1', ui: 'interface-ui-module.v1' } as const;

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
  core?: CoreOut;
  /** Bản ghép lần trước (vị trí pages.N, endpoints.N trong lỗi cổng trỏ vào đây). */
  last?: { endpoints: Ep[]; pages: Pg[] };
  api: Map<string, ApiOut>;
  ui: Map<string, UiOut>;
  /** Câu trả lời từng phần kèm mã băm dữ liệu riêng của phần đó: ghi vào bản thiết kế để lần sau giữ phần không đổi. */
  parts: DesignParts;
}
export type DesignParts = Record<string, { h: string; out?: unknown }>;
export const newDesignMemo = (): DesignMemo => ({ api: new Map(), ui: new Map(), parts: {} });

export interface ByModuleInput {
  project: ProjectInput;
  analysis: Analysis;
  data: In<typeof DataDesign>;
  answers: Record<string, string>;
  ports: { api: string; frontend: string };
  /** Dữ liệu thêm cho AI: mô hình nghiệp vụ, kiến trúc, luồng màn hình, yêu cầu bổ sung. */
  extra?: { moHinhNghiepVu?: { rules?: { code: string; statement: string; requirements: string[] }[]; states?: unknown[] }; luongManHinh?: unknown; kienTruc?: unknown; yeuCauBoSung?: string[] };
  /** Yêu cầu bổ sung: module giữ nguyên API và trang của bản trước (không gọi AI). */
  reuse?: { iface: In<typeof InterfaceDesign>; keep: Set<string> };
  /** `parts` của bản thiết kế trước. */
  before?: DesignParts;
}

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

const quiet = (ctx: AgentContext, feedback: string[]): AgentContext => (feedback.length ? { ...ctx, feedback } : { ...ctx, feedback: [], level: 'normal' });

export async function designByModule(ctx: AgentContext, o: ByModuleInput, memo: DesignMemo = newDesignMemo()): Promise<In<typeof InterfaceDesign>> {
  const mods = o.analysis.modules.filter((m) => !m.internal);
  const keep = o.reuse?.keep ?? new Set<string>();
  const prev = o.reuse?.iface;
  const reqs = (m: Mod) => o.analysis.requirements.filter((r) => (m.requirements ?? []).includes(r.id));
  // Phản hồi của lần thử trước: chỉ phần được nêu hỏi lại (phần khác dùng kết quả đã có, không tốn token).
  const fb = routeFeedback(ctx.feedback, { mods, endpoints: memo.last?.endpoints ?? [], pages: memo.last?.pages ?? [] });
  const redo = (k: string) => !!fb.get(k)?.length;
  // Phần có dữ liệu riêng không đổi so với bản trước thì giữ (L-70). Mã băm không tính danh sách API, trang của module khác
  // (đổi một module là đổi mọi mã băm); chỗ lệch giữa module do cổng G2 bắt và gửi về đúng module.
  const prior = <T>(part: string, h: string, schema: z.ZodType<T>, k: string): T | null => {
    const p = o.before?.[part];
    if (p?.h !== h || redo(k)) return null;
    const r = schema.safeParse(p.out);
    if (!r.success) return null;
    memo.parts[part] = p;
    return r.data;
  };
  const hashOf = (version: string, system: string, data: unknown) => sha256(stableJson({ version, system, data }));

  // 1. Lượt nền.
  let core: CoreOut;
  if (prev && !redo('core')) {
    core = CoreOut.parse({ defaults: prev.defaults, api: prev.api, endpoints: [], ui: prev.ui, auth: prev.auth, pages: prev.pages.filter((p) => pageModule(p, mods) === null) });
  } else if (memo.core && !redo('core')) {
    core = memo.core;
  } else {
    const h = hashOf(DESIGN_PROMPTS.core, coreSystem(o.ports), { ten: o.project.name, vaiTro: o.analysis.roles, accounts: o.data.seed.accounts, modules: mods.map((m) => m.id), traLoi: o.answers });
    core =
      prior('core', h, CoreOut, 'core') ??
      (await askStructured(quiet(ctx, fb.get('core') ?? []), {
        promptVersion: DESIGN_PROMPTS.core,
        system: coreSystem(o.ports),
        schema: CoreOut,
        data: { duAn: o.project, vaiTro: o.analysis.roles, seed: { accounts: o.data.seed.accounts }, modules: mods.map((m) => ({ id: m.id, name: m.name, requirements: m.requirements ?? [] })), traLoi: o.answers },
        maxTokens: 16_000,
      }));
    memo.core = core;
    memo.parts.core = { h, out: core };
  }

  // 2. API từng module theo tầng phụ thuộc, song song trong tầng.
  const known: Ep[] = [...core.endpoints];
  const keptApi = (m: Mod): ApiOut => ({ endpoints: (prev?.endpoints ?? []).filter((e) => e.module === m.id) as Ep[], objects: [] });
  for (const m of mods) if (keep.has(m.id)) known.push(...keptApi(m).endpoints);
  const entities = (m: Mod) => o.data.entities.filter((e) => (m.entities ?? []).includes(e.name));
  for (const level of levelsOf(mods)) {
    const got = await mapLimit(level, DESIGN_CONCURRENCY, async (m) => {
      if (keep.has(m.id)) return [m.id, keptApi(m)] as const;
      if (memo.api.has(m.id) && !redo(m.id)) return [m.id, memo.api.get(m.id)!] as const;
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
      const h = hashOf(DESIGN_PROMPTS.api, apiSystem(m), { ...data, endpointCo: undefined });
      const r =
        prior(`api:${m.id}`, h, ApiOut, m.id) ??
        (await askStructured(quiet(ctx, fb.get(m.id) ?? []), { promptVersion: DESIGN_PROMPTS.api, system: apiSystem(m), schema: ApiOut, data, maxTokens: 32_000 }));
      // Endpoint luôn thuộc đúng module đang thiết kế.
      const fixed = { ...r, endpoints: r.endpoints.map((e) => ({ ...e, module: m.id })) };
      memo.api.set(m.id, fixed);
      memo.parts[`api:${m.id}`] = { h, out: fixed };
      return [m.id, fixed] as const;
    });
    for (const [, r] of got) known.push(...r.endpoints);
  }

  // 3. Trang từng module, song song (đã có đủ API của mọi module).
  const endpoints = dedupeEndpoints(known);
  const keptUi = (m: Mod): UiOut => ({ pages: (prev?.pages ?? []).filter((p) => pageModule(p, mods) === m.id) as Pg[] });
  const routes = [...core.pages.map((p) => p.route), ...mods.filter((m) => keep.has(m.id)).flatMap((m) => keptUi(m).pages.map((p) => p.route))];
  const uis = await mapLimit(mods, DESIGN_CONCURRENCY, async (m) => {
    if (keep.has(m.id)) return keptUi(m);
    if (memo.ui.has(m.id) && !redo(m.id)) return memo.ui.get(m.id)!;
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
    const h = hashOf(DESIGN_PROMPTS.ui, uiSystem(m), { ...data, endpointKhac: undefined, routeDaCo: undefined, luongManHinh: undefined });
    const r =
      prior(`ui:${m.id}`, h, UiOut, m.id) ??
      (await askStructured(quiet(ctx, fb.get(m.id) ?? []), { promptVersion: DESIGN_PROMPTS.ui, system: uiSystem(m), schema: UiOut, data, maxTokens: 32_000 }));
    memo.ui.set(m.id, r);
    memo.parts[`ui:${m.id}`] = { h, out: r };
    return r;
  });

  const objects = [...core.api.objects];
  for (const m of mods) for (const ob of memo.api.get(m.id)?.objects ?? []) if (!objects.some((x) => x.name === ob.name)) objects.push(ob);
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

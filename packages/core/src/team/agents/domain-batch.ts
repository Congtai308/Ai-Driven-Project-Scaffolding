import { DomainModel, type Confirmed, type Extracted, type SpecDoc } from '@aipco/contracts';
import { z } from 'zod';
import { askStructured } from '../llm-task';
import type { AgentContext } from '../types';
import { mapLimit } from '../ux/limit';
import { COMMON, extractedData } from './analysis';
import { batchQuery, docsFor } from './relevant';

/**
 * Mô hình nghiệp vụ theo module khi đề lớn (S2-79): một lượt nền (vai trò, danh mục bảng có mã ENT- và module) rồi mỗi
 * module một lượt song song (trường, quyền, quy tắc, trạng thái của chính module). Đề nhỏ vẫn một lượt như cũ.
 */
export const DOMAIN_BATCH_PROMPTS = { core: 'domain-core.v1', module: 'domain-module.v2' } as const;

/** Từ bấy nhiêu module trở lên thì chia theo module. */
export const DOMAIN_MODULES = 6;
const DOMAIN_CONCURRENCY = 4;

const Entity = DomainModel.shape.entities.element;
const CoreOut = z.object({ roles: DomainModel.shape.roles, catalog: z.array(Entity.pick({ code: true, name: true, module: true, description: true })).min(1) });
const ModuleOut = z.object({
  entities: z.array(Entity).default([]),
  permissions: DomainModel.shape.permissions,
  rules: z.array(z.object({ code: z.string(), statement: z.string().trim().min(1), requirements: z.array(z.string()).default([]) })).default([]),
  states: DomainModel.shape.states,
});
type ModuleOut = z.infer<typeof ModuleOut>;

// Hàm (không phải hằng): tránh đọc COMMON lúc nạp module khi analysis.ts và file này nạp vòng nhau.
const rules = () => `- roles: mã ROLE-… viết HOA; kind: guest (chưa đăng nhập), customer (người dùng cuối có tài khoản), staff (nhân viên vận hành), admin (quản trị hệ thống).
- entities: mã ENT-… viết HOA; fields camelCase, không liệt kê id và thời điểm tạo/sửa; type ∈ text|longtext|int|money|bool|datetime|enum|ref; rule ghi độ dài, định dạng, các giá trị enum, hoặc mã ENT- được tham chiếu (với ref).`;

const coreSystem = () => `${COMMON}

VAI TRÒ: Agent Mô hình nghiệp vụ, lượt NỀN (đề lớn, chia theo module).
NHIỆM VỤ: vai trò và DANH MỤC bảng cho cả đề (chưa viết trường).
${rules()}
- roles: MỌI mã ROLE- xuất hiện trong requirements.
- catalog: mỗi bảng một dòng (code, name, module là module của chức năng sở hữu dữ liệu, description một câu). Không bỏ sót bảng nào requirement cần; mỗi bảng thuộc đúng một module.`;

const moduleSystem = (m: string) => `${COMMON}

VAI TRÒ: Agent Mô hình nghiệp vụ, lượt module "${m}" (đề lớn, chia theo module).
NHIỆM VỤ: chi tiết mô hình nghiệp vụ của RIÊNG module này, theo vai trò và danh mục bảng đã chốt.
${rules()}
- entities: viết đủ trường cho MỌI bảng của module trong "danhMucBang" (giữ đúng code, module); ref chỉ tới mã ENT- có trong danh mục.
- permissions: với MỖI requirement của module, liệt kê các vai trò được phép (role, requirement).
- rules: quy tắc nghiệp vụ có số cụ thể, gắn requirement của module; code tạm BR-01, BR-02… (AIPSO đánh lại mã cho cả đề).
  - Con số, thông báo trong ngoặc kép, tên trạng thái và vai trò trong statement chép NGUYÊN VĂN từ requirement; requirement và tài liệu khác nhau thì theo requirement.
  - Nhắc tới quy tắc khác thì viết ra nội dung của nó, không ghi mã BR (mã BR trong tài liệu là mã khác).
- states: vòng đời trạng thái (mã ST-…) cho bảng của module có trạng thái; trạng thái đầu là trạng thái khởi tạo; transitions ghi vai trò (by) và requirement.`;

export async function domainByModule(ctx: AgentContext, o: { confirmed: Confirmed; spec: SpecDoc; extracted?: Extracted }): Promise<DomainModel> {
  const quiet: AgentContext = { ...ctx, feedback: [], level: 'normal' };
  const moduleOf = new Map(o.confirmed.features.map((f) => [f.id, f.module]));
  const modules = [...new Set(o.confirmed.features.map((f) => f.module))];
  const docs = (query: string) => (o.extracted ? { taiLieu: extractedData(docsFor(o.extracted, query)) } : {});
  const core = await askStructured(quiet, {
    promptVersion: DOMAIN_BATCH_PROMPTS.core,
    system: coreSystem(),
    schema: CoreOut,
    data: { modules, chucNang: o.confirmed.features.map((f) => ({ id: f.id, name: f.name, module: f.module })), requirements: o.spec.requirements.map((r) => ({ id: r.id, title: r.title, featureId: r.featureId, roles: r.roles, db: r.db })), ...docs(`${batchQuery(o.confirmed.features)} dữ liệu bảng trường vai trò trạng thái`) },
    maxTokens: 16_000,
    fresh: ctx.stuck,
  });
  const catalog = core.catalog;
  const codes = new Set(catalog.map((e) => e.code));
  // Module có bảng mà không có chức năng (module dùng chung) cũng có lượt riêng, không sót bảng.
  const all = [...new Set([...modules, ...catalog.map((e) => e.module)])];
  const outs = await mapLimit(all, DOMAIN_CONCURRENCY, async (m) => {
    const reqs = o.spec.requirements.filter((r) => moduleOf.get(r.featureId) === m);
    const mineF = o.confirmed.features.filter((f) => f.module === m);
    const ask = (extra: object = {}) => askStructured(quiet, {
      promptVersion: DOMAIN_BATCH_PROMPTS.module,
      system: moduleSystem(m),
      schema: ModuleOut,
      data: { module: m, vaiTro: core.roles, danhMucBang: catalog, requirements: reqs, chucNang: mineF, ...docs(batchQuery(mineF, reqs, catalog.filter((e) => e.module === m).map((e) => `${e.code} ${e.name}`))), ...extra },
      maxTokens: 32_000,
      fresh: ctx.stuck,
    });
    const problems = (x: ModuleOut) => [
      ...catalog.filter((e) => e.module === m && !x.entities.some((y) => y.code === e.code)).map((e) => `Thiếu trường của bảng ${e.code}.`),
      ...x.entities.flatMap((e) => e.fields.filter((f) => f.type === 'ref' && !codes.has(/ENT-[A-Z][A-Z0-9_]*/.exec(f.rule)?.[0] ?? '') && !x.entities.some((y) => f.rule.includes(y.code))).map((f) => `${e.code}.${f.name} tham chiếu bảng không có trong danh mục.`)),
    ];
    let out = await ask();
    const errs = problems(out);
    if (errs.length) {
      const again = await ask({ loiLanTruoc: errs });
      if (problems(again).length < errs.length) out = again;
    }
    const mine = new Set(reqs.map((r) => r.id));
    return { ...out, entities: out.entities.map((e) => ({ ...e, module: m })), permissions: out.permissions.filter((p) => mine.has(p.requirement)) };
  });
  // Ghép: bảng theo thứ tự danh mục, quy tắc đánh mã BR liên tục, trạng thái bỏ trùng mã.
  const entities = outs.flatMap((x) => x.entities);
  const order = new Map(catalog.map((e, i) => [e.code, i]));
  entities.sort((a, b) => (order.get(a.code) ?? 1e9) - (order.get(b.code) ?? 1e9));
  let n = 0;
  // Mỗi lượt module đánh BR-01, BR-02… riêng: đánh lại mã thì đổi luôn mã được nhắc trong câu, không thì trỏ sang quy tắc khác (L-50).
  const rules = outs.flatMap((x) => {
    const ids = new Map(x.rules.map((r) => [r.code, `BR-${String(++n).padStart(2, '0')}`]));
    return x.rules.map((r) => ({ ...r, code: ids.get(r.code)!, statement: r.statement.replace(/\bBR-\d+\b/g, (m) => ids.get(m) ?? m) }));
  });
  const seen = new Set<string>();
  const states = outs.flatMap((x) => x.states).filter((s) => (seen.has(s.code) ? false : (seen.add(s.code), true)));
  const uniq = <T>(xs: T[], key: (x: T) => string) => [...new Map(xs.map((x) => [key(x), x])).values()];
  return DomainModel.parse({
    roles: core.roles,
    entities: uniq(entities, (e) => e.code),
    permissions: uniq(outs.flatMap((x) => x.permissions), (p) => `${p.role}|${p.requirement}`),
    rules,
    states,
  });
}

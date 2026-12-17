import { Acceptance, SpecDoc, SpecRequirement, type ArchitectureDoc, type ChangeIntake, type ChangeRequest, type Confirmed, type CriticReview, type DomainModel, type Proposal } from '@aipco/contracts';
import { z } from 'zod';
import { ACCEPT_BATCH, fixFieldTypos, writeBatch, writeFlows } from '../agents/accept';
import { COMMON, bannedGate, patchDomain } from '../agents/analysis';
import { planArchitecture } from '../agents/arch';
import { criticTask } from '../agents/critic';
import { changedRequirements } from './affected';
import { askStructured } from '../llm-task';
import { NeedsFixError, type AgentContext } from '../types';
import { CHANGE_PROMPTS } from './intake';

/* ------------------------------------------------------------ Spec: chỉ requirement thêm/sửa/bỏ */

const SpecPatch = z.object({
  requirements: z.array(SpecRequirement.extend({ id: z.string().regex(/^(R\d{2,}|NEW\d+)$/, 'Mã R có sẵn hoặc NEW1, NEW2… cho requirement mới') })),
  removed: z.array(z.string()).default([]),
});
type SpecPatch = z.infer<typeof SpecPatch>;

const SPEC_SYSTEM = `${COMMON}

VAI TRÒ: Spec Agent, lượt VÁ requirements theo một yêu cầu bổ sung (dự án đã xong, KHÔNG viết lại đặc tả).
NHIỆM VỤ: chỉ trả requirement thêm mới hoặc sửa.
- Sửa: giữ đúng mã R có sẵn, trả đủ mọi trường của requirement đó.
- Thêm: mã tạm NEW1, NEW2… (AIPSO tự đánh mã R kế tiếp); featureId là mã F của chức năng (chức năng mới cũng phải có ít nhất một requirement).
- removed: mã requirement bỏ hẳn (chỉ khi yêu cầu nói rõ).
- Cùng quy tắc viết như đặc tả gốc: mỗi requirement một hành vi; story "Là <vai trò>, tôi muốn <việc> để <lợi ích>"; lỗi kèm thông báo NGUYÊN VĂN tiếng Việt; ràng buộc bằng số; không dùng chữ mơ hồ (tùy chọn, nếu cần, TBD).
- Không trả requirement không liên quan tới yêu cầu.`;

function mergeSpec(prev: SpecDoc, patch: SpecPatch, intake: ChangeIntake): { doc: SpecDoc; errs: string[] } {
  const has = new Set(prev.requirements.map((r) => r.id));
  const errs: string[] = [];
  const news = patch.requirements.filter((r) => /^NEW\d+$/.test(r.id));
  for (const r of patch.requirements) if (!/^NEW\d+$/.test(r.id) && !has.has(r.id)) errs.push(`Requirement ${r.id} không có: sửa thì dùng mã có sẵn, thêm thì dùng NEW1, NEW2…`);
  let n = Math.max(0, ...prev.requirements.map((r) => Number(r.id.slice(1)) || 0));
  const ids = new Map(news.map((r) => [r.id, `R${String(++n).padStart(2, '0')}`]));
  // Đổi mã tạm ở mọi chỗ trong bản vá (requirement mới có thể nhắc tới nhau).
  const renamed = JSON.parse(JSON.stringify(patch.requirements).replace(/\bNEW\d+\b/g, (m) => ids.get(m) ?? m)) as SpecPatch['requirements'];
  const modified = new Map(renamed.filter((r) => has.has(r.id)).map((r) => [r.id, r]));
  const removed = new Set([...intake.removeRequirements, ...patch.removed].filter((id) => has.has(id)));
  const requirements = [...prev.requirements.filter((r) => !removed.has(r.id)).map((r) => modified.get(r.id) ?? r), ...renamed.filter((r) => !has.has(r.id))];
  const parsed = SpecDoc.safeParse({ ...prev, requirements });
  if (!parsed.success) errs.push(...parsed.error.issues.slice(0, 10).map((i) => `${i.path.join('.')}: ${i.message}`));
  const covered = new Set(requirements.map((r) => r.featureId));
  const prevFeatures = new Set(prev.requirements.map((r) => r.featureId));
  for (const f of intake.features) if (!prevFeatures.has(f.id) && !covered.has(f.id)) errs.push(`Chức năng ${f.id} chưa có requirement.`);
  errs.push(...bannedGate(patch.requirements));
  return { doc: parsed.success ? parsed.data : prev, errs };
}

/**
 * Bản vá Spec: AI nhận yêu cầu, phần hiểu yêu cầu, requirement đầy đủ của chức năng bị sửa và mã + tên requirement còn lại;
 * trả requirement thêm/sửa. Ghép bằng code; sai thì hỏi lại một lần kèm lỗi; vẫn sai thì dừng chờ người dùng xem
 * (không bao giờ viết lại cả đặc tả).
 */
export function patchSpecRun(prev: SpecDoc, intake: ChangeIntake, cr: ChangeRequest): (ctx: AgentContext) => Promise<SpecDoc> {
  return async (ctx) => {
    // Chỉ sửa giao diện: đặc tả không đổi, không gọi AI.
    if (!intake.features.length && !intake.removeRequirements.length && !ctx.feedback.length) return prev;
    const touched = new Set(intake.features.map((f) => f.id));
    const data = {
      yeuCau: cr.text,
      tomTat: intake.summary,
      giaDinh: intake.assumptions,
      chucNang: intake.features,
      boRequirement: intake.removeRequirements,
      requirementLienQuan: prev.requirements.filter((r) => touched.has(r.featureId)),
      requirementKhac: prev.requirements.filter((r) => !touched.has(r.featureId)).map((r) => ({ id: r.id, title: r.title, featureId: r.featureId })),
    };
    let errs: string[] = [];
    for (let round = 0; round < 2; round++) {
      try {
        const patch = await askStructured(ctx, { promptVersion: CHANGE_PROMPTS.spec, system: SPEC_SYSTEM, schema: SpecPatch, data: round ? { ...data, loiLanTruoc: errs } : data, maxTokens: 32_000 });
        const r = mergeSpec(prev, patch, intake);
        if (!r.errs.length) return r.doc;
        errs = r.errs;
      } catch (e) {
        errs = [(e as Error).message];
      }
    }
    throw new NeedsFixError(`Vá đặc tả cho ${cr.id} chưa đạt: ${errs.slice(0, 5).join(' ')}`);
  };
}

/* ------------------------------------------------------------ Mô hình nghiệp vụ, Tiêu chí, Phản biện, Kiến trúc */

const chunk = <T>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, k) => xs.slice(k * n, (k + 1) * n));

/** Requirement thêm/sửa (đầy đủ) và mã bị bỏ, so với đặc tả trước CR. */
function delta(prevSpec: SpecDoc, spec: SpecDoc) {
  const ch = changedRequirements(prevSpec, spec);
  const touched = new Set([...ch.added, ...ch.modified]);
  return { ...ch, touched, reqs: spec.requirements.filter((r) => touched.has(r.id)), none: !touched.size && !ch.removed.length };
}

/** Mô hình nghiệp vụ: lượt sửa nhỏ (patchDomain) nêu đúng requirement thêm/sửa/bỏ; không đổi gì thì giữ bản trước. */
export function patchDomainRun(prev: DomainModel, prevSpec: SpecDoc): (ctx: AgentContext) => Promise<DomainModel> {
  return async (ctx) => {
    const spec = ctx.inputs.spec as SpecDoc;
    const d = delta(prevSpec, spec);
    if (d.none) return prev;
    const note = [
      `Yêu cầu bổ sung: requirement thêm hoặc sửa ${[...d.touched].join(', ') || '(không có)'}${d.removed.length ? `; requirement bỏ ${d.removed.join(', ')}` : ''}.`,
      'Cập nhật vai trò, bảng, trường, quyền, quy tắc, trạng thái cho khớp; giữ nguyên mọi phần khác.',
    ].join(' ');
    const next = await patchDomain({ ...ctx, feedback: [...ctx.feedback, note] }, prev, spec);
    if (!next) throw new NeedsFixError('Vá Mô hình nghiệp vụ cho yêu cầu bổ sung chưa hợp lệ.');
    const gone = new Set(d.removed);
    return {
      ...next,
      permissions: next.permissions.filter((p) => !gone.has(p.requirement)),
      rules: next.rules.map((b) => ({ ...b, requirements: b.requirements.filter((r) => !gone.has(r)) })),
    };
  };
}

/** Tiêu chí chấp nhận: chỉ viết lại lô của requirement thêm/sửa; luồng màn hình chỉ gọi lại khi có requirement mới. */
export function patchAcceptRun(prev: Acceptance, prevSpec: SpecDoc): (ctx: AgentContext) => Promise<Acceptance> {
  return async (ctx) => {
    const spec = ctx.inputs.spec as SpecDoc;
    const domain = ctx.inputs.domain as DomainModel;
    const d = delta(prevSpec, spec);
    if (d.none) return prev;
    const gone = new Set([...d.removed, ...d.touched]);
    const keep = prev.scenarios.filter((s) => !gone.has(s.requirement));
    const [parts, flows] = await Promise.all([
      Promise.all(chunk(d.reqs, ACCEPT_BATCH).map((b) => writeBatch(ctx, b, domain))),
      d.added.length ? writeFlows(ctx, spec.requirements, domain).then((x) => x.flows) : Promise.resolve(prev.flows),
    ]);
    return fixFieldTypos(Acceptance.parse({ scenarios: [...keep, ...parts.flat()], flows }), spec, domain);
  };
}

/** Phản biện: chỉ đọc lô chứa requirement thêm/sửa; giữ phát hiện cũ của requirement khác. */
export function patchCriticRun(prev: CriticReview, prevSpec: SpecDoc): (ctx: AgentContext) => Promise<CriticReview> {
  const critic = criticTask();
  return async (ctx) => {
    const spec = ctx.inputs.spec as SpecDoc;
    const d = delta(prevSpec, spec);
    if (d.none) return prev;
    const gone = new Set([...d.removed, ...d.touched]);
    const keep = prev.issues.filter((x) => !gone.has(x.target));
    if (!d.reqs.length) return { issues: keep, ticketsOpened: 0 };
    const got = await critic.run({ ...ctx, inputs: { ...ctx.inputs, spec: { ...spec, requirements: d.reqs } } });
    return { issues: [...keep, ...got.issues], ticketsOpened: got.ticketsOpened };
  };
}

/** Kiến trúc (chấm bằng code): xếp lại module theo đặc tả mới nhưng giữ đúng mẫu kiến trúc đã có. */
export function patchArchRun(prev: ArchitectureDoc): (ctx: AgentContext) => Promise<ArchitectureDoc> {
  return async (ctx) => {
    const i = ctx.inputs as { proposal: Proposal; confirmed: Confirmed; spec: SpecDoc; domain: DomainModel };
    return planArchitecture(i.confirmed, i.spec, i.domain, i.proposal.roadmap, prev.pattern);
  };
}

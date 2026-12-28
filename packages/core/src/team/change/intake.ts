import { ChangeIntake, STORE_PATHS, type Answers, type ChangeRequest, type Confirmed, type Feature, type FeatureList, type SpecDoc } from '@aipco/contracts';
import { z } from 'zod';
import { COMMON } from '../agents/analysis';
import { askStructured } from '../llm-task';
import { AwaitUserError, type TeamTask } from '../types';

/** Phiên bản prompt của các lượt yêu cầu bổ sung (không đổi phiên bản prompt có sẵn của luồng chính). */
export const CHANGE_PROMPTS = {
  /** Yêu cầu sửa ở M11: định vị chỗ cần sửa (CSS chung, trang, khối) trước khi sửa, để ít tốn token. */
  uiPlan: 'ux-plan.v1',
  intake: 'cr-intake.v1',
  spec: 'cr-spec.v1',
  design: 'cr-design.v1',
  arch: 'cr-arch.v1',
  uiParts: 'cr-ui-parts.v1',
  build: 'cr-build.v1',
} as const;

/** Trang đã có giao diện, kèm mã khối (data-part) để người dùng chỉ định sửa tới mức khối. */
export interface IntakePage {
  route: string;
  name: string;
  parts: string[];
}

const SYSTEM = `${COMMON}

VAI TRÒ: Agent tiếp nhận yêu cầu bổ sung. Dự án đã xong (đặc tả, thiết kế, khung, web đã build); người dùng gõ thêm một yêu cầu.
NHIỆM VỤ: hiểu yêu cầu thành phần chênh nhỏ nhất, KHÔNG viết lại đặc tả.
- kind: "feature" khi thêm hoặc đổi chức năng, bảng, trường, quy tắc; "ui" khi chỉ đổi giao diện; "both" khi cả hai.
- features: chỉ chức năng THÊM MỚI hoặc SỬA. Sửa: giữ đúng id có sẵn. Thêm: lấy id lần lượt trong maTiepTheo; module là module có sẵn hoặc module mới (kebab-case) khi là mảng nghiệp vụ mới.
- removeRequirements: mã requirement người dùng muốn bỏ (chỉ khi yêu cầu nói rõ).
- uiTargets: trang cần sửa giao diện (route có trong trang) và mã khối (parts) cần sửa; wholePage = true chỉ khi đổi bố cục cả trang.
- questions: chỉ hỏi khi yêu cầu mơ hồ hoặc mâu thuẫn requirement cũ; mỗi câu có options và suggested (mặc định nhỏ nhất, ít đổi nhất).
- assumptions: giả định bạn đã dùng.
- summary: một câu tiếng Việt tóm phần chênh.`;

/** Câu hỏi chuyển thành giả định theo đáp án đề xuất ("Agent tự quyết", hoặc người dùng duyệt không sửa). */
export function resolveQuestions(i: ChangeIntake): ChangeIntake {
  return { ...i, questions: [], assumptions: [...i.assumptions, ...i.questions.map((q) => `Mặc định: ${q.question} → ${q.suggested}`)] };
}

function problems(i: ChangeIntake, known: Set<string>, next: string[], reqs: Set<string>, routes: Set<string>): string[] {
  return [
    ...i.features.filter((f) => !known.has(f.id) && !next.includes(f.id)).map((f) => `Chức năng ${f.id} không có: sửa thì dùng đúng id có sẵn, thêm thì lấy id trong maTiepTheo.`),
    ...i.removeRequirements.filter((r) => !reqs.has(r)).map((r) => `Requirement ${r} không có trong đặc tả.`),
    ...i.uiTargets.filter((t) => !routes.has(t.page)).map((t) => `Trang ${t.page} không có trong danh sách trang.`),
  ];
}

/** Lượt tiếp nhận: AI hiểu yêu cầu thành phần chênh (chức năng thêm/sửa, requirement bỏ, khối giao diện cần sửa). */
export function intakeTask(o: { cr: ChangeRequest; pages: IntakePage[]; runMode: 'auto' | 'review' }): TeamTask<ChangeIntake> {
  return {
    id: 'cr-intake',
    agent: 'spec',
    step: 'analyze',
    userInput: { cr: o.cr.id, text: o.cr.text, pages: o.pages, runMode: o.runMode },
    version: CHANGE_PROMPTS.intake,
    inputs: ['confirmed', 'spec'],
    output: { kind: 'changeIntake', path: STORE_PATHS.intake(o.cr.id), schema: ChangeIntake },
    run: async (ctx) => {
      const c = ctx.inputs.confirmed as Confirmed;
      const s = ctx.inputs.spec as SpecDoc;
      const known = new Set(c.features.map((f) => f.id));
      const max = Math.max(0, ...c.features.map((f) => Number(f.id.slice(1)) || 0));
      const next = Array.from({ length: 20 }, (_, k) => `F${String(max + 1 + k).padStart(2, '0')}`);
      const reqs = new Set(s.requirements.map((r) => r.id));
      const routes = new Set(o.pages.map((p) => p.route));
      const data = {
        yeuCau: o.cr.text,
        chucNang: c.features.map((f) => ({ id: f.id, name: f.name, description: f.description, module: f.module, priority: f.priority })),
        maTiepTheo: next,
        requirements: s.requirements.map((r) => ({ id: r.id, title: r.title, featureId: r.featureId })),
        trang: o.pages,
      };
      const ask = (extra: object = {}) => askStructured(ctx, { promptVersion: CHANGE_PROMPTS.intake, system: SYSTEM, schema: ChangeIntake, data: { ...data, ...extra }, maxTokens: 16_000 });
      let out = await ask();
      let errs = problems(out, known, next, reqs, routes);
      if (errs.length) {
        out = await ask({ loiLanTruoc: errs });
        errs = problems(out, known, next, reqs, routes);
        if (errs.length) throw new Error(`Chưa hiểu được yêu cầu ${o.cr.id}: ${errs.join(' ')}`);
      }
      out = { ...out, features: out.features.map((f) => (known.has(f.id) ? f : { ...f, origin: 'cr' as const })) };
      return o.runMode === 'auto' ? resolveQuestions(out) : out;
    },
  };
}

export const IntakeApproval = z.object({ by: z.enum(['auto', 'user']) });

/** Điểm duyệt phần hiểu yêu cầu ("Có điểm duyệt"): xem ở M2 rồi bấm Duyệt mới làm tiếp. */
export function intakeApprovalTask(o: { cr: ChangeRequest; runMode: 'auto' | 'review'; approved: boolean }): TeamTask<z.infer<typeof IntakeApproval>> {
  return {
    id: 'cr-intake-approve',
    agent: 'orchestrator',
    step: 'analyze',
    userInput: { cr: o.cr.id, runMode: o.runMode, approved: o.approved },
    inputs: ['changeIntake'],
    output: { kind: 'changeIntakeApproval', path: `requests/${o.cr.id}.approval.json`, schema: IntakeApproval },
    run: async () => {
      if (o.runMode === 'auto') return { by: 'auto' };
      if (o.approved) return { by: 'user' };
      throw new AwaitUserError('M2', `AIPSO đã hiểu yêu cầu bổ sung ${o.cr.id}. Xem phần thay đổi ở màn "Chức năng & hỏi lại" rồi bấm Duyệt để chạy tiếp.`);
    },
  };
}

/**
 * Áp phần hiểu yêu cầu vào đầu vào của luồng chính: chức năng sửa thay đúng mã, chức năng mới nối cuối; câu trả lời M2
 * gắn với đề xuất hiện tại (dự án "Agent tự quyết" chưa có thì tạo, câu nào chưa trả lời vẫn để Agent quyết) để bước
 * chốt dùng bộ chức năng mới. Không đổi câu trả lời người dùng đã chọn.
 */
export function applyIntake(o: { features: Feature[]; intake: ChangeIntake; answers: Answers | null; proposalHash: string; now: Date }): { features: FeatureList; answers: Answers } {
  const byId = new Map(o.intake.features.map((f) => [f.id, f]));
  const kept = o.features.map((f) => byId.get(f.id) ?? f);
  const known = new Set(o.features.map((f) => f.id));
  const features = { features: [...kept, ...o.intake.features.filter((f) => !known.has(f.id))] };
  const answers: Answers = o.answers && o.answers.proposalHash === o.proposalHash
    ? o.answers
    : { answers: o.answers?.answers ?? {}, stackLocked: true, proposalHash: o.proposalHash, confirmedAt: o.now.toISOString(), ...(o.answers?.skills ? { skills: o.answers.skills } : {}) };
  return { features, answers };
}

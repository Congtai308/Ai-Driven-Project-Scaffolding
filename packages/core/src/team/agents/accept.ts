import { Acceptance, ARTIFACT_PATHS, type DomainModel, type SpecDoc } from '@aipco/contracts';
import { z } from 'zod';
import { askStructured } from '../llm-task';
import type { AgentContext, TeamTask } from '../types';
import { bannedGate, COMMON } from './analysis';

/** Phiên bản prompt Agent Tiêu chí chấp nhận (đổi prompt thì tăng). */
export const ACCEPT_PROMPTS = {
  /** Kịch bản Given/When/Then của một lô requirement. */
  batch: 'acceptance.v5',
  /** Luồng màn hình theo vai trò (một lượt nhỏ cho cả đề). */
  flows: 'acceptance-flows.v1',
} as const;

/** Số requirement mỗi lượt AI viết kịch bản; đề lớn chia lô, các lô chạy song song (như Phản biện). */
export const ACCEPT_BATCH = 15;

type Kind = Acceptance['scenarios'][number]['kind'];
const KIND_NEED = (errors: number): Kind[] => ['happy', ...(errors ? (['error'] as const) : []), 'edge'];

const BatchOut = z.object({ scenarios: Acceptance.shape.scenarios });
const FlowsOut = z.object({ flows: Acceptance.shape.flows });

const batchSystem = () => `${COMMON}

VAI TRÒ: Agent Tiêu chí chấp nhận.
NHIỆM VỤ: viết kịch bản Given/When/Then đủ trường hợp cho CÁC requirement trong "requirements" (một phần của đề).
- MỖI requirement có ít nhất: 1 kịch bản happy (luồng thuận), 1 kịch bản error cho mỗi lỗi trong errors (Then chứa đúng thông báo nguyên văn), 1 kịch bản edge (giá trị biên theo constraints).
- id dạng AC-R01-1, AC-R01-2…; given/when/then cụ thể, có dữ liệu mẫu (email, số lượng, giá).
- Dữ liệu mẫu (mã, số điện thoại, giờ, số tiền) đúng định dạng ghi trong constraints của requirement và rule của entity; không tự đặt định dạng khác.
- Không viết kịch bản cho hành vi requirement không có. Mỗi kịch bản chỉ kiểm requirement của nó; When là MỘT thao tác.
- Nhắc tới trường dữ liệu thì chép đúng tên trường trong "truong" hoặc trong requirement (không thêm dấu, không đổi cách viết).
- Chuyển trạng thái trong kịch bản phải có trong "vongDoi"; kịch bản lỗi "sai trạng thái" dùng trạng thái không có chuyển đó.
- Chỉ viết kịch bản cho requirement trong "requirements"; không viết luồng màn hình.`;

const flowsSystem = () => `${COMMON}

VAI TRÒ: Agent Tiêu chí chấp nhận, phần luồng màn hình.
NHIỆM VỤ: mỗi vai trò một luồng màn hình dạng khung chữ (trang → thao tác → trang), đi qua các requirement của vai trò đó.
- role là mã ROLE- trong "vaiTro"; steps là các bước ngắn, mỗi bước một dòng.`;

const ids = (s: string) => new Set([...s.matchAll(/\bR\d{2,}\b/g)].map((m) => m[0]));

/**
 * Phản hồi (lỗi cổng, phiếu) cho đúng lô: dòng nêu mã requirement (R20, AC-R20-2) chỉ gửi lô chứa requirement đó;
 * dòng không nêu mã nào gửi mọi lô. Lô không có phản hồi gửi y hệt lần trước nên trúng cache, không tốn token (L-18).
 */
function feedbackFor(batch: Set<string>, feedback: string[]): string[] {
  return feedback.filter((f) => {
    const mentioned = ids(f);
    return !mentioned.size || [...mentioned].some((r) => batch.has(r));
  });
}

/** Requirement của lô thiếu loại kịch bản nào (happy, error khi có lỗi, edge). */
function missingKinds(reqs: SpecDoc['requirements'], scenarios: Acceptance['scenarios']): string[] {
  return reqs.flatMap((r) => {
    const have = new Set(scenarios.filter((s) => s.requirement === r.id).map((s) => s.kind));
    const miss = KIND_NEED(r.errors.length).filter((k) => !have.has(k));
    return miss.length ? [`${r.id} thiếu kịch bản: ${miss.join(', ')}`] : [];
  });
}

export async function writeBatch(ctx: AgentContext, reqs: SpecDoc['requirements'], domain: DomainModel): Promise<Acceptance['scenarios']> {
  const mine = new Set(reqs.map((r) => r.id));
  const data = {
    requirements: reqs,
    vaiTro: domain.roles,
    quyTac: domain.rules.filter((b) => b.requirements.some((r) => mine.has(r))),
    truong: domain.entities.map((e) => ({ entity: e.code, fields: e.fields.map((f) => f.name) })),
    vongDoi: domain.states.filter((m) => m.transitions.some((t) => mine.has(t.requirement))),
  };
  const fb = feedbackFor(mine, ctx.feedback);
  // Lô không có phản hồi: lượt bình thường (cùng system, cùng dữ liệu như lần trước → trúng cache).
  const sub = fb.length ? { ...ctx, feedback: fb } : { ...ctx, feedback: [], level: 'normal' as const };
  const ask = (c: AgentContext) => askStructured(c, { promptVersion: ACCEPT_PROMPTS.batch, system: batchSystem(), schema: BatchOut, data, maxTokens: 48_000 });
  let got = (await ask(sub)).scenarios.filter((s) => mine.has(s.requirement));
  // Thiếu loại kịch bản: hỏi lại đúng lô này một lần, để G1 không phải ghi "thiếu kịch bản" và không mở phiếu cả bộ.
  const miss = missingKinds(reqs, got);
  if (miss.length) {
    const again = (await ask({ ...sub, feedback: [...sub.feedback, ...miss] })).scenarios.filter((s) => mine.has(s.requirement));
    if (missingKinds(reqs, again).length < miss.length) got = again;
  }
  return got;
}

/** Lượt luồng màn hình (một lượt nhỏ cho cả đề); chỉ nhận phản hồi nói về luồng. */
export function writeFlows(ctx: AgentContext, reqs: SpecDoc['requirements'], domain: DomainModel) {
  const flowsCtx = { ...ctx, feedback: ctx.feedback.filter((f) => /luồng|flows/i.test(f)) };
  return askStructured(flowsCtx.feedback.length ? flowsCtx : { ...flowsCtx, level: 'normal' }, {
    promptVersion: ACCEPT_PROMPTS.flows,
    system: flowsSystem(),
    schema: FlowsOut,
    data: { vaiTro: domain.roles, requirements: reqs.map((r) => ({ id: r.id, title: r.title, roles: r.roles })) },
  });
}

/**
 * Agent Tiêu chí chấp nhận (FR-50), chia lô theo requirement (L-18): mỗi lô một lượt AI chạy song song, cộng một lượt nhỏ
 * cho luồng màn hình. Có phiếu thì chỉ lô liên quan nhận phản hồi và viết lại; lô khác trúng cache. Tên trường gõ có
 * dấu sửa bằng code (L-16).
 */
export function acceptTask(): TeamTask<Acceptance> {
  return {
    id: 'accept',
    agent: 'accept',
    step: 'analyze',
    version: `${ACCEPT_PROMPTS.batch}+${ACCEPT_PROMPTS.flows}`,
    inputs: ['spec', 'domain'],
    output: { kind: 'acceptance', path: ARTIFACT_PATHS.acceptance, schema: Acceptance },
    gate: bannedGate,
    run: async (ctx) => {
      const spec = ctx.inputs.spec as SpecDoc;
      const domain = ctx.inputs.domain as DomainModel;
      const reqs = spec.requirements;
      const batches = Array.from({ length: Math.ceil(reqs.length / ACCEPT_BATCH) }, (_, k) => reqs.slice(k * ACCEPT_BATCH, (k + 1) * ACCEPT_BATCH));
      const [parts, flows] = await Promise.all([Promise.all(batches.map((b) => writeBatch(ctx, b, domain))), writeFlows(ctx, reqs, domain)]);
      return fixFieldTypos(Acceptance.parse({ scenarios: parts.flat(), flows: flows.flows }), spec, domain);
    },
  };
}

const deaccent = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const FIELD_TOKEN = /[\p{L}\p{N}]+(?:_[\p{L}\p{N}]+)+/gu;

/**
 * Tên trường dạng snake_case trong kịch bản mà AI gõ có dấu (thoi_diem_xuất_ban): đổi về bản không dấu khi bản đó đúng là
 * tên đã dùng trong requirement hoặc entity. Chữ khác giữ nguyên. Tất định.
 */
export function fixFieldTypos(acc: Acceptance, spec: SpecDoc, domain: DomainModel): Acceptance {
  const known = new Set<string>([...JSON.stringify(spec.requirements).matchAll(FIELD_TOKEN)].map((m) => m[0]));
  for (const e of domain.entities) for (const f of e.fields) known.add(f.name);
  const fix = (text: string) =>
    text.replace(FIELD_TOKEN, (tok) => {
      const plain = deaccent(tok);
      return plain !== tok && known.has(plain) ? plain : tok;
    });
  return { ...acc, scenarios: acc.scenarios.map((x) => ({ ...x, given: fix(x.given), when: fix(x.when), then: fix(x.then) })) };
}

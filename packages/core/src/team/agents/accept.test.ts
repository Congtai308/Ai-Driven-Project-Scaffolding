import type { Acceptance, DomainModel, SpecDoc } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import type { AgentContext, CallRequest } from '../types';
import { ACCEPT_BATCH, ACCEPT_PROMPTS, acceptTask } from './accept';
import { sample } from './fixtures';

/** Đề 31 requirement: R01–R31, mỗi requirement có 1 lỗi; BR-01 gắn R20, ST-ORDER có chuyển của R20. */
function bigSample() {
  const s = sample();
  const base = s.spec.requirements[1]!;
  s.spec.requirements = Array.from({ length: 31 }, (_, k) => ({ ...base, id: `R${String(k + 1).padStart(2, '0')}`, errors: [{ case: 'Không tồn tại', message: 'Không tìm thấy' }] }));
  s.domain.rules = [{ code: 'BR-01', statement: 'Tối đa 20 món', requirements: ['R20'] }, { code: 'BR-02', statement: 'Giờ mở cửa', requirements: ['R02'] }];
  s.domain.states = s.domain.states.map((m) => ({ ...m, transitions: m.transitions.map((t) => ({ ...t, requirement: 'R20' })) }));
  return s;
}

/** AI giả: mỗi lô trả đủ happy/error/edge cho mọi requirement của lô (trừ `skipEdge`); lượt luồng trả một luồng. */
function fakeCtx(inputs: Record<string, unknown>, o: { skipEdge?: string; feedback?: string[] } = {}) {
  const calls: CallRequest[] = [];
  let skip = o.skipEdge;
  const ctx = {
    runId: 'r1', taskId: 'accept', attempt: 1, pass: 0, level: 'normal', inputs, feedback: o.feedback ?? [], progress: () => {}, usage: () => {}, openTicket: () => {},
    call: async (req: CallRequest) => {
      calls.push(req);
      const data = JSON.parse(req.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!) as { requirements?: { id: string }[] };
      if (req.promptVersion === ACCEPT_PROMPTS.flows) return { text: JSON.stringify({ flows: [{ role: 'ROLE-CUSTOMER', steps: ['Trang chủ → Đặt món'] }] }), tokensIn: 1, tokensOut: 1, cacheHit: false };
      if (skip && req.user.includes('<phan_hoi>') && req.user.includes(`${skip} thiếu`)) skip = undefined;
      const scenarios = data.requirements!.flatMap((r) =>
        (['happy', 'error', 'edge'] as const)
          .filter((k) => !(k === 'edge' && r.id === skip))
          .map((kind, n) => ({ id: `AC-${r.id}-${n + 1}`, requirement: r.id, kind, given: 'g', when: 'w', then: kind === 'error' ? 'Không tìm thấy' : 't' })),
      );
      return { text: JSON.stringify({ scenarios }), tokensIn: 1, tokensOut: 1, cacheHit: false };
    },
  } as unknown as AgentContext;
  return { ctx, calls };
}
const reqIds = (c: CallRequest) => (JSON.parse(c.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!).requirements as { id: string }[]).map((r) => r.id);

describe('Agent Tiêu chí chấp nhận chia lô theo requirement (L-18)', () => {
  it(`chia lô ${ACCEPT_BATCH} requirement + một lượt luồng màn hình; mỗi lô chỉ mang quy tắc và vòng đời của lô; gộp đúng thứ tự`, async () => {
    const s = bigSample();
    const { ctx, calls } = fakeCtx({ spec: s.spec, domain: s.domain });
    const out = (await acceptTask().run(ctx)) as Acceptance;
    const batches = calls.filter((c) => c.promptVersion === ACCEPT_PROMPTS.batch);
    expect(batches.map((c) => reqIds(c).length)).toEqual([15, 15, 1]);
    expect(calls.filter((c) => c.promptVersion === ACCEPT_PROMPTS.flows)).toHaveLength(1);
    const d = (c: CallRequest) => JSON.parse(c.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!) as { quyTac: { code: string }[]; vongDoi: unknown[] };
    expect(d(batches[0]!).quyTac.map((r) => r.code)).toEqual(['BR-02']);
    expect(d(batches[0]!).vongDoi).toEqual([]);
    expect(d(batches[1]!).quyTac.map((r) => r.code)).toEqual(['BR-01']);
    expect(d(batches[1]!).vongDoi).toHaveLength(s.domain.states.length);
    expect(out.scenarios).toHaveLength(31 * 3);
    expect([...new Set(out.scenarios.map((x) => x.requirement))]).toEqual(s.spec.requirements.map((r) => r.id));
    expect(out.flows).toHaveLength(1);
  });

  it('phiếu nói tới R20: chỉ lô chứa R20 nhận phản hồi; lô khác gửi y hệt lần đầu (trúng cache, không tốn token)', async () => {
    const s = bigSample();
    const one = fakeCtx({ spec: s.spec, domain: s.domain });
    await acceptTask().run(one.ctx);
    const two = fakeCtx({ spec: s.spec, domain: s.domain }, { feedback: ['[critical] Phản biện tìm ra 1 lỗi nặng cần sửa: [Mâu thuẫn, critical] AC-R20-2: then sai thông báo'] });
    await acceptTask().run(two.ctx);
    const first = one.calls.filter((c) => c.promptVersion === ACCEPT_PROMPTS.batch);
    const second = two.calls.filter((c) => c.promptVersion === ACCEPT_PROMPTS.batch);
    expect(second.map((c) => c.user.includes('<phan_hoi>'))).toEqual([false, true, false]);
    expect(second[0]!.user).toBe(first[0]!.user);
    expect(second[0]!.system).toBe(first[0]!.system);
    expect(second[2]!.user).toBe(first[2]!.user);
    const flows = (c: CallRequest[]) => c.find((x) => x.promptVersion === ACCEPT_PROMPTS.flows)!.user;
    expect(flows(two.calls)).toBe(flows(one.calls));
  });

  it('lô thiếu kịch bản edge của một requirement: hỏi lại đúng lô đó một lần kèm chỗ thiếu, không để G1 ghi "thiếu kịch bản"', async () => {
    const s = bigSample();
    const { ctx, calls } = fakeCtx({ spec: s.spec, domain: s.domain }, { skipEdge: 'R18' });
    const out = (await acceptTask().run(ctx)) as Acceptance;
    const batches = calls.filter((c) => c.promptVersion === ACCEPT_PROMPTS.batch);
    expect(batches).toHaveLength(4);
    expect(batches[3]!.user).toMatch(/R18 thiếu kịch bản: edge/);
    expect(out.scenarios.filter((x) => x.requirement === 'R18').map((x) => x.kind).sort()).toEqual(['edge', 'error', 'happy']);
  });

  it('phản hồi không nêu mã requirement nào (lỗi chung): gửi cho mọi lô', async () => {
    const s = bigSample();
    const { ctx, calls } = fakeCtx({ spec: s.spec, domain: s.domain }, { feedback: ['Chữ bị cấm (tùy chọn) ở đâu đó: viết lại cụ thể'] });
    await acceptTask().run(ctx);
    expect(calls.filter((c) => c.promptVersion === ACCEPT_PROMPTS.batch).every((c) => c.user.includes('<phan_hoi>'))).toBe(true);
  });

  it('ít requirement (một lô): vẫn đúng một lượt kịch bản và một lượt luồng', async () => {
    const s = sample();
    const { ctx, calls } = fakeCtx({ spec: s.spec as SpecDoc, domain: s.domain as DomainModel });
    await acceptTask().run(ctx);
    expect(calls.map((c) => c.promptVersion).sort()).toEqual([ACCEPT_PROMPTS.batch, ACCEPT_PROMPTS.flows].sort());
  });
});

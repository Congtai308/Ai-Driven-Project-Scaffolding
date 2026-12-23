import { type AgentId, type PipelineStep, type TeamEvent } from '@aipco/contracts';
import { MemoryCache, type LlmProvider } from '@aipco/llm';
import { MODEL_PRESETS } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { runTeam, STUCK_LIMIT, type TeamOptions } from './engine';
import { createTeamLlm } from './llm-bridge';
import { askStructured, llmTask } from './llm-task';
import { MemoryStore } from './memory-store';
import { RateLimitError, type AgentContext, type TeamTask } from './types';

const Data = z.object({ v: z.number() });
const mk = (run: (ctx: AgentContext) => Promise<unknown>, over: Partial<TeamTask> = {}): TeamTask =>
  ({ id: 'a', agent: 'spec' as AgentId, step: 'analyze' as PipelineStep, inputs: [], output: { kind: 'a', path: 'a/a.json', schema: Data as z.ZodType<unknown> }, run, ...over }) as TeamTask;
async function go(tasks: TeamTask[], extra: Partial<TeamOptions> = {}) {
  const events: TeamEvent[] = [];
  const clock = { t: 0, now: () => clock.t, sleep: async (ms: number) => void (clock.t += ms) };
  const res = await runTeam({ runId: 'r1', tasks, store: new MemoryStore(), clock, onEvent: (e) => events.push(e), ...extra });
  return { res, events };
}

describe('làm lại không kẹt vòng lặp (L-36)', () => {
  it('trượt cùng một lỗi nhiều lần: lần sau gọi AI thật, không nhận lại câu trả lời hỏng từ cache', async () => {
    let n = 0;
    const providerFor = (model: string): LlmProvider => ({ name: 'claude-code', model, complete: async () => ({ text: JSON.stringify({ v: ++n >= 9 ? 9 : 1 }), inputTokens: 1, outputTokens: 1 }) });
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor, cache: new MemoryCache() });
    const t = llmTask({ id: 'a', agent: 'spec', step: 'analyze', inputs: [], output: { kind: 'a', path: 'a/a.json', schema: Data }, gate: (d) => (d.v < 9 ? ['chưa đạt'] : []), promptVersion: 'p.v1', system: 's' });
    const { res, events } = await go([t as TeamTask], { llm });
    expect(res.status).toBe('done');
    expect(events.filter((e) => e.kind === 'call' && e.cacheHit)).toHaveLength(0);
    expect(n).toBe(9);
  });

  it('trượt y hệt STUCK_LIMIT lần liền thì dừng lý do "fix" kèm lỗi, không chạy mãi', async () => {
    let runs = 0;
    const { res, events } = await go([mk(async () => { runs++; throw new Error('lỗi cố định'); })]);
    expect(runs).toBe(STUCK_LIMIT);
    expect(res).toMatchObject({ status: 'paused', pauseReason: 'fix' });
    expect(events.find((e) => e.kind === 'pause')).toMatchObject({ detail: expect.stringContaining('lỗi cố định') });
  });

  it('sai định dạng giống hệt lần trước: lượt gọi lại cũng bỏ qua cache', async () => {
    const seen: (boolean | undefined)[] = [];
    const ctx = { feedback: [], level: 'normal', call: async (r: { fresh?: boolean }) => (seen.push(r.fresh), { text: '{"v":"x"}', tokensIn: 0, tokensOut: 0, cacheHit: false }) } as unknown as AgentContext;
    await expect(askStructured(ctx, { promptVersion: 'p', system: 's', schema: Data, data: {} })).rejects.toThrow(/sai định dạng/);
    expect(seen.map(Boolean)).toEqual([false, false, true]);
  });
});

describe('Tạm dừng (L-42)', () => {
  it('đang chờ 429 mà bấm Tạm dừng: dừng ngay, không chờ hết giờ', async () => {
    const ac = new AbortController();
    const control = { paused: false, signal: ac.signal };
    const p = go([mk(async () => { throw new RateLimitError(3_600_000); })], { control, clock: { now: () => 0, sleep: () => new Promise(() => undefined) } });
    setTimeout(() => { control.paused = true; ac.abort(); }, 10);
    const { res } = await p;
    expect(res).toMatchObject({ status: 'paused', pauseReason: 'user' });
  });

  it('việc bị hủy vì Tạm dừng không tính là trượt cổng hay làm lại, kể cả khi có hạn mức số lần thử', async () => {
    const ac = new AbortController();
    const control = { paused: false, signal: ac.signal };
    const { res, events } = await go([mk(async () => { control.paused = true; ac.abort(); throw new Error('Đã tạm dừng build theo yêu cầu.'); })], { control, budget: { maxAttemptsPerTask: 1 } });
    expect(res).toMatchObject({ status: 'paused', pauseReason: 'user' });
    expect(events.filter((e) => e.kind === 'retry' || e.kind === 'gate')).toHaveLength(0);
  });
});

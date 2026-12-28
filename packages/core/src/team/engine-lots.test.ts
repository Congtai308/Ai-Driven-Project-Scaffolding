import { type AgentId, type PipelineStep } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { runTeam, type TeamOptions } from './engine';
import { askStructured } from './llm-task';
import { MemoryStore } from './memory-store';
import { AiUnavailableError, NeedsFixError, type AgentContext, type CallRequest, type TeamTask } from './types';

const Data = z.object({ v: z.number() });
const Lot = z.object({ n: z.number() });
const clock = { t: 0, now: () => clock.t, sleep: async (ms: number) => void (clock.t += ms) };

const ask = (ctx: AgentContext, lot: number, independent = true) => askStructured(ctx, { promptVersion: 'lot.v1', system: 's', schema: Lot, data: { lot }, independent });
/** Việc 3 lô, tuần tự để thứ tự lời gọi cố định. */
const lotTask = (extra: Partial<TeamTask> = {}): TeamTask =>
  ({
    id: 't', agent: 'test' as AgentId, step: 'analyze' as PipelineStep, inputs: [], output: { kind: 'a', path: 'a/a.json', schema: Data as z.ZodType<unknown> },
    run: async (ctx: AgentContext) => {
      let v = 0;
      for (const lot of [1, 2, 3]) v += (await ask(ctx, lot)).n;
      return { v };
    },
    ...extra,
  }) as TeamTask;

function fake(fail: (lot: number, call: number) => Error | null) {
  const calls: { lot: number; req: CallRequest; level: string }[] = [];
  const llm: TeamOptions['llm'] = async (req, who) => {
    const lot = Number(/"lot":(\d)/.exec(req.user)![1]);
    calls.push({ lot, req, level: who.level });
    const e = fail(lot, calls.filter((c) => c.lot === lot).length);
    if (e) throw e;
    return { text: JSON.stringify({ n: lot }), tokensIn: 1, tokensOut: 1, cacheHit: false };
  };
  return { calls, llm, lots: () => calls.map((c) => c.lot) };
}
const go = (task: TeamTask, store: MemoryStore, llm: TeamOptions['llm']) => runTeam({ runId: 'r', tasks: [task], store, clock, llm: llm! });

describe('không trả tiền hai lần cho lô đã đạt', () => {
  it('một lô lỗi: làm lại chỉ gọi lại lô lỗi và lô chưa chạy', async () => {
    const f = fake((lot, n) => (lot === 2 && n === 1 ? new Error('lô 2 sai định dạng') : null));
    const store = new MemoryStore();
    const res = await go(lotTask(), store, f.llm);
    expect(res.status).toBe('done');
    expect(f.lots()).toEqual([1, 2, 2, 3]);
    expect(JSON.parse(store.files.get('a/a.json')!).data).toEqual({ v: 6 });
  });

  it('hết hạn mức giữa chừng, bấm Chạy tiếp: không hỏi lại lô đã xong', async () => {
    const store = new MemoryStore();
    const f = fake((lot, n) => (lot === 3 && n === 1 ? new AiUnavailableError('hết hạn mức') : null));
    expect((await go(lotTask(), store, f.llm)).status).toBe('paused');
    expect((await go(lotTask(), store, f.llm)).status).toBe('done');
    expect(f.lots()).toEqual([1, 2, 3, 3]);
  });

  it('cổng trượt thì làm lại như cũ (không lấy kết quả lô bị cổng từ chối)', async () => {
    let n = 0;
    const f = fake(() => null);
    const res = await go(lotTask({ gate: () => (++n < 2 ? ['thiếu'] : []) } as Partial<TeamTask>), new MemoryStore(), f.llm);
    expect(res.status).toBe('done');
    expect(f.lots()).toEqual([1, 2, 3, 1, 2, 3]);
  });

  it('xong việc thì bỏ kho: lần chạy sau (vd. người dùng xóa kết quả để sinh lại) hỏi AI thật', async () => {
    const store = new MemoryStore();
    const f = fake(() => null);
    await go(lotTask(), store, f.llm);
    store.files.delete('a/a.json');
    await go(lotTask(), store, f.llm);
    expect(f.lots()).toEqual([1, 2, 3, 1, 2, 3]);
  });

  it('trong cùng một lượt chạy, hỏi lại y hệt vẫn gọi AI (không đổi hành vi cũ)', async () => {
    const f = fake(() => null);
    await go(lotTask({ run: async (ctx: AgentContext) => ({ v: (await ask(ctx, 1)).n + (await ask(ctx, 1)).n }) } as Partial<TeamTask>), new MemoryStore(), f.llm);
    expect(f.lots()).toEqual([1, 1]);
  });

  it('lượt vá (phản hồi là chỉ thị sửa): phản hồi khác thì không lấy bản vá cũ', async () => {
    const store = new MemoryStore();
    const f = fake((lot, n) => (lot === 2 && n === 1 ? new Error('lỗi lô 2') : null));
    await go(lotTask({ run: async (ctx: AgentContext) => ({ v: (await ask(ctx, 1, false)).n + (await ask(ctx, 2, false)).n }) } as Partial<TeamTask>), store, f.llm);
    expect(f.lots()).toEqual([1, 2, 1, 2]);
  });

  it('việc dừng vì Agent chưa xong (NeedsFix): bấm Chạy tiếp hỏi lại AI, đổi model có tác dụng (L-74)', async () => {
    const store = new MemoryStore();
    let ready = false;
    const f = fake(() => null);
    const t = lotTask({ run: async (ctx: AgentContext) => { const n = (await ask(ctx, 1)).n; if (!ready) throw new NeedsFixError('chưa đạt'); return { v: n }; } } as Partial<TeamTask>);
    expect((await go(t, store, f.llm)).status).toBe('paused');
    ready = true;
    await go(t, store, f.llm);
    expect(f.lots()).toEqual([1, 1]);
  });
});

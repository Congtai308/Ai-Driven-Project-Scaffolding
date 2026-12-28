import { describe, expect, it } from 'vitest';
import type { AgentContext } from '../types';
import { acceptTask } from './accept';
import { criticTask, scoreQuality } from './critic';
import { sample } from './fixtures';

/** Đề đủ lớn để chia nhiều lô: nhân requirement mẫu lên 150. */
function big() {
  const s = sample();
  const base = s.spec.requirements[0]!;
  s.spec.requirements = Array.from({ length: 150 }, (_, i) => ({ ...base, id: `R${String(i + 1).padStart(2, '0')}` }));
  return s;
}

/** Lời gọi thứ 2 chạm hạn mức ngay, các lời gọi khác trả lời chậm hơn. */
function limited(inputs: Record<string, unknown>) {
  const n = { started: 0, open: 0, peak: 0 };
  const ctx: AgentContext = {
    runId: 'r1', taskId: 't', attempt: 1, pass: 0, level: 'normal', inputs, feedback: [], progress: () => {}, usage: () => {}, openTicket: () => {},
    call: async () => {
      const me = ++n.started;
      n.open++;
      n.peak = Math.max(n.peak, n.open);
      await new Promise((r) => setTimeout(r, me === 2 ? 1 : 30));
      n.open--;
      if (me === 2) throw new Error('hết hạn mức');
      return { text: JSON.stringify({ issues: [], scenarios: [], flows: [] }), tokensIn: 1, tokensOut: 1, cacheHit: false };
    },
  };
  return { ctx, n };
}

/** L-56: hết hạn mức giữa chừng không được bỏ rơi lời gọi đang chạy (đã trả tiền) và không bắn thêm lời gọi mới. */
describe('chia lô khi chạm hạn mức', () => {
  const s = big();
  const review = scoreQuality(s.confirmed, s.spec, s.domain, s.acceptance);
  const cases = [
    ['Phản biện', () => criticTask(), { confirmed: s.confirmed, spec: s.spec, domain: s.domain, acceptance: s.acceptance, review: { ...review, issues: [], ticketsOpened: 0 } }],
    ['Tiêu chí chấp nhận', () => acceptTask(), { spec: s.spec, domain: s.domain }],
  ] as const;

  it.each(cases)('%s: tối đa 4 lô cùng lúc, chờ lô đang chạy xong rồi mới báo lỗi', async (_, task, inputs) => {
    const { ctx, n } = limited(inputs as Record<string, unknown>);
    await expect(task().run(ctx)).rejects.toThrow('hết hạn mức');
    expect(n.peak).toBeLessThanOrEqual(4);
    expect(n.open).toBe(0);
    // Lô đang dở được hỏi nốt (mỗi lô tối đa 2 lượt), còn lô chưa bắt đầu thì không.
    expect(n.started).toBeLessThanOrEqual(10);
  });
});

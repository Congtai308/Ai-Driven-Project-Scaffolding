import type { LlmCallRecord } from '@aipco/contracts';
import { freshTokens, paidUsd } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { costOfRuns, redoneByTask } from './project-cost';
import type { RunData } from './run-report';

const at = (s: number) => new Date(Date.UTC(2026, 11, 24) + s * 1000).toISOString();
let seq = 0;
const ev = (s: number, kind: string, o: object = {}) => ({ seq: ++seq, at: at(s), runId: 'r', kind, ...o });
const start = (s: number, id: string, attempt = 1) => ev(s, 'task.start', { taskId: id, agent: 'spec', step: 'analyze', attempt, level: 'normal' });
const done = (s: number, id: string) => ev(s, 'task.done', { taskId: id, durationMs: 1, hash: 'a'.repeat(64) });
const fail = (s: number, id: string) => ev(s, 'gate', { taskId: id, gateId: null, passed: false, problems: ['x'] });
const call = (s: number, taskId: string, usd: number, o: Partial<LlmCallRecord> = {}): LlmCallRecord =>
  ({ at: at(s), taskId, agent: 'spec', provider: 'claude-code', model: 'claude-sonnet-5-6', promptVersion: 'p.v1', tokensIn: usd * 100, tokensOut: 0, cacheHit: false, durationMs: 1, costUsd: usd, ...o });
const hit = (s: number, taskId: string, usd: number, o: Partial<LlmCallRecord> = {}) => call(s, taskId, 0, { tokensIn: 0, cacheHit: true, costUsd: undefined, original: { tokensIn: usd * 100, tokensOut: 0, costUsd: usd }, ...o });
const run = (id: string, events: object[], calls: LlmCallRecord[], o: { cr?: string; log?: object[] } = {}) =>
  ({ id, run: { id, startedAt: at(0), finishedAt: null, status: 'done', fromStep: 'analyze', tokensIn: 0, tokensOut: 0, ...(o.cr ? { cr: o.cr } : {}) }, events, calls, log: o.log ?? [], badLines: 0 }) as unknown as RunData;

describe('chi phí dự án: tổng thật và một lần chạy không lỗi (L-50)', () => {
  it('chạy trơn tru: tổng bằng phần sạch', () => {
    const c = costOfRuns([run('a', [start(0, 'spec'), done(9, 'spec')], [call(1, 'spec', 1), call(2, 'spec', 2)])]);
    expect(c.total.usd).toBe(3);
    expect(c.clean).toEqual(c.total);
    expect(c.unfinished).toEqual([]);
  });

  it('bị ngắt rồi chạy tiếp: phần lấy lại từ cache tính là sạch đúng một lần, lời gọi bị cắt là phần tốn thêm', () => {
    const a = run('a', [start(0, 'spec')], [call(1, 'spec', 1), call(2, 'spec', 5, { bad: 'truncated' }), call(3, 'spec', 2)]);
    const b = run('b', [start(100, 'spec'), done(109, 'spec')], [hit(101, 'spec', 1), hit(102, 'spec', 2), call(103, 'spec', 4)]);
    const c = costOfRuns([a, b]);
    expect(c.total.usd).toBe(12);
    expect(c.clean.usd).toBe(7);
    expect(c.extra.bad!.usd).toBe(5);
  });

  it('trượt cổng rồi vá: lượt làm đủ là sạch, lượt vá và mọi lần làm lại sau đó là tốn thêm; kiểm lại cũng vậy', () => {
    const c = costOfRuns([run('a', [
      start(0, 'spec'), fail(2, 'spec'), start(3, 'spec', 2), done(5, 'spec'),
      start(6, 'critic'), done(8, 'critic'), start(9, 'spec'), done(11, 'spec'), start(12, 'critic'), done(14, 'critic'),
    ], [call(1, 'spec', 10), call(4, 'spec', 1, { promptVersion: 'spec-fix.v2' }), call(7, 'critic', 6), call(10, 'spec', 2, { promptVersion: 'spec-fix.v2' }), call(13, 'critic', 3, { promptVersion: 'critic-verify.v1' })])]);
    expect(c.clean.usd).toBe(16);
    expect(c.extra.fix!.usd).toBe(6);
    expect(c.total.usd).toBe(22);
  });

  it('việc chưa xong lần nào được nêu tên; yêu cầu bổ sung không tính vào phần sạch; tổng luôn bằng các phần cộng lại', () => {
    const c = costOfRuns([
      run('a', [start(0, 'design'), fail(5, 'design'), start(6, 'design', 2)], [call(1, 'design', 3), call(2, 'design', 3), call(7, 'design', 3)]),
      run('b', [start(20, 'spec'), done(22, 'spec')], [call(21, 'spec', 8)], { cr: 'CR-01' }),
    ]);
    expect(c.unfinished).toEqual(['design']);
    expect(c.clean.usd).toBe(6);
    expect(c.extra.retry!.usd).toBe(3);
    expect(c.extra.change!.usd).toBe(8);
    expect(c.total.usd).toBe(c.clean.usd + Object.values(c.extra).reduce((n, x) => n + x.usd, 0));
  });

  it('bản ghi cũ: lời gọi bị cắt nhận ra qua nhật ký; không ghi chi phí thì ước tính (token vào gấp đôi vì ghi cache)', () => {
    const old = call(1, 'spec', 0, { costUsd: undefined, tokensIn: 1_000_000, tokensOut: 100_000 });
    const cut = call(2, 'spec', 0, { costUsd: undefined, tokensIn: 500, tokensOut: 70 });
    const c = costOfRuns([run('a', [start(0, 'spec'), done(9, 'spec')], [old, cut], { log: [{ at: at(2), level: 'warn', source: 'ai', event: 'call.truncated', taskId: 'spec', message: '', data: { tokenVao: 500, tokenRa: 70 } }] })]);
    expect(c.clean.usd).toBeCloseTo(5);
    expect(c.extra.bad!.calls).toBe(1);
    expect(c.estimated).toBe(true);
  });

  it('phiên Build: vòng sửa là tốn thêm; token đọc lại cache không tính vào token chưa cache', () => {
    const session = (nhan: string, usd: number, ketThuc = 'xong') => ({ at: at(1), level: 'info', source: 'claude-code', event: 'session', message: '', data: { nhan, ketThuc, model: 'claude-sonnet-5-6', tokenVao: 1000, tokenRa: 10, tokenCache: 900, usd } });
    const c = costOfRuns([run('a', [], [], { log: [session('orders T04', 3), session('orders T04 vòng sửa 1', 2), session('G3 vòng sửa 1', 1), session('cart T05', 4, 'loi')] })]);
    expect(c.clean.usd).toBe(3);
    expect(freshTokens(c.clean)).toBe(110);
    expect(c.extra.fix!.usd).toBe(3);
    expect(c.extra.retry!.usd).toBe(4);
  });

  it('hạn mức gói thật: cộng phần tăng giữa các lời gọi, qua lúc mở lại; đủ số đo thì tiền gói theo hạn mức tuần', () => {
    const q = (s: number, fiveHour: number, week: number) => call(s, 'spec', 10, { quota: { fiveHour, week } });
    const c = costOfRuns([run('a', [start(0, 'spec'), done(9, 'spec')], [q(1, 80, 20), q(2, 95, 22), q(3, 5, 24)])]);
    expect(c.quota).toMatchObject({ week: 4, fiveHour: 20 });
    // 20 USD (hai lời gọi sau mốc đầu) dùng 4% tuần nên 100% tuần là 500 USD giá API.
    expect(c.quota!.weekUsd).toBeCloseTo(500);
    const plan = { usdPerMonth: 20, tokensPerMonth: 1 };
    expect(paidUsd(c.total, plan, c.quota)).toBeCloseTo((30 / 500) * 20 * (12 / 52));
    expect(paidUsd(c.total, null, c.quota)).toBe(30);
  });

  it('lời gọi song song trả số hạn mức lệch thứ tự: tụt ít không phải mở lại (L-51)', () => {
    const q = (s: number, fiveHour: number, week: number) => call(s, 'spec', 10, { quota: { fiveHour, week } });
    const c = costOfRuns([run('a', [start(0, 'spec'), done(9, 'spec')], [q(1, 11, 31), q(2, 10, 30), q(3, 7, 31), q(4, 14, 32)])]);
    expect(c.quota).toMatchObject({ week: 1, fiveHour: 3 });
  });
});

describe('phần trả lại lần hai theo việc (R9)', () => {
  it('chỉ tính lượt làm lại sau khi việc đã xong; lượt vá, cache, yêu cầu bổ sung không tính', () => {
    const a = run('a', [start(0, 'design'), done(2, 'design'), start(3, 'design'), done(9, 'design')], [call(1, 'design', 5), call(4, 'design', 3), call(5, 'design', 1, { promptVersion: 'x-fix.v1' }), hit(6, 'design', 2)]);
    const cr = run('b', [start(20, 'design'), done(22, 'design')], [call(21, 'design', 8)], { cr: 'CR-01' });
    expect(redoneByTask([a, cr])).toEqual([{ task: 'design', calls: 1, tokensIn: 300, tokensOut: 0 }]);
  });
});

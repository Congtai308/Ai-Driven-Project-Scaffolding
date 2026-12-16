import { describe, expect, it } from 'vitest';
import { emptySnapshot, reduceTeam, TeamEvent, Ticket, type TeamEventInput } from './index.js';

let seq = 0;
const ev = (e: TeamEventInput): TeamEvent => TeamEvent.parse({ seq: ++seq, at: '2026-12-03T00:00:00.000Z', runId: 'r1', ...e });

const ticket = {
  id: 'T-001',
  scope: 'agent',
  fromAgent: 'critic',
  toAgent: 'spec',
  fromModule: null,
  toModule: null,
  artifact: 'spec',
  severity: 'major',
  title: 'R07 mâu thuẫn R12',
  detail: 'hủy đơn khi đã pha',
  status: 'open',
  round: 0,
  createdAt: '2026-12-03T00:00:00.000Z',
  closedAt: null,
} as const;

describe('reduceTeam', () => {
  it('L-17: lần chạy tạm dừng thì việc đang làm thành "chờ", M3 không chạy đồng hồ mãi; việc đã xong giữ nguyên', () => {
    let s = reduceTeam(emptySnapshot(), ev({ kind: 'run.start', untilStep: 'build' }));
    s = reduceTeam(s, ev({ kind: 'task.start', taskId: 'build-preflight', agent: 'build', step: 'build', attempt: 1, level: 'normal' }));
    s = reduceTeam(s, ev({ kind: 'task.done', taskId: 'build-preflight', durationMs: 10, hash: 'a'.repeat(64) }));
    s = reduceTeam(s, ev({ kind: 'task.start', taskId: 'build-foundation', agent: 'build', step: 'build', attempt: 1, level: 'normal' }));
    s = reduceTeam(s, ev({ kind: 'run.end', status: 'paused', tokensIn: 1, tokensOut: 1, durationMs: 5 }));
    expect(s.status).toBe('paused');
    expect(s.tasks['build-foundation']?.state).toBe('waiting');
    expect(s.tasks['build-preflight']?.state).toBe('done');
  });


  it('M3 "Vừa xong": ghi việc xong, làm lại, phiếu mở, cổng; mới nhất trước, tối đa 6; bỏ qua (đã có) không ghi; nhớ giờ bắt đầu', () => {
    let s = reduceTeam(emptySnapshot(), ev({ kind: 'run.start', untilStep: 'scaffold' }));
    expect(s.startedAt).toBe('2026-12-03T00:00:00.000Z');
    s = reduceTeam(s, ev({ kind: 'task.skip', taskId: 'propose', agent: 'spec', step: 'analyze' }));
    expect(s.recent).toEqual([]);
    s = reduceTeam(s, ev({ kind: 'task.start', taskId: 'spec', agent: 'spec', step: 'analyze', attempt: 1, level: 'normal' }));
    s = reduceTeam(s, ev({ kind: 'task.done', taskId: 'spec', durationMs: 1200, hash: 'a'.repeat(64) }));
    s = reduceTeam(s, ev({ kind: 'retry', taskId: 'spec', attempt: 2, level: 'fix-from-log', reason: 'thiếu R07' }));
    s = reduceTeam(s, ev({ kind: 'ticket.open', ticket }));
    s = reduceTeam(s, ev({ kind: 'gate', taskId: 'quality', gateId: 'G1', passed: true, problems: [] }));
    expect(s.recent).toEqual([
      { at: '2026-12-03T00:00:00.000Z', kind: 'gate', agent: null, taskId: 'quality', detail: 'G1 đạt' },
      { at: '2026-12-03T00:00:00.000Z', kind: 'ticket', agent: 'critic', taskId: null, detail: 'R07 mâu thuẫn R12 → spec' },
      { at: '2026-12-03T00:00:00.000Z', kind: 'retry', agent: 'spec', taskId: 'spec', detail: 'lần 2: thiếu R07' },
      { at: '2026-12-03T00:00:00.000Z', kind: 'done', agent: 'spec', taskId: 'spec', detail: '' },
    ]);
    for (let i = 0; i < 10; i++) s = reduceTeam(s, ev({ kind: 'gate', taskId: 'q', gateId: 'G2', passed: false, problems: [] }));
    expect(s.recent).toHaveLength(6);
  });

  it('task.start rồi task.done đổi trạng thái việc', () => {
    let s = reduceTeam(emptySnapshot(), ev({ kind: 'run.start', untilStep: 'scaffold' }));
    s = reduceTeam(s, ev({ kind: 'task.start', taskId: 'spec', agent: 'spec', step: 'analyze', attempt: 1, level: 'normal' }));
    expect(s.status).toBe('running');
    expect(s.runId).toBe('r1');
    expect(s.tasks.spec).toMatchObject({ state: 'running', attempt: 1, agent: 'spec' });
    s = reduceTeam(s, ev({ kind: 'task.done', taskId: 'spec', durationMs: 5, hash: 'a'.repeat(64) }));
    expect(s.tasks.spec).toMatchObject({ state: 'done', durationMs: 5 });
  });

  it('retry → retrying với level mới; gate có gateId ghi vào gates; task.skip → skipped', () => {
    let s = reduceTeam(emptySnapshot(), ev({ kind: 'task.start', taskId: 'd', agent: 'design', step: 'design', attempt: 1, level: 'normal' }));
    s = reduceTeam(s, ev({ kind: 'gate', taskId: 'd', gateId: 'G2', passed: false, problems: ['thiếu endpoints'] }));
    s = reduceTeam(s, ev({ kind: 'retry', taskId: 'd', attempt: 2, level: 'fix-from-log', reason: 'thiếu endpoints' }));
    expect(s.tasks.d).toMatchObject({ state: 'retrying', attempt: 2, level: 'fix-from-log' });
    expect(s.gates.G2).toBe(false);
    s = reduceTeam(s, ev({ kind: 'gate', taskId: 'd', gateId: 'G2', passed: true, problems: [] }));
    expect(s.gates.G2).toBe(true);
    s = reduceTeam(s, ev({ kind: 'task.skip', taskId: 'x', agent: 'spec', step: 'analyze' }));
    expect(s.tasks.x?.state).toBe('skipped');
  });

  it('ticket.open thêm phiếu, ticket.close đổi status closed', () => {
    let s = reduceTeam(emptySnapshot(), ev({ kind: 'ticket.open', ticket }));
    expect(s.tickets).toHaveLength(1);
    s = reduceTeam(s, ev({ kind: 'ticket.close', ticketId: 'T-001' }));
    expect(s.tickets[0]?.status).toBe('closed');
  });

  it('pause rồi run.end paused → paused kèm lý do; step cập nhật steps; call cộng tokens', () => {
    let s = reduceTeam(emptySnapshot(), ev({ kind: 'step', step: 'analyze', state: 'done' }));
    s = reduceTeam(s, ev({ kind: 'call', taskId: 'spec', tokensIn: 100, tokensOut: 20, cacheHit: false }));
    s = reduceTeam(s, ev({ kind: 'pause', reason: 'budget' }));
    s = reduceTeam(s, ev({ kind: 'run.end', status: 'paused', tokensIn: 100, tokensOut: 20, durationMs: 9 }));
    expect(s.steps.analyze).toBe('done');
    expect(s.tokens).toBe(120);
    expect(s.status).toBe('paused');
    expect(s.pauseReason).toBe('budget');
  });

  it('tạm dừng vì AI kèm lời nhắn cần làm gì; chạy lại thì xóa lời nhắn', () => {
    let s = reduceTeam(emptySnapshot(), ev({ kind: 'pause', reason: 'ai', detail: 'Claude Code chưa đăng nhập' }));
    expect(s.pauseReason).toBe('ai');
    expect(s.pauseDetail).toBe('Claude Code chưa đăng nhập');
    s = reduceTeam(s, ev({ kind: 'run.start', untilStep: 'scaffold' }));
    expect(s.pauseDetail).toBeNull();
    s = reduceTeam(s, ev({ kind: 'pause', reason: 'ai', detail: 'Hết hạn mức', resumeAt: '2026-12-05T06:40:00.000Z' }));
    expect(s.pauseResumeAt).toBe('2026-12-05T06:40:00.000Z');
    s = reduceTeam(s, ev({ kind: 'run.start', untilStep: 'scaffold' }));
    expect(s.pauseResumeAt).toBeNull();
  });

  it('call cộng token vào việc và tổng; trúng cache đếm riêng', () => {
    let s = reduceTeam(emptySnapshot(), ev({ kind: 'task.start', taskId: 'spec', agent: 'spec', step: 'analyze', attempt: 1, level: 'normal' }));
    s = reduceTeam(s, ev({ kind: 'call', taskId: 'spec', tokensIn: 100, tokensOut: 20, cacheHit: false }));
    s = reduceTeam(s, ev({ kind: 'call', taskId: 'spec', tokensIn: 0, tokensOut: 0, cacheHit: true }));
    expect(s.tasks.spec).toMatchObject({ tokensIn: 100, tokensOut: 20, calls: 2, cacheHits: 1 });
    expect(s).toMatchObject({ tokens: 120, tokensIn: 100, tokensOut: 20, calls: 2, cacheHits: 1 });
    s = reduceTeam(s, ev({ kind: 'task.start', taskId: 'spec', agent: 'spec', step: 'analyze', attempt: 2, level: 'fix-from-log' }));
    expect(s.tasks.spec).toMatchObject({ tokensIn: 100, calls: 2 });
  });

  it('không sửa snapshot đầu vào', () => {
    const s = emptySnapshot();
    const before = structuredClone(s);
    reduceTeam(s, ev({ kind: 'task.start', taskId: 'a', agent: 'spec', step: 'analyze', attempt: 1, level: 'normal' }));
    reduceTeam(s, ev({ kind: 'ticket.open', ticket }));
    expect(s).toEqual(before);
  });
});

describe('schema', () => {
  it('TeamEvent từ chối kind lạ và seq 0; Ticket id phải dạng T-001', () => {
    expect(TeamEvent.safeParse({ seq: 1, at: '2026-12-03T00:00:00.000Z', runId: 'r', kind: 'la' }).success).toBe(false);
    expect(TeamEvent.safeParse({ seq: 0, at: '2026-12-03T00:00:00.000Z', runId: 'r', kind: 'task.fail', taskId: 'a', reason: 'x' }).success).toBe(false);
    expect(Ticket.safeParse(ticket).success).toBe(true);
    expect(Ticket.safeParse({ ...ticket, id: 'X1' }).success).toBe(false);
  });
});

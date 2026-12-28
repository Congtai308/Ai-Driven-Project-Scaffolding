import { describe, expect, it, vi } from 'vitest';
import { emptySnapshot } from '@aipco/contracts';
import { choiceAction, HALT_KILL_MS, restartNow, RunnerHost, type ChildLike } from './host.js';

function fakeChild() {
  const handlers: Record<string, ((x: unknown) => void)[]> = { message: [], exit: [] };
  const sent: unknown[] = [];
  const child: ChildLike & { emit(ev: 'message' | 'exit', x: unknown): void; sent: unknown[]; killed: boolean } = {
    sent,
    killed: false,
    send: (m) => { sent.push(m); },
    on: ((ev: 'message' | 'exit', f: (x: unknown) => void) => { handlers[ev]!.push(f); }) as ChildLike['on'],
    kill: () => { child.killed = true; },
    emit: (ev, x) => { for (const f of handlers[ev]!) f(x); },
  };
  return child;
}

const startCmd = { type: 'start', projectDir: 'D:/x', untilStep: 'scaffold', demo: true } as const;
const ev = { seq: 1, at: '2026-12-03T00:00:00.000Z', runId: 'r1', kind: 'task.start', taskId: 'spec', agent: 'spec', step: 'analyze', attempt: 1, level: 'normal' };

function setup() {
  const child = fakeChild();
  const d = { fork: vi.fn(() => child), script: 'dist/runner.cjs', post: vi.fn(), log: vi.fn(), notify: vi.fn() };
  return { child, d, host: new RunnerHost(d) };
}

describe('RunnerHost', () => {
  it('start gửi lệnh start; event → post snapshot đã reduce', () => {
    const { child, d, host } = setup();
    expect(host.start(startCmd)).toBe(true);
    expect(d.fork).toHaveBeenCalledWith('dist/runner.cjs');
    expect(child.sent).toEqual([startCmd]);
    child.emit('message', { type: 'event', event: ev });
    expect(host.snapshot.tasks.spec?.state).toBe('running');
    expect(d.post).toHaveBeenLastCalledWith(host.snapshot);
  });

  it('start lần 2 khi đang chạy → false và notify, không fork thêm', () => {
    const { d, host } = setup();
    host.start(startCmd);
    expect(host.start(startCmd)).toBe(false);
    expect(d.fork).toHaveBeenCalledTimes(1);
    expect(d.notify).toHaveBeenCalledWith('Đội Agent đang chạy, chờ xong hoặc tạm dừng trước');
  });

  it('thông điệp sai kiểu bị bỏ qua, có log', () => {
    const { child, d, host } = setup();
    host.start(startCmd);
    child.emit('message', { type: 'event', event: { kind: 'la' } });
    expect(d.log).toHaveBeenCalled();
    expect(host.snapshot.status).toBe('idle');
  });

  it('bộ chạy báo lỗi khi đang chạy: M3 chuyển sang "failed", không quay mãi (L-41)', () => {
    const { child, d, host } = setup();
    host.start(startCmd);
    child.emit('message', { type: 'event', event: { seq: 1, at: '2026-12-03T00:00:00.000Z', runId: 'r1', kind: 'run.start', untilStep: 'scaffold' } });
    child.emit('message', { type: 'error', message: 'hỏng' });
    expect(host.snapshot.status).toBe('failed');
    expect(d.notify).toHaveBeenCalledWith('AIPSO: hỏng');
  });

  it('Dừng ngay: gửi lệnh stop, hiện đang dừng; quá giờ chưa thoát thì tắt tiến trình và coi là tạm dừng, không báo lỗi (L-47)', () => {
    vi.useFakeTimers();
    try {
      const { child, d, host } = setup();
      const onDone = vi.fn();
      Object.assign(d, { onDone });
      host.start(startCmd);
      child.emit('message', { type: 'event', event: ev });
      host.stop();
      host.stop();
      expect(child.sent.filter((m) => (m as { type: string }).type === 'stop')).toHaveLength(1);
      expect(host.snapshot).toMatchObject({ stopping: true, halting: true });
      expect(host.ending).toBe(true);
      vi.advanceTimersByTime(HALT_KILL_MS);
      expect(child.killed).toBe(true);
      child.emit('exit', null);
      expect(host.snapshot).toMatchObject({ status: 'paused', pauseReason: 'user', tasks: { spec: { state: 'waiting' } } });
      expect(host.snapshot.stopping).toBeUndefined();
      expect(d.notify).not.toHaveBeenCalled();
      expect(onDone).toHaveBeenCalledWith('paused', startCmd);
    } finally {
      vi.useRealTimers();
    }
  });

  it('tiến trình con thoát trước done → failed và notify', () => {
    const { child, d, host } = setup();
    host.start(startCmd);
    child.emit('exit', 3);
    expect(host.snapshot.status).toBe('failed');
    expect(host.running).toBe(false);
    expect(d.notify).toHaveBeenCalledWith('Bộ chạy dừng bất thường (mã 3)');
  });

  it('done rồi exit 0 thì không báo lỗi; chạy lại được', () => {
    const { child, d, host } = setup();
    host.start(startCmd);
    child.emit('message', { type: 'done', status: 'done' });
    child.emit('exit', 0);
    expect(d.notify).not.toHaveBeenCalled();
    expect(host.running).toBe(false);
    expect(host.start(startCmd)).toBe(true);
  });

  it('pause gửi {type:"pause"}; error từ tiến trình con thì notify', () => {
    const { child, d, host } = setup();
    host.start(startCmd);
    host.pause();
    expect(child.sent).toContainEqual({ type: 'pause' });
    child.emit('message', { type: 'error', message: 'hỏng' });
    expect(d.notify).toHaveBeenCalledWith('AIPSO: hỏng');
  });

  it('bấm Tạm dừng: trạng thái "đang dừng" tới khi lần chạy kết thúc (việc đang dở làm xong mới dừng)', () => {
    const { child, host } = setup();
    host.start(startCmd);
    child.emit('message', { type: 'event', event: { kind: 'run.start', untilStep: 'scaffold', seq: 1, runId: 'r', at: '2026-12-17T00:00:00.000Z' } });
    host.pause();
    expect(host.snapshot.stopping).toBe(true);
    child.emit('message', { type: 'event', event: { kind: 'step', step: 'analyze', state: 'running', seq: 2, runId: 'r', at: '2026-12-17T00:00:01.000Z' } });
    expect(host.snapshot.stopping).toBe(true);
    child.emit('message', { type: 'event', event: { kind: 'run.end', status: 'paused', tokensIn: 0, tokensOut: 0, durationMs: 1, seq: 3, runId: 'r', at: '2026-12-17T00:00:02.000Z' } });
    expect(host.snapshot.stopping).toBeFalsy();
  });
});

describe('RunnerHost.probe', () => {
  const probeCmd = { type: 'probe', ai: { mode: 'subscription', models: {}, cacheDir: 'C:/c' } } as never;
  const reply = { type: 'probe', model: 'claude-haiku-5-5', provider: 'claude-code', tokensIn: 40, tokensOut: 2, durationMs: 900, reply: 'OK' };

  it('fork tiến trình riêng, gửi lệnh probe, trả kết quả; không đụng snapshot của lần chạy', async () => {
    const { child, d, host } = setup();
    const p = host.probe(probeCmd);
    expect(child.sent).toEqual([probeCmd]);
    child.emit('message', reply);
    await expect(p).resolves.toEqual(reply);
    expect(d.post).not.toHaveBeenCalled();
    expect(host.running).toBe(false);
  });

  it('error từ tiến trình con → trả error; thoát mà không trả lời → error', async () => {
    const a = setup();
    const p1 = a.host.probe(probeCmd);
    a.child.emit('message', { type: 'error', message: 'Claude Code chưa đăng nhập' });
    await expect(p1).resolves.toEqual({ type: 'error', message: 'Claude Code chưa đăng nhập' });
    const b = setup();
    const p2 = b.host.probe(probeCmd);
    b.child.emit('exit', 1);
    await expect(p2).resolves.toMatchObject({ type: 'error' });
  });
});

describe('RunnerHost.onDone', () => {
  it('báo lần chạy kết thúc kèm trạng thái và lệnh start (để sao lưu, cập nhật hạn mức)', () => {
    const child = fakeChild();
    const done: unknown[] = [];
    const host = new RunnerHost({ fork: () => child, script: 's', post: () => undefined, log: () => undefined, notify: () => undefined, onDone: (status, cmd) => done.push([status, cmd.projectDir]) });
    host.start(startCmd);
    child.emit('message', { type: 'done', status: 'paused' });
    // Tiến trình con chưa thoát: chưa chạy lại được nên chưa báo.
    expect(done).toEqual([]);
    expect(host.ending).toBe(true);
    child.emit('exit', 0);
    expect(done).toEqual([['paused', 'D:/x']]);
    expect(host.running).toBe(false);
  });

  it('bộ chạy lỗi hoặc chết giữa chừng: báo onStop, không báo onDone', () => {
    for (const first of [{ type: 'error', message: 'hỏng' }, null]) {
      const child = fakeChild();
      const onDone = vi.fn();
      const onStop = vi.fn();
      const host = new RunnerHost({ fork: () => child, script: 's', post: vi.fn(), log: vi.fn(), notify: vi.fn(), onDone, onStop });
      host.start(startCmd);
      if (first) child.emit('message', first);
      child.emit('exit', 1);
      expect(onStop).toHaveBeenCalledTimes(1);
      expect(onDone).not.toHaveBeenCalled();
    }
  });

  it('đang dừng: hẹn chạy tiếp được, bấm Tạm dừng lần nữa thì bỏ hẹn; đang chạy thường thì không coi là đang dừng', () => {
    const { child, host } = setup();
    host.start(startCmd);
    child.emit('message', { type: 'event', event: ev });
    expect(host.ending).toBe(false);
    child.emit('message', { type: 'event', event: { kind: 'run.end', status: 'done', tokensIn: 0, tokensOut: 0, durationMs: 1, seq: 2, runId: 'r1', at: ev.at } });
    expect(host.ending).toBe(false);
    host.pause();
    expect(host.ending).toBe(true);
    host.queueResume();
    expect(host.snapshot).toMatchObject({ stopping: true, resumeQueued: true });
    host.pause();
    expect(host.snapshot.resumeQueued).toBe(false);
  });

  it('hẹn chạy lại: chỉ khi dừng đúng vì Tạm dừng, hoặc hẹn từ lựa chọn duyệt của người dùng', () => {
    const r = { dir: 'D:/x', always: false };
    expect(restartNow(null, 'paused', 'user')).toBe(false);
    expect(restartNow(r, 'paused', 'user')).toBe(true);
    expect(restartNow(r, 'paused', 'review')).toBe(false);
    expect(restartNow(r, 'paused', 'ai')).toBe(false);
    expect(restartNow(r, 'done', null)).toBe(false);
    expect(restartNow({ ...r, always: true }, 'paused', 'review')).toBe(true);
  });

  it('việc chờ duyệt mà đội Agent vẫn chạy (await): báo một lần mỗi màn, task hiện "Chờ bạn duyệt"', () => {
    const child = fakeChild();
    const onAwait = vi.fn();
    const host = new RunnerHost({ fork: () => child, script: 's', post: vi.fn(), log: vi.fn(), notify: vi.fn(), onAwait });
    host.start(startCmd);
    child.emit('message', { type: 'event', event: { ...ev, seq: 1, kind: 'task.start', taskId: 'approve-ui', agent: 'ux', step: 'design' } });
    const aw = { ...ev, seq: 2, kind: 'await', taskId: 'approve-ui', screen: 'M11', detail: 'Chọn hướng' };
    child.emit('message', { type: 'event', event: aw });
    child.emit('message', { type: 'event', event: { ...aw, seq: 3 } });
    expect(onAwait).toHaveBeenCalledTimes(1);
    expect(onAwait).toHaveBeenCalledWith('M11', 'Chọn hướng');
    expect(host.snapshot.tasks['approve-ui']).toMatchObject({ state: 'waiting', note: 'Chờ bạn duyệt ở M11' });
  });
});

describe('RunnerHost: trạng thái đang hiện thuộc dự án nào', () => {
  it('start ghi dự án của lần chạy; show ghi dự án của bản dựng lại; isFor so đúng thư mục (không phân biệt hoa thường, gạch chéo)', () => {
    const child = fakeChild();
    const host = new RunnerHost({ fork: () => child, script: 's', post: vi.fn(), log: vi.fn(), notify: vi.fn() });
    expect(host.isFor('D:/x')).toBe(false);
    host.start(startCmd);
    expect(host.isFor('d:\\X')).toBe(true);
    child.emit('message', { type: 'done', status: 'done' });
    child.emit('exit', 0);
    expect(host.show({ ...emptySnapshot(), runId: 'r9' }, 'D:/y')).toBe(true);
    expect(host.isFor('D:/y')).toBe(true);
    expect(host.isFor('D:/x')).toBe(false);
  });
});

describe('choiceAction: người dùng duyệt (M2, M3, M11) lúc đội Agent còn chạy việc khác', () => {
  const snap = (tasks: Record<string, string>) => ({
    ...emptySnapshot(),
    tasks: Object.fromEntries(Object.entries(tasks).map(([id, state]) => [id, { agent: 'ux', step: 'design', state, attempt: 1, level: 'normal', durationMs: 0, tokensIn: 0, tokensOut: 0, calls: 0, cacheHits: 0 }])),
  }) as never;
  it('không chạy: chạy ngay', () => {
    expect(choiceAction(false, emptySnapshot(), false)).toBe('run');
  });
  it('đang chạy việc khác: giữ lựa chọn, tự chạy tiếp khi lần chạy dừng (không hủy G3 hay việc đang làm)', () => {
    expect(choiceAction(true, snap({ design: 'running', g3: 'running' }), false)).toBe('restart');
    expect(choiceAction(true, snap({ 'ux-direction': 'running' }), false)).toBe('restart');
  });
  it('đổi hướng ở M11 khi UX đang vẽ theo hướng cũ: tạm dừng rồi chạy lại ngay (L-02)', () => {
    expect(choiceAction(true, snap({ 'ux-pages': 'running', design: 'done' }), true)).toBe('pause-restart');
    expect(choiceAction(true, snap({ 'ux-pages': 'done', g3: 'running' }), true)).toBe('restart');
  });
});

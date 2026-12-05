import { describe, expect, it } from 'vitest';
import { AUTO_RESUME_GRACE_MS, AutoResume } from './auto-resume.js';

/** Đồng hồ giả: setTimeout ghi lại, tick(ms) chạy các hẹn tới giờ. */
function fake(o: { active?: string | null; busy?: boolean } = {}) {
  let t = Date.parse('2026-12-05T03:00:00.000Z');
  const timers = new Map<number, { at: number; fn: () => void }>();
  let id = 0;
  const resumed: string[] = [];
  const state = { active: o.active === undefined ? 'D:/quan' : o.active, busy: o.busy ?? false };
  const ar = new AutoResume({
    setTimeout: (fn, ms) => {
      timers.set(++id, { at: t + ms, fn });
      return id;
    },
    clearTimeout: (h) => void timers.delete(h as number),
    now: () => t,
    resume: (dir) => resumed.push(dir),
    activeDir: () => state.active,
    busy: () => state.busy,
  });
  const tick = (ms: number) => {
    t += ms;
    for (const [k, v] of [...timers]) if (v.at <= t) {
      timers.delete(k);
      v.fn();
    }
  };
  return { ar, tick, resumed, state, timers };
}

const at = new Date('2026-12-05T06:40:00.000Z');
const wait = at.getTime() - Date.parse('2026-12-05T03:00:00.000Z');

describe('AutoResume (tự chạy tiếp khi gói Claude mở lại)', () => {
  it(`tới giờ mở lại + ${AUTO_RESUME_GRACE_MS / 1000} giây thì chạy tiếp đúng dự án`, () => {
    const f = fake();
    f.ar.schedule('D:/quan', at);
    expect(f.ar.pending).toEqual({ dir: 'D:/quan', at });
    f.tick(wait);
    expect(f.resumed).toEqual([]);
    f.tick(AUTO_RESUME_GRACE_MS);
    expect(f.resumed).toEqual(['D:/quan']);
    expect(f.ar.pending).toBeNull();
  });

  it('người dùng đã chuyển sang dự án khác thì không chạy nhầm', () => {
    const f = fake();
    f.ar.schedule('D:/quan', at);
    f.state.active = 'D:/khac';
    f.tick(wait + AUTO_RESUME_GRACE_MS);
    expect(f.resumed).toEqual([]);
  });

  it('đang có lần chạy khác thì không chạy chồng', () => {
    const f = fake({ busy: true });
    f.ar.schedule('D:/quan', at);
    f.tick(wait + AUTO_RESUME_GRACE_MS);
    expect(f.resumed).toEqual([]);
  });

  it('bấm Hủy tự chạy thì không chạy; hẹn mới thay hẹn cũ', () => {
    const f = fake();
    f.ar.schedule('D:/quan', at);
    f.ar.cancel();
    expect(f.ar.pending).toBeNull();
    f.tick(wait + AUTO_RESUME_GRACE_MS);
    expect(f.resumed).toEqual([]);
    f.ar.schedule('D:/quan', at);
    f.ar.schedule('D:/quan', new Date(at.getTime() + 60_000));
    expect(f.timers.size).toBe(1);
  });

  it('giờ mở lại đã qua: chạy tiếp sau thời gian chờ ngắn', () => {
    const f = fake();
    f.ar.schedule('D:/quan', new Date('2026-12-05T02:00:00.000Z'));
    f.tick(AUTO_RESUME_GRACE_MS);
    expect(f.resumed).toEqual(['D:/quan']);
  });
});

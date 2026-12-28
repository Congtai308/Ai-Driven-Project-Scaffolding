// Điểm vào của tiến trình con (dist/runner.cjs): extension fork file này để chạy đội Agent mà editor không bị đơ.
import { appendFileSync } from 'node:fs';
import { redact, RunnerCommand, type RunnerMessage } from '@aipco/contracts';
import { probeAi } from './ai.js';
import { activeRun, startRun } from './child.js';

const abort = new AbortController();
// Tạm dừng: ngừng nhận việc mới và hủy lệnh dài đang chạy (G3, Agent sửa khung).
// Dừng ngay: thêm việc hủy lời gọi AI đang chờ.
const halt = new AbortController();
const control = { paused: false, signal: abort.signal, halt: halt.signal };
const pending: Promise<void>[] = [];
const send = (m: RunnerMessage) => {
  pending.push(new Promise((resolve) => process.send?.(m, undefined, undefined, () => resolve()) ?? resolve()));
};

/** Lỗi không ai bắt: ghi đồng bộ vào nhật ký lần chạy và báo extension trước khi thoát (L-41). */
const crash = (e: unknown) => {
  const text = redact(e instanceof Error ? (e.stack ?? e.message) : String(e), 2000);
  try {
    if (activeRun.logFile) appendFileSync(activeRun.logFile, `${JSON.stringify({ at: new Date().toISOString(), level: 'error', source: 'runner', event: 'run.crash', message: text })}\n`);
  } catch { /* không ghi được thì vẫn báo extension */ }
  console.error(text);
  send({ type: 'error', message: `Bộ chạy lỗi: ${e instanceof Error ? e.message : String(e)}` });
  void Promise.all(pending).finally(() => process.exit(1));
  setTimeout(() => process.exit(1), 2000).unref();
};
process.on('uncaughtException', crash);
process.on('unhandledRejection', crash);

process.on('message', (raw) => {
  const r = RunnerCommand.safeParse(raw);
  if (!r.success) return;
  if (r.data.type === 'pause' || r.data.type === 'stop') {
    control.paused = true;
    abort.abort();
    if (r.data.type === 'stop') halt.abort();
    return;
  }
  const job = r.data.type === 'probe' ? probeAi(r.data.ai, send) : startRun(r.data, { send, control });
  void job.finally(async () => {
    await Promise.all(pending);
    process.exit(0);
  });
});

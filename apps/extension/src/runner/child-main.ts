// Điểm vào của tiến trình con (dist/runner.cjs): extension fork file này để chạy đội Agent mà editor không bị đơ.
import { RunnerCommand, type RunnerMessage } from '@aipco/contracts';
import { probeAi } from './ai.js';
import { startRun } from './child.js';

const abort = new AbortController();
// Tạm dừng: ngừng nhận việc mới và hủy lệnh dài đang chạy (G3, Agent sửa khung).
const control = { paused: false, signal: abort.signal };
const pending: Promise<void>[] = [];
const send = (m: RunnerMessage) => {
  pending.push(new Promise((resolve) => process.send?.(m, undefined, undefined, () => resolve()) ?? resolve()));
};

process.on('message', (raw) => {
  const r = RunnerCommand.safeParse(raw);
  if (!r.success) return;
  if (r.data.type === 'pause') {
    control.paused = true;
    abort.abort();
    return;
  }
  const job = r.data.type === 'probe' ? probeAi(r.data.ai, send) : startRun(r.data, { send, control });
  void job.finally(async () => {
    await Promise.all(pending);
    process.exit(0);
  });
});

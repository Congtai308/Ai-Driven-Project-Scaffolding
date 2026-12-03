// Điểm vào của tiến trình con (dist/runner.cjs): extension fork file này để chạy đội Agent mà editor không bị đơ.
import { RunnerCommand, type RunnerMessage } from '@aipco/contracts';
import { startRun } from './child.js';

const control = { paused: false };
const pending: Promise<void>[] = [];
const send = (m: RunnerMessage) => {
  pending.push(new Promise((resolve) => process.send?.(m, undefined, undefined, () => resolve()) ?? resolve()));
};

process.on('message', (raw) => {
  const r = RunnerCommand.safeParse(raw);
  if (!r.success) return;
  if (r.data.type === 'pause') {
    control.paused = true;
    return;
  }
  void startRun(r.data, { send, control }).finally(async () => {
    await Promise.all(pending);
    process.exit(0);
  });
});

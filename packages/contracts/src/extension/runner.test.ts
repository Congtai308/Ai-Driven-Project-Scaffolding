import { describe, expect, it } from 'vitest';
import { MODEL_PRESETS } from './models.js';
import { RunnerCommand, RunnerMessage } from './runner.js';

const ai = { mode: 'subscription' as const, models: MODEL_PRESETS.balanced, cacheDir: 'C:/g/llm-cache' };

describe('lệnh bộ chạy', () => {
  it('start nhận cấu hình AI tùy chọn; chạy thử Agent giả không cần', () => {
    expect(RunnerCommand.parse({ type: 'start', projectDir: 'D:/p', untilStep: 'scaffold', demo: true }).type).toBe('start');
    const c = RunnerCommand.parse({ type: 'start', projectDir: 'D:/p', untilStep: 'scaffold', demo: false, ai });
    expect(c.type === 'start' && c.ai?.models.spec).toBe('claude-sonnet-5-5');
  });

  it('chế độ apiKey phải có key; thiếu model của một Agent bị từ chối', () => {
    expect(RunnerCommand.safeParse({ type: 'probe', ai: { ...ai, mode: 'apiKey' } }).success).toBe(false);
    expect(RunnerCommand.safeParse({ type: 'probe', ai: { ...ai, mode: 'apiKey', apiKey: 'k' } }).success).toBe(true);
    const { spec: _s, ...thieu } = ai.models;
    expect(RunnerCommand.safeParse({ type: 'probe', ai: { ...ai, models: thieu } }).success).toBe(false);
  });

  it('kết quả thử kết nối', () => {
    const m = RunnerMessage.parse({ type: 'probe', model: 'claude-haiku-5-5', provider: 'claude-code', tokensIn: 30, tokensOut: 5, durationMs: 1200, reply: 'OK' });
    expect(m.type).toBe('probe');
  });
});

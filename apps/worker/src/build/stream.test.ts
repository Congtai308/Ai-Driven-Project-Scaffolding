import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createStreamParser, type BuildEvent } from './stream';

const sample = readFileSync(join(__dirname, '__fixtures__', 'stream-sample.jsonl'), 'utf8');
const line = (o: unknown) => `${JSON.stringify(o)}\n`;

describe('createStreamParser', () => {
  it('mẫu thật: 2 subagent song song bắt đầu/kết thúc và 1 kết quả', () => {
    const p = createStreamParser({ cwd: 'D:/builds/sample' });
    const evs = [...p.push(sample), ...p.end()];
    const starts = evs.filter((e) => e.type === 'agent-start').map((e) => (e as { agent: string }).agent);
    const dones = evs.filter((e) => e.type === 'agent-done').map((e) => (e as { agent: string }).agent);
    expect(starts.sort()).toEqual(['backend-dev', 'frontend-dev']);
    expect(dones.sort()).toEqual(['backend-dev', 'frontend-dev']);
    const results = evs.filter((e): e is Extract<BuildEvent, { type: 'result' }> => e.type === 'result');
    expect(results).toHaveLength(1);
    expect(results[0]!.ok).toBe(true);
    expect(results[0]!.numTurns).toBeGreaterThan(0);
    expect(results[0]!.costUsd).toBeGreaterThan(0);
    expect(results[0]!.sessionId).toMatch(/\w/);
  });

  it('chunk cắt giữa dòng vẫn ra đủ sự kiện', () => {
    const whole = createStreamParser({ cwd: '.' });
    const expected = [...whole.push(sample), ...whole.end()].length;
    const p = createStreamParser({ cwd: '.' });
    const got: BuildEvent[] = [];
    for (let i = 0; i < sample.length; i += 97) got.push(...p.push(sample.slice(i, i + 97)));
    got.push(...p.end());
    expect(got).toHaveLength(expected);
  });

  it('ignores malformed line – bỏ qua dòng hỏng, không ném lỗi', () => {
    const p = createStreamParser({ cwd: '.' });
    expect(() => p.push('{bad\n')).not.toThrow();
    expect(p.push('{bad\n')).toEqual([]);
  });

  it('truncates long text – lời Agent dài bị cắt còn ≤ 300 ký tự', () => {
    const p = createStreamParser({ cwd: '.' });
    const evs = p.push(line({ type: 'assistant', message: { content: [{ type: 'text', text: 'x'.repeat(5000) }] } }));
    const log = evs.find((e) => e.type === 'log') as { message: string };
    expect(log.message.length).toBeLessThanOrEqual(300);
  });

  it('Edit/Write sinh sự kiện edit với đường dẫn tương đối', () => {
    const p = createStreamParser({ cwd: 'D:/builds/sample' });
    const evs = p.push(line({ type: 'assistant', message: { content: [
      { type: 'tool_use', id: 't1', name: 'Edit', input: { file_path: 'D:\\builds\\sample\\docs\\TASKS.md' } },
      { type: 'tool_use', id: 't2', name: 'Write', input: { file_path: 'backend/src/app.ts' } },
    ] } }));
    expect(evs.filter((e) => e.type === 'edit')).toEqual([{ type: 'edit', path: 'docs/TASKS.md' }, { type: 'edit', path: 'backend/src/app.ts' }]);
  });

  it('result lỗi → ok=false kèm lý do', () => {
    const p = createStreamParser({ cwd: '.' });
    const evs = p.push(line({ type: 'result', subtype: 'error_during_execution', is_error: true, num_turns: 2, total_cost_usd: 0.1, session_id: 's', result: 'Invalid API key · Please run /login' }));
    expect(evs).toEqual([{ type: 'result', ok: false, costUsd: 0.1, numTurns: 2, sessionId: 's', error: 'Invalid API key · Please run /login' }]);
  });
});

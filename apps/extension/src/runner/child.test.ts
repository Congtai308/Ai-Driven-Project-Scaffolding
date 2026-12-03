import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MODEL_PRESETS, type RunnerMessage } from '@aipco/contracts';
import { AiUnavailableError, type TeamTask } from '@aipco/core/team';
import { z } from 'zod';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startRun } from './child.js';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI run ')); });
afterEach(() => rm(dir, { recursive: true, force: true }));

const cmd = () => ({ type: 'start' as const, projectDir: dir, untilStep: 'scaffold' as const, demo: true });

async function go() {
  const sent: RunnerMessage[] = [];
  await startRun(cmd(), { send: (m) => sent.push(m), control: { paused: false }, delayMs: 0 });
  return sent;
}

describe('startRun (bộ Agent giả)', () => {
  it('ghi run.json done, steps.jsonl có G1 G2a G2 G3, project.json đủ bước tới scaffold', async () => {
    const sent = await go();
    expect(sent.at(-1)).toEqual({ type: 'done', status: 'done' });
    const runId = (sent.find((m) => m.type === 'event') as Extract<RunnerMessage, { type: 'event' }>).event.runId;
    expect(runId).toMatch(/^\d{8}-\d{6}-[0-9a-f]{4}$/);
    const root = join(dir, '.aipso');
    const run = JSON.parse(await readFile(join(root, 'runs', runId, 'run.json'), 'utf8'));
    expect(run).toMatchObject({ id: runId, status: 'done', fromStep: 'analyze' });
    const gates = (await readFile(join(root, 'runs', runId, 'steps.jsonl'), 'utf8')).trim().split('\n').map((l) => JSON.parse(l).gate);
    expect(new Set(gates)).toEqual(new Set(['G1', 'G2a', 'G2', 'G3']));
    const project = JSON.parse(await readFile(join(root, 'project.json'), 'utf8'));
    expect(project.steps).toEqual({ analyze: 'done', design: 'done', scaffold: 'done', build: 'pending' });
    await expect(readFile(join(root, 'run.lock'))).rejects.toThrow();
  });

  it('run.lock của PID đã chết không chặn startRun', async () => {
    await mkdir(join(dir, '.aipso'), { recursive: true });
    await writeFile(join(dir, '.aipso', 'run.lock'), JSON.stringify({ pid: 2147483646, startedAt: '2026-12-03T00:00:00.000Z' }));
    const sent = await go();
    expect(sent.at(-1)).toEqual({ type: 'done', status: 'done' });
  });

  it('lock của tiến trình còn sống → gửi error, không chạy', async () => {
    await mkdir(join(dir, '.aipso'), { recursive: true });
    await writeFile(join(dir, '.aipso', 'run.lock'), JSON.stringify({ pid: process.pid, startedAt: '2026-12-03T00:00:00.000Z' }));
    const sent = await go();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'error' });
  });
});

describe('startRun với AI', () => {
  const ai = () => ({ mode: 'subscription' as const, models: MODEL_PRESETS.balanced, cacheDir: join(dir, 'llm-cache') });
  const Out = z.object({ text: z.string() });
  const callTask = (run: TeamTask['run']): TeamTask => ({ id: 'spec', agent: 'spec', step: 'analyze', inputs: [], output: { kind: 'spec', path: 'spec/spec.json', schema: Out }, run }) as TeamTask;

  it('mỗi lời gọi AI ghi một dòng calls.jsonl (model, phiên bản prompt, token), không có nội dung prompt', async () => {
    const sent: RunnerMessage[] = [];
    const task = callTask(async (ctx) => ({ text: (await ctx.call({ promptVersion: 'spec.v1', system: 'BI-MAT-SYS', user: 'BI-MAT-USER' })).text }));
    const providerFor = (model: string) => ({ name: 'claude-code' as const, model, complete: async () => ({ text: 'xin chao', inputTokens: 12, outputTokens: 3 }) });
    await startRun({ ...cmd(), ai: ai() }, { send: (m) => sent.push(m), control: { paused: false }, tasks: [task], providerFor });
    expect(sent.at(-1)).toEqual({ type: 'done', status: 'done' });
    const runId = (sent.find((m) => m.type === 'event') as Extract<RunnerMessage, { type: 'event' }>).event.runId;
    const raw = await readFile(join(dir, '.aipso', 'runs', runId, 'calls.jsonl'), 'utf8');
    expect(raw).not.toMatch(/BI-MAT/);
    expect(JSON.parse(raw.trim())).toMatchObject({ agent: 'spec', model: 'claude-sonnet-5-5', promptVersion: 'spec.v1', tokensIn: 12, tokensOut: 3, cacheHit: false });
    const run = JSON.parse(await readFile(join(dir, '.aipso', 'runs', runId, 'run.json'), 'utf8'));
    expect(run).toMatchObject({ tokensIn: 12, tokensOut: 3 });
  });

  it('AI không dùng được → run paused, sự kiện pause có lời nhắn', async () => {
    const sent: RunnerMessage[] = [];
    const task = callTask(async () => { throw new AiUnavailableError('Claude Code chưa đăng nhập'); });
    await startRun({ ...cmd(), ai: ai() }, { send: (m) => sent.push(m), control: { paused: false }, tasks: [task] });
    expect(sent.at(-1)).toEqual({ type: 'done', status: 'paused' });
    const pause = sent.find((m) => m.type === 'event' && m.event.kind === 'pause') as Extract<RunnerMessage, { type: 'event' }>;
    expect(pause.event).toMatchObject({ reason: 'ai', detail: 'Claude Code chưa đăng nhập' });
  });
});

describe('startRun dọn lần chạy cũ', () => {
  it('keepRuns 1: chạy 2 lần chỉ còn thư mục của lần mới nhất', async () => {
    const run = async (day: string) => {
      const sent: RunnerMessage[] = [];
      await startRun({ ...cmd(), keepRuns: 1 }, { send: (m) => sent.push(m), control: { paused: false }, delayMs: 0, now: () => new Date(`${day}T00:00:00.000Z`) });
      return (sent.find((m) => m.type === 'event') as Extract<RunnerMessage, { type: 'event' }>).event.runId;
    };
    await run('2026-12-01');
    const second = await run('2026-12-02');
    const { readdir } = await import('node:fs/promises');
    expect(await readdir(join(dir, '.aipso', 'runs'))).toEqual([second]);
  });
});

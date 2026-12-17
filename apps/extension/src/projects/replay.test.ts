import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { replaySnapshot } from './replay.js';

let dir: string;
const RUN = '20261214-084406-191a';
const at = '2026-12-14T08:44:06.200Z';
const runDir = () => join(dir, '.aipso', 'runs', RUN);

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI replay '));
  await mkdir(runDir(), { recursive: true });
  await writeFile(join(dir, '.aipso', 'project.json'), JSON.stringify({ schemaVersion: 1, id: '8323f835-100f-43d9-87d2-d830a117b7e0', name: 'WEB Tin Tức', description: 'Website tin tức Sông Xanh', aipsoVersion: '0.1.0', createdAt: at, steps: { analyze: 'done', design: 'paused', scaffold: 'pending', build: 'pending' } }));
  await writeFile(join(runDir(), 'run.json'), JSON.stringify({ id: RUN, startedAt: at, finishedAt: '2026-12-14T08:53:23.199Z', status: 'paused', fromStep: 'design', tokensIn: 609083, tokensOut: 146779, pauseReason: 'user', pauseScreen: null }));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('replaySnapshot – mở lại M3 của dự án đang dở', () => {
  it('chưa chạy lần nào thì null', async () => {
    await rm(join(dir, '.aipso', 'runs'), { recursive: true });
    expect(await replaySnapshot(dir)).toBeNull();
  });

  it('có events.jsonl: phát lại việc, cổng, token; trạng thái cuối theo run.json', async () => {
    const ev = [
      { kind: 'run.start', runId: RUN, at, untilStep: 'scaffold' },
      { kind: 'task.start', runId: RUN, at, taskId: 'spec', agent: 'spec', step: 'analyze', attempt: 1, level: 'normal' },
      { kind: 'call', runId: RUN, at, taskId: 'spec', tokensIn: 100, tokensOut: 20, cacheHit: false },
      { kind: 'task.done', runId: RUN, at, taskId: 'spec', durationMs: 5000, hash: 'a'.repeat(64) },
      { kind: 'gate', runId: RUN, at, taskId: 'review', gateId: 'G1', passed: true, problems: [] },
      'dòng hỏng',
    ];
    await writeFile(join(runDir(), 'events.jsonl'), ev.map((e, i) => (typeof e === 'string' ? e : JSON.stringify({ seq: i + 1, ...e }))).join('\n'));
    const s = await replaySnapshot(dir);
    expect(s?.runId).toBe(RUN);
    expect(s?.status).toBe('paused');
    expect(s?.pauseReason).toBe('user');
    expect(s?.tasks.spec?.state).toBe('done');
    expect(s?.gates.G1).toBe(true);
    expect(s?.tokens).toBe(120);
  });

  it('lần chạy cũ chỉ có steps.jsonl: bước theo project.json, cổng theo steps.jsonl, token theo run.json', async () => {
    await writeFile(join(runDir(), 'steps.jsonl'), ['{"at":"x","step":"analyze","gate":"G1","passed":true,"durationMs":0,"note":""}', '{"at":"x","step":"design","gate":"G2","passed":true,"durationMs":0,"note":""}'].join('\n'));
    const s = await replaySnapshot(dir);
    expect(s?.steps).toEqual({ analyze: 'done', design: 'paused', scaffold: 'pending', build: 'pending' });
    expect(s?.gates).toEqual({ G1: true, G2: true });
    expect(s?.tokens).toBe(609083 + 146779);
    expect(s?.status).toBe('paused');
  });

  it('có events.jsonl nhưng lần chạy cuối chỉ là pha build: bước đã xong theo project.json vẫn hiện xong, không "chưa"', async () => {
    await writeFile(join(dir, '.aipso', 'project.json'), JSON.stringify({ schemaVersion: 1, id: '8323f835-100f-43d9-87d2-d830a117b7e0', name: 'WEB Tin Tức', description: 'Website tin tức Sông Xanh', aipsoVersion: '0.1.0', createdAt: at, steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'done' } }));
    await writeFile(join(runDir(), 'run.json'), JSON.stringify({ id: RUN, startedAt: at, finishedAt: at, status: 'done', fromStep: 'build', tokensIn: 1, tokensOut: 1 }));
    const ev = [
      { kind: 'run.start', runId: RUN, at, untilStep: 'build' },
      { kind: 'task.start', runId: RUN, at, taskId: 'build-integration', agent: 'build', step: 'build', attempt: 1, level: 'normal' },
      { kind: 'task.done', runId: RUN, at, taskId: 'build-integration', durationMs: 1000, hash: 'b'.repeat(64) },
      { kind: 'step', runId: RUN, at, step: 'build', state: 'done' },
    ];
    await writeFile(join(runDir(), 'events.jsonl'), ev.map((e, i) => JSON.stringify({ seq: i + 1, ...e })).join('\n'));
    const s = await replaySnapshot(dir);
    expect(s?.status).toBe('done');
    expect(s?.steps).toEqual({ analyze: 'done', design: 'done', scaffold: 'done', build: 'done' });
  });
});


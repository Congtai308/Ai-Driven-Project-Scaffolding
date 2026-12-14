import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AipsoStore } from './aipso-store.js';
import { healStaleRun } from './stale.js';

let dir: string;
let store: AipsoStore;
const NOW = () => new Date('2026-12-14T07:50:00.000Z');
const project = (analyze: string) => ({ schemaVersion: 1, id: '8323f835-100f-43d9-87d2-d830a117b7e0', name: 'WEB Tin Tức', description: 'Website tin tức Sông Xanh', aipsoVersion: '0.1.0', createdAt: '2026-12-14T07:14:03.299Z', steps: { analyze, design: 'pending', scaffold: 'pending', build: 'pending' } });
const run = (status: string) => ({ id: '20261214-073613-bb51', startedAt: '2026-12-14T07:36:13.297Z', finishedAt: null, status, fromStep: 'analyze', tokensIn: 0, tokensOut: 0 });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI stale '));
  store = new AipsoStore(dir);
  await mkdir(join(store.root, 'runs', '20261214-073613-bb51'), { recursive: true });
  await writeFile(join(store.root, 'project.json'), JSON.stringify(project('running')));
  await writeFile(join(store.root, 'runs', '20261214-073613-bb51', 'run.json'), JSON.stringify(run('running')));
  await writeFile(join(store.root, 'run.lock'), JSON.stringify({ pid: 18868, startedAt: '2026-12-14T07:36:13.264Z' }));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const readRun = async () => JSON.parse(await readFile(join(store.root, 'runs', '20261214-073613-bb51', 'run.json'), 'utf8'));
const readProject = async () => JSON.parse(await readFile(join(store.root, 'project.json'), 'utf8'));

describe('healStaleRun – lần chạy bỏ dở sau khi tải lại cửa sổ', () => {
  it('tiến trình giữ lock đã chết: run.json và bước "running" thành "paused", xóa run.lock', async () => {
    expect(await healStaleRun(store, NOW, () => false)).toBe(true);
    expect(await readRun()).toMatchObject({ status: 'paused', pauseReason: 'user', finishedAt: '2026-12-14T07:50:00.000Z' });
    expect((await readProject()).steps).toEqual({ analyze: 'paused', design: 'pending', scaffold: 'pending', build: 'pending' });
    await expect(access(join(store.root, 'run.lock'))).rejects.toThrow();
  });

  it('tiến trình giữ lock còn sống (đang chạy thật, có thể ở cửa sổ khác): không đụng tới', async () => {
    expect(await healStaleRun(store, NOW, () => true)).toBe(false);
    expect((await readRun()).status).toBe('running');
    expect((await readProject()).steps.analyze).toBe('running');
  });

  it('không còn run.lock mà run.json vẫn "running" cũng được sửa; lần chạy đã xong thì để nguyên', async () => {
    await rm(join(store.root, 'run.lock'));
    expect(await healStaleRun(store, NOW, () => true)).toBe(true);
    expect((await readRun()).status).toBe('paused');
    await writeFile(join(store.root, 'runs', '20261214-073613-bb51', 'run.json'), JSON.stringify(run('done')));
    await writeFile(join(store.root, 'project.json'), JSON.stringify(project('done')));
    expect(await healStaleRun(store, NOW, () => false)).toBe(false);
    expect((await readRun()).status).toBe('done');
  });
});

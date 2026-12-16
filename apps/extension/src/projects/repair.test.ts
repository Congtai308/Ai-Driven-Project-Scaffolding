import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPartPath, ProjectFile, RunFile, STORE_PATHS, STORE_SCHEMA_VERSION } from '@aipco/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AipsoStore } from '../store/aipso-store.js';
import { repairFinishedRuns } from './repair.js';

let dir: string;
let store: AipsoStore;
const RUN = '20261216-124100-3586';
const project: ProjectFile = {
  schemaVersion: STORE_SCHEMA_VERSION,
  id: '00000000-0000-4000-8000-000000000002',
  name: 'WEB Tin Tức',
  description: 'WEB Tin Tức',
  aipsoVersion: '0.1.0',
  createdAt: '2026-12-14T07:14:03.299Z',
  steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'paused' },
};
const run = (over: Partial<RunFile> = {}): RunFile => ({
  id: RUN, startedAt: '2026-12-16T12:41:00.807Z', finishedAt: '2026-12-16T13:00:06.612Z', status: 'paused', fromStep: 'build', tokensIn: 0, tokensOut: 0, pauseReason: 'user', pauseScreen: null, ...over,
});
const integration = async (runId: string, passed: boolean) =>
  store.writeJson(buildPartPath('_integration'), {
    meta: { kind: 'build:integration', owner: 'build', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId, producedAt: '2026-12-16T13:00:06.584Z' },
    data: { part: '_integration', tasks: ['T10'], commit: 'fa0afe0', rounds: 1, g4: { passed, steps: [], hdsdMissing: [] }, mode: 'sequential', branch: null, reverted: [], assumptions: [], tokensIn: 1, tokensOut: 1 },
  });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI repair '));
  store = new AipsoStore(dir);
  await store.init(project);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('sửa dữ liệu cũ: build xong nhưng lần chạy ghi tạm dừng (L-13)', () => {
  it('phần Tích hợp qua G4 trong chính lần chạy bị ghi "bạn tạm dừng": lần chạy thành done, bước build thành done', async () => {
    await store.writeJson(STORE_PATHS.run(RUN), run());
    await integration(RUN, true);
    await repairFinishedRuns(store);
    expect(await store.readJson(STORE_PATHS.run(RUN), RunFile)).toMatchObject({ status: 'done', pauseReason: null });
    expect((await store.readJson(STORE_PATHS.project, ProjectFile)).steps).toEqual({ analyze: 'done', design: 'done', scaffold: 'done', build: 'done' });
  });

  it('không sửa khi Tích hợp trượt G4, thuộc lần chạy khác, hoặc tạm dừng vì lý do khác', async () => {
    await store.writeJson(STORE_PATHS.run(RUN), run());
    await integration(RUN, false);
    await repairFinishedRuns(store);
    expect(await store.readJson(STORE_PATHS.run(RUN), RunFile)).toMatchObject({ status: 'paused', pauseReason: 'user' });

    await integration('20261214-084406-191a', true);
    await repairFinishedRuns(store);
    expect(await store.readJson(STORE_PATHS.run(RUN), RunFile)).toMatchObject({ status: 'paused' });

    await integration(RUN, true);
    await store.writeJson(STORE_PATHS.run(RUN), run({ pauseReason: 'ai' }));
    await repairFinishedRuns(store);
    expect(await store.readJson(STORE_PATHS.run(RUN), RunFile)).toMatchObject({ status: 'paused', pauseReason: 'ai' });
    expect((await store.readJson(STORE_PATHS.project, ProjectFile)).steps.build).toBe('paused');
  });

  it('dự án chưa có lần chạy hay chưa build: không làm gì, không lỗi', async () => {
    await expect(repairFinishedRuns(store)).resolves.toBeUndefined();
    expect((await store.readJson(STORE_PATHS.project, ProjectFile)).steps.build).toBe('paused');
  });
});

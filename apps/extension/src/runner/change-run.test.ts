import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARTIFACT_PATHS, ChangeList, FeatureList, STORE_PATHS, STORE_SCHEMA_VERSION, type ChangeIntake } from '@aipco/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AipsoStore } from '../store/aipso-store.js';
import { applyChangeInput, finishChange, isApplied, loadPrev, snapshotPrev } from './change-run.js';

let dir: string;
let store: AipsoStore;
const now = new Date('2026-12-17T01:00:00.000Z');
const meta = (kind: string) => ({ kind, owner: 'x', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'r1', producedAt: now.toISOString() });
const put = (path: string, kind: string, data: unknown) => store.writeJson(path, { meta: meta(kind), data });
const f = (id: string, module: string) => ({ id, name: id, description: '', module, priority: 'Must' as const });
const intake: ChangeIntake = { kind: 'feature', summary: 'Thêm bình luận', features: [{ ...f('F02', 'comments'), origin: 'cr' }], removeRequirements: [], uiTargets: [], questions: [], assumptions: [] };

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'cr-run-'));
  store = new AipsoStore(dir);
  await store.init({ schemaVersion: STORE_SCHEMA_VERSION, id: '00000000-0000-4000-8000-000000000001', name: 'Tin tức', description: 'Web tin tức cho trường', aipsoVersion: '0.0.0', createdAt: now.toISOString(), steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'done' } });
  for (const k of ['spec', 'domain', 'architecture', 'design'] as const) await put(ARTIFACT_PATHS[k], k, { cu: k });
  await put(ARTIFACT_PATHS.confirmed, 'confirmed', { features: [f('F01', 'posts')], answers: [], stackLocked: true, by: 'auto' });
  await put(ARTIFACT_PATHS.proposal, 'proposal', { p: 1 });
  await put('modules/posts/module.json', 'build:posts', { part: 'posts', tasks: ['T04'] });
  await store.writeJson(STORE_PATHS.request('CR-01'), { id: 'CR-01', text: 'Thêm bình luận', createdAt: now.toISOString(), status: 'queued' });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('Bộ chạy yêu cầu bổ sung', () => {
  it('chụp bản trước CR một lần; chạy tiếp (artifact đã đổi) vẫn đọc đúng bản trước', async () => {
    const khung = join(dir, 'khung');
    await mkdir(khung, { recursive: true });
    await writeFile(join(khung, 'blueprint.json'), '{"project":{"slug":"tin-tuc"}}');
    await snapshotPrev(store, 'CR-01', khung);
    await put(ARTIFACT_PATHS.spec, 'spec', { moi: true });
    await snapshotPrev(store, 'CR-01', khung);
    const prev = await loadPrev(store, 'CR-01');
    expect(prev.spec).toEqual({ cu: 'spec' });
    expect(prev.blueprint).toEqual({ project: { slug: 'tin-tuc' } });
    expect(prev.build.get('build-module:posts')).toMatchObject({ tasks: ['T04'] });
  });

  it('áp phần hiểu yêu cầu: bộ chức năng có chức năng mới, câu trả lời gắn đề xuất, CR vào danh sách đã áp (một lần)', async () => {
    const cr = { id: 'CR-01', text: 'Thêm bình luận', createdAt: now.toISOString(), status: 'running' as const };
    expect(await isApplied(store, 'CR-01')).toBe(false);
    await applyChangeInput(store, cr, intake, null, now);
    await applyChangeInput(store, cr, intake, null, now);
    expect((await store.readJson(STORE_PATHS.features, FeatureList)).features.map((x) => x.id)).toEqual(['F01', 'F02']);
    expect((await store.readJson(STORE_PATHS.changes, ChangeList)).changes).toEqual([{ id: 'CR-01', text: 'Thêm bình luận', kind: 'feature' }]);
    expect(await isApplied(store, 'CR-01')).toBe(true);
  });

  it('ghi trạng thái và mã lần chạy của CR', async () => {
    await finishChange(store, 'CR-01', 'paused', 'r9');
    expect(JSON.parse((await import('node:fs')).readFileSync(join(store.root, STORE_PATHS.request('CR-01')), 'utf8'))).toMatchObject({ status: 'paused', runId: 'r9' });
  });
});

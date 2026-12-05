import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { STORE_SCHEMA_VERSION } from '@aipco/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AipsoStore } from '../store/aipso-store.js';
import { initRepo } from './git.js';
import { buildGithubView } from './view.js';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI ghv ')); });
afterEach(() => rm(dir, { recursive: true, force: true }));
const memo = { busy: null, error: null, notice: null, scan: null };
const meta = { kind: 'x', owner: 'scaffold', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'r', producedAt: '2026-12-05T00:00:00.000Z' };

describe('buildGithubView (M5)', () => {
  it('chưa có dự án → project null; chưa dựng khung → khungDir null', async () => {
    expect((await buildGithubView(null, memo)).project).toBeNull();
    const store = new AipsoStore(dir);
    await store.init({ schemaVersion: STORE_SCHEMA_VERSION, id: '7f1c0c0e-3f5b-4f0a-9a43-1d2f3c4b5a61', name: 'Quán cà phê', description: 'Web đặt món cho quán', aipsoVersion: 't', createdAt: '2026-12-01T00:00:00.000Z', steps: { analyze: 'done', design: 'done', scaffold: 'pending', build: 'pending' } });
    expect((await buildGithubView(dir, memo)).project).toEqual({ name: 'Quán cà phê', slug: null, khungDir: null });
  });

  it('có khung (outDir) có git: thư mục khung, tên repo <slug>-aipso, nhánh main', async () => {
    const store = new AipsoStore(dir);
    await store.init({ schemaVersion: STORE_SCHEMA_VERSION, id: '7f1c0c0e-3f5b-4f0a-9a43-1d2f3c4b5a61', name: 'Quán cà phê', description: 'Web đặt món cho quán', aipsoVersion: 't', createdAt: '2026-12-01T00:00:00.000Z', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'pending' } });
    await store.writeJson('design/scaffold.json', { meta, data: { slug: 'quan-ca-phe', outDir: 'cafe' } });
    await mkdir(join(dir, 'cafe'));
    await writeFile(join(dir, 'cafe', 'README.md'), '# x');
    await initRepo(join(dir, 'cafe'));
    const v = await buildGithubView(dir, memo);
    expect(v.project?.khungDir).toBe(join(dir, 'cafe'));
    expect(v.repoName).toBe('quan-ca-phe-aipso');
    expect(v.git?.branch).toBe('main');
    expect(v.record).toBeNull();
  });
});

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARTIFACT_PATHS, STORE_PATHS, STORE_SCHEMA_VERSION } from '@aipco/contracts';
import { gitAt } from '@aipco/core/team';
import { afterEach, describe, expect, it } from 'vitest';
import { AipsoStore } from '../store/aipso-store.js';
import { updateProjectReport } from './project-report.js';

let root = '';
afterEach(() => (root ? rmSync(root, { recursive: true, force: true }) : undefined));

/** Khung là repo git có một commit đầu, nằm trong thư mục dự án. */
async function tempRepo(files: Record<string, string>): Promise<string> {
  root = mkdtempSync(join(tmpdir(), 'NGUYỄN CÔNG TÀI report '));
  const khung = join(root, 'khung');
  mkdirSync(khung, { recursive: true });
  for (const [p, c] of Object.entries(files)) writeFileSync(join(khung, p), c);
  const git = gitAt(khung);
  await git.raw(['init', '-q', '-b', 'main']);
  await git.raw(['config', 'user.email', 'test@example.com']);
  await git.raw(['config', 'user.name', 'Test']);
  await git.raw(['add', '-A']);
  await git.raw(['commit', '-q', '-m', 'chore: khung']);
  return khung;
}

async function setup() {
  const khung = await tempRepo({ 'README.md': '# Khung\n' });
  const dir = join(khung, '..');
  const store = new AipsoStore(dir);
  await store.init({ schemaVersion: STORE_SCHEMA_VERSION, id: '00000000-0000-4000-8000-000000000009', name: 'Quán cà phê', description: 'Web đặt món', aipsoVersion: '0.0.0', createdAt: '2026-12-20T00:00:00.000Z', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'pending' } });
  await store.writeJson(STORE_PATHS.topic, { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'docs', files: ['SRS.md'] }, uiStyle: 'am-cung', autoUi: true });
  mkdirSync(join(store.root, STORE_PATHS.docs), { recursive: true });
  writeFileSync(join(store.root, STORE_PATHS.docs, 'SRS.md'), '# SRS\nFR-01 Đặt món.');
  return { khung, dir, store };
}

describe('updateProjectReport (S2-91)', () => {
  it('chưa dựng khung: không làm gì', async () => {
    const { dir, store } = await setup();
    expect(await updateProjectReport(store, dir)).toEqual([]);
  });

  it('ghi báo cáo + đầu vào, commit riêng chỉ các file đó (không cuốn file Build đang sửa dở); chạy lại không đổi thì không commit', async () => {
    const { khung, dir, store } = await setup();
    const meta = { kind: 'scaffold', owner: 'scaffold', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'r1', producedAt: '2026-12-20T00:00:00.000Z' };
    await store.writeJson(ARTIFACT_PATHS.scaffold, { meta, data: { slug: 'quan-ca-phe', files: 10, counts: { requirements: 1, entities: 1, endpoints: 1, pages: 1, modules: 1 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'khung' } });
    // Build đang sửa dở một file: không được commit cùng báo cáo.
    writeFileSync(join(khung, 'dang-sua.ts'), 'x');
    const opts = { copyInputs: true, cost: { vndPerUsd: 26_000, plan: { usdPerMonth: 22, tokensPerMonth: 105_000_000 }, buildModel: 'claude-sonnet-5-5' } };
    const changed = await updateProjectReport(store, dir, opts);
    expect(changed.sort()).toEqual(['docs/BAO-CAO-DU-AN.md', 'docs/input/README.md', 'docs/input/SRS.md']);
    const git = gitAt(khung);
    expect((await git.raw(['log', '-1', '--format=%s'])).trim()).toBe('docs(report): cập nhật báo cáo dự án');
    expect((await git.raw(['show', '--name-only', '--format=', 'HEAD'])).trim().split('\n').sort()).toEqual(changed.sort());
    expect((await git.raw(['status', '--porcelain'])).trim()).toBe('?? dang-sua.ts');
    expect(readFileSync(join(khung, 'docs', 'BAO-CAO-DU-AN.md'), 'utf8')).toContain('# Báo cáo dự án: Quán cà phê');
    const head = (await git.raw(['rev-parse', 'HEAD'])).trim();
    expect(await updateProjectReport(store, dir, opts)).toEqual([]);
    expect((await git.raw(['rev-parse', 'HEAD'])).trim()).toBe(head);
  });
});

import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARTIFACT_PATHS, STORE_PATHS, STORE_SCHEMA_VERSION } from '@aipco/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.setConfig({ testTimeout: 60_000 });
import { AipsoStore } from '../store/aipso-store.js';
import { approveIntake, cancelChange, intakeApproved, listChanges, openChange, submitChange } from './changes.js';

let dir: string;
let backupRoot: string;
let khung: string;
const now = new Date('2026-12-17T01:00:00.000Z');
const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: khung, encoding: 'utf8' }).trim();

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'cr-'));
  backupRoot = await mkdtemp(join(tmpdir(), 'cr-bk-'));
  const store = new AipsoStore(dir);
  await store.init({ schemaVersion: STORE_SCHEMA_VERSION, id: '00000000-0000-4000-8000-000000000001', name: 'Tin tức', description: 'Web tin tức cho trường', aipsoVersion: '0.0.0', createdAt: now.toISOString(), steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'done' } });
  const meta = { kind: 'scaffold', owner: 'scaffold', schemaVersion: 1, inputs: {}, hash: 'a'.repeat(64), runId: 'r1', producedAt: now.toISOString() };
  await store.writeJson(ARTIFACT_PATHS.scaffold, { meta, data: { slug: 'tin-tuc', files: 1, counts: { requirements: 1, entities: 1, endpoints: 1, pages: 1, modules: 1 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'tin-tuc' } });
  await store.writeJson(STORE_PATHS.features, { features: [{ id: 'F01', name: 'Xem tin', description: '', module: 'posts', priority: 'Must' }] });
  khung = join(dir, 'tin-tuc');
  await mkdir(khung, { recursive: true });
  git('init', '-q');
  git('config', 'core.autocrlf', 'false');
  await writeFile(join(khung, 'a.ts'), 'cũ\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'khung');
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
  await rm(backupRoot, { recursive: true, force: true });
});

describe('Yêu cầu bổ sung: gửi, mở, duyệt, hủy', () => {
  it('gửi hai lần → CR-01, CR-02 đều chờ; mở là CR cũ nhất; nội dung rỗng hoặc quá dài bị từ chối', async () => {
    const a = await submitChange(dir, ' Thêm bình luận ', now, { backupRoot });
    const b = await submitChange(dir, 'Trang chủ 3 cột', now, { backupRoot });
    expect([a.id, a.status, a.text, b.id]).toEqual(['CR-01', 'queued', 'Thêm bình luận', 'CR-02']);
    expect(a.backup?.khungHead).toBe(git('rev-parse', 'HEAD'));
    expect((await openChange(dir))?.id).toBe('CR-01');
    expect((await listChanges(dir)).map((c) => c.id)).toEqual(['CR-01', 'CR-02']);
    await expect(submitChange(dir, '   ', now, { backupRoot })).rejects.toThrow('trống');
    await expect(submitChange(dir, 'x'.repeat(4001), now, { backupRoot })).rejects.toThrow('4000');
  });

  it('duyệt phần hiểu yêu cầu', async () => {
    const a = await submitChange(dir, 'Thêm bình luận', now, { backupRoot });
    expect(await intakeApproved(dir, a.id)).toBe(false);
    await approveIntake(dir, a.id, now);
    expect(await intakeApproved(dir, a.id)).toBe(true);
  });

  it('hủy sau khi CR đã commit vào khung (và còn phần dở chưa commit): khung về đúng nội dung trước CR bằng commit hoàn tác, .aipso/ về bản trước, lịch sử còn', async () => {
    const a = await submitChange(dir, 'Thêm bình luận', now, { backupRoot });
    const store = new AipsoStore(dir);
    await store.writeJson(STORE_PATHS.features, { features: [] });
    await store.writeJson(STORE_PATHS.changes, { changes: [{ id: 'CR-01', text: 'Thêm bình luận', kind: 'feature' }] });
    await writeFile(join(khung, 'a.ts'), 'mới\n');
    await writeFile(join(khung, 'b.ts'), 'thêm\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'feat: CR-01');
    await writeFile(join(khung, 'c.ts'), 'dở\n');
    const before = Number(git('rev-list', '--count', 'HEAD'));
    await cancelChange(dir, a.id, now);
    expect(await readFile(join(khung, 'a.ts'), 'utf8')).toBe('cũ\n');
    expect(git('ls-files')).toBe('a.ts');
    expect(Number(git('rev-list', '--count', 'HEAD'))).toBe(before + 2);
    expect(JSON.parse(await readFile(join(store.root, STORE_PATHS.features), 'utf8')).features).toHaveLength(1);
    await expect(readFile(join(store.root, STORE_PATHS.changes), 'utf8')).rejects.toThrow();
    expect((await listChanges(dir))[0]!.status).toBe('cancelled');
    expect(await openChange(dir)).toBeNull();
  });

  it('hủy khi build song song đã ghép nhánh module (commit ghép): khung vẫn về đúng nội dung trước CR', async () => {
    const a = await submitChange(dir, 'Thêm bình luận', now, { backupRoot });
    git('checkout', '-q', '-b', 'mod/comments');
    await writeFile(join(khung, 'comments.ts'), 'module mới\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'feat(comments): T06');
    git('checkout', '-q', '-');
    await writeFile(join(khung, 'a.ts'), 'sửa trên nhánh chính\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'feat: CR-01 file chung');
    git('merge', '-q', '--no-ff', '-m', 'merge: module comments (T06)', 'mod/comments');
    await cancelChange(dir, a.id, now);
    expect(await readFile(join(khung, 'a.ts'), 'utf8')).toBe('cũ\n');
    expect(git('ls-files')).toBe('a.ts');
    expect(git('status', '--porcelain')).toBe('');
    expect(git('log', '-1', '--format=%s')).toBe('revert: hủy yêu cầu bổ sung CR-01');
  });
});

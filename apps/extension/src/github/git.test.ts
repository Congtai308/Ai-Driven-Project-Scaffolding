import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { commitAll, initRepo, ownerRepoOf, readRepo } from './git.js';

let dir: string;
const git = (...a: string[]) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI git ')); });
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('git của thư mục khung (M5)', () => {
  it('chưa là git repo → null', async () => {
    expect(await readRepo(dir)).toBeNull();
  });

  it('khởi tạo: nhánh main, commit đầu "chore: khung project AIPSO"; đọc nhánh, số commit, commit gần đây, không bẩn', async () => {
    await writeFile(join(dir, 'README.md'), '# Khung');
    await initRepo(dir);
    const r = (await readRepo(dir))!;
    expect(r.branch).toBe('main');
    expect(r.branches).toEqual([{ name: 'main', commits: 1, merged: true, current: true }]);
    expect(r.commits[0]).toMatchObject({ subject: 'chore: khung project AIPSO' });
    expect(r.commits[0]!.hash).toMatch(/^[0-9a-f]{7,}$/);
    expect(r.dirty).toBe(0);
    expect(r.remote).toBeNull();
  });

  it('nhánh module đã ghép vào main hiện merged; file đổi chưa commit đếm vào dirty; commitAll commit hết', async () => {
    await writeFile(join(dir, 'a.txt'), '1');
    await initRepo(dir);
    git('checkout', '-q', '-b', 'mod/menu');
    await writeFile(join(dir, 'b.txt'), '2');
    git('add', '-A');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'T05 menu');
    git('checkout', '-q', 'main');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'merge', '-q', '--no-ff', '-m', 'Ghép mod/menu', 'mod/menu');
    await writeFile(join(dir, 'c.txt'), '3');
    const r = (await readRepo(dir))!;
    expect(r.branches.find((b) => b.name === 'mod/menu')).toMatchObject({ merged: true, commits: 2 });
    expect(r.dirty).toBe(1);
    expect(await commitAll(dir, 'chore: cập nhật khung AIPSO')).toBe(true);
    expect((await readRepo(dir))!.dirty).toBe(0);
    expect(await commitAll(dir, 'không có gì')).toBe(false);
  });

  it('đọc remote GitHub (https, ssh) ra owner/tên; remote lạ thì null', async () => {
    expect(ownerRepoOf('https://github.com/nhom4/quan-ca-phe-aipso.git')).toEqual({ owner: 'nhom4', name: 'quan-ca-phe-aipso' });
    expect(ownerRepoOf('git@github.com:nhom4/quan-ca-phe-aipso.git')).toEqual({ owner: 'nhom4', name: 'quan-ca-phe-aipso' });
    expect(ownerRepoOf('https://gitlab.com/a/b.git')).toBeNull();
  });
});

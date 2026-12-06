import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gitAt } from './git';
import { cleanupTemp, tempRepo } from './temp-repo';

// Git thật trên Windows chậm khi cả bộ test chạy song song.
vi.setConfig({ testTimeout: 60_000 });
afterEach(cleanupTemp);

describe('gitAt: thao tác git cho Build Agent (git thật)', () => {
  it('changed gồm file sửa và file mới; revertPaths trả về base, file mới bị xóa', async () => {
    const dir = await tempRepo();
    const g = gitAt(dir);
    const base = await g.head();
    writeFileSync(join(dir, 'a.txt'), 'đổi\n');
    mkdirSync(join(dir, 'b'));
    writeFileSync(join(dir, 'b', 'moi.ts'), 'x');
    expect((await g.changed(base)).sort()).toEqual(['a.txt', 'b/moi.ts']);
    await g.revertPaths(base, ['a.txt', 'b/moi.ts']);
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('một\nhai\nba\n');
    expect(existsSync(join(dir, 'b', 'moi.ts'))).toBe(false);
    expect(await g.dirty()).toBe(false);
  });

  it('commitAll trả sha, không có gì để commit thì null; isAncestor theo lịch sử HEAD', async () => {
    const dir = await tempRepo();
    const g = gitAt(dir);
    expect(await g.commitAll('trống')).toBeNull();
    writeFileSync(join(dir, 'c.txt'), 'c');
    const sha = (await g.commitAll('feat: c'))!;
    expect(sha).toMatch(/^[0-9a-f]{40}$/);
    expect(await g.isAncestor(sha)).toBe(true);
    await g.resetHard(`${sha}~1`);
    expect(await g.isAncestor(sha)).toBe(false);
    expect(await g.isAncestor('0000000000000000000000000000000000000000')).toBe(false);
  });

  it('merge sạch: commit ghép --no-ff, mergedBranch nhận ra; xung đột: tự abort, báo file', async () => {
    const dir = await tempRepo();
    const g = gitAt(dir);
    const base = await g.head();
    const wt = join(dir, '..', `${dir.split(/[\\/]/).pop()}-wt`);
    await g.worktreeAdd(wt, 'mod/x', base);
    const w = gitAt(wt);
    writeFileSync(join(wt, 'x.txt'), 'x');
    await w.commitAll('feat(x): T04');
    const ok = await g.merge('mod/x', 'merge: module x');
    expect(ok).toEqual({ ok: true, conflicts: [] });
    expect(await g.mergedBranch('mod/x')).toBe(true);
    expect(existsSync(join(dir, 'x.txt'))).toBe(true);

    writeFileSync(join(wt, 'a.txt'), 'nhánh\n');
    await w.commitAll('feat(x): sửa a');
    writeFileSync(join(dir, 'a.txt'), 'chính\n');
    await g.commitAll('feat: sửa a ở chính');
    const bad = await g.merge('mod/x', 'merge: module x lần 2');
    expect(bad).toEqual({ ok: false, conflicts: ['a.txt'] });
    expect(await g.mergeInProgress()).toBe(false);
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('chính\n');
  });

  it('abortMerge gỡ trạng thái ghép dở (MERGE_HEAD) để chạy tiếp', async () => {
    const dir = await tempRepo();
    const g = gitAt(dir);
    const base = await g.head();
    const wt = join(dir, '..', `${dir.split(/[\\/]/).pop()}-wt`);
    await g.worktreeAdd(wt, 'mod/y', base);
    writeFileSync(join(wt, 'y.txt'), 'y');
    await gitAt(wt).commitAll('feat(y)');
    await g.raw(['merge', '--no-ff', '--no-commit', 'mod/y']);
    expect(await g.mergeInProgress()).toBe(true);
    await g.abortMerge();
    expect(await g.mergeInProgress()).toBe(false);
    expect(existsSync(join(dir, 'y.txt'))).toBe(false);
  });

  it('stash cất cây bẩn có tên, trả tên; cây sạch trả null', async () => {
    const dir = await tempRepo();
    const g = gitAt(dir);
    expect(await g.stash('aipso: thử')).toBeNull();
    writeFileSync(join(dir, 'a.txt'), 'bẩn\n');
    writeFileSync(join(dir, 'moi.txt'), 'mới');
    expect(await g.stash('aipso: thử')).toBe('aipso: thử');
    expect(await g.dirty()).toBe(false);
  });

  it('worktreeRemove gỡ junction trước: node_modules của nhánh chính còn nguyên', async () => {
    const dir = await tempRepo({ '.gitignore': 'node_modules\n', 'a.txt': 'a' });
    mkdirSync(join(dir, 'node_modules'));
    writeFileSync(join(dir, 'node_modules', 'keep.txt'), 'giữ');
    const g = gitAt(dir);
    const wt = join(dir, '..', `${dir.split(/[\\/]/).pop()}-wt`);
    await g.worktreeAdd(wt, 'mod/z', await g.head());
    symlinkSync(join(dir, 'node_modules'), join(wt, 'node_modules'), 'junction');
    expect(existsSync(join(wt, 'node_modules', 'keep.txt'))).toBe(true);
    await g.worktreeRemove(wt);
    expect(existsSync(wt)).toBe(false);
    expect(readFileSync(join(dir, 'node_modules', 'keep.txt'), 'utf8')).toBe('giữ');
    await g.branchDelete('mod/z');
  });
});

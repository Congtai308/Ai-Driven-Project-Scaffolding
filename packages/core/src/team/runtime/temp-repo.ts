import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gitAt } from './git';

/** Thư mục tạm của test (repo, worktree): xóa ở afterEach bằng cleanupTemp(). Không dùng trong mã chạy thật. */
const made: string[] = [];

export function tempDir(prefix = 'aipso-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  made.push(dir);
  return dir;
}

/** Repo git thật trong thư mục tạm, có commit đầu tiên "chore: khung". */
export async function tempRepo(files: Record<string, string> = { 'a.txt': 'một\nhai\nba\n' }): Promise<string> {
  const dir = join(tempDir('aipso-git-'), 'khung');
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), c);
  }
  mkdirSync(dir, { recursive: true });
  const g = gitAt(dir);
  await g.init();
  // Máy CI không có danh tính git toàn cục: lệnh git thô trong test (merge --no-commit…) cần danh tính cục bộ.
  await g.raw(['config', 'user.name', 'AIPSO test']);
  await g.raw(['config', 'user.email', 'test@aipso.local']);
  await g.commitAll('chore: khung');
  return dir;
}

export function cleanupTemp(): void {
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
}

import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join, relative, resolve, isAbsolute } from 'node:path';

const ASCII_PATH = /^[\x20-\x7E]+$/;

const git = (cwd: string, args: string[]) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

/**
 * Chép gói sang thư mục build riêng + git init + commit baseline (spec 5.1 bước 1).
 * Thư mục build phải không dấu (công cụ Windows lỗi với đường dẫn có dấu) và nằm NGOÀI repo AIPSO
 * (Claude Code tự đọc CLAUDE.md của thư mục cha).
 */
export function prepareWorkspace(o: { srcDir: string; buildsDir: string; slug: string; runId: string; repoRoot: string }): string {
  const builds = resolve(o.buildsDir);
  if (!ASCII_PATH.test(builds)) throw new Error(`BUILDS_DIR phải là đường dẫn không dấu (hiện: ${o.buildsDir})`);
  const rel = relative(resolve(o.repoRoot), builds);
  if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) throw new Error('BUILDS_DIR phải nằm ngoài repo AIPSO');

  const dir = join(builds, `${o.slug}-${o.runId.replace(/-/g, '').slice(0, 8)}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(builds, { recursive: true });
  cpSync(o.srcDir, dir, { recursive: true });
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['add', '-A']);
  git(dir, ['-c', 'user.name=AIPSO', '-c', 'user.email=aipso@local', '-c', 'core.autocrlf=false', 'commit', '-q', '-m', 'chore: baseline gói AIPSO']);
  return dir;
}

/** Giữ việc dở khi dừng/hết giờ (spec 5.5): commit mọi thay đổi chưa commit. Trả false nếu không có gì để commit. */
export function commitWip(dir: string, message = 'wip: dừng giữa chừng'): boolean {
  git(dir, ['add', '-A']);
  try {
    git(dir, ['diff', '--cached', '--quiet']);
    return false;
  } catch {
    git(dir, ['-c', 'user.name=AIPSO', '-c', 'user.email=aipso@local', 'commit', '-q', '-m', message]);
    return true;
  }
}

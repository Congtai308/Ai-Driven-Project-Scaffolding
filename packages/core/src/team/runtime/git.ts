import { execFile } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, rmSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

export class GitError extends Error {
  constructor(message: string, readonly stderr: string) {
    super(message);
    this.name = 'GitError';
  }
}

/** Thao tác git của Build Agent trên một thư mục (khung hoặc worktree). Chạy git thật; test dùng repo tạm. */
export interface Git {
  readonly cwd: string;
  /** Thư mục này là gốc một repo git (có .git riêng, không tính repo cha). */
  isRepo(): Promise<boolean>;
  init(): Promise<void>;
  head(): Promise<string>;
  /** sha còn trong lịch sử của ref (mặc định HEAD; người dùng chưa reset mất). */
  isAncestor(sha: string, ref?: string): Promise<boolean>;
  /** File khác so với base (gồm file chưa track, file xóa), đường dẫn tương đối dấu '/'. */
  changed(base: string): Promise<string[]>;
  /** File về nội dung ở base; file không có ở base thì xóa. */
  revertPaths(base: string, paths: string[]): Promise<void>;
  /** add -A + commit; null khi không có gì để commit. */
  commitAll(msg: string): Promise<string | null>;
  dirty(): Promise<boolean>;
  /** Cất cây bẩn (cả file chưa track) với tên msg; null khi cây sạch. */
  stash(msg: string): Promise<string | null>;
  mergeInProgress(): Promise<boolean>;
  abortMerge(): Promise<void>;
  /** --no-ff; xung đột thì tự abort, trả danh sách file xung đột. */
  merge(branch: string, msg: string): Promise<{ ok: boolean; conflicts: string[] }>;
  /** Như merge nhưng xung đột thì GIỮ trạng thái ghép dở (dấu <<<<<<<) để Agent giải; trả file xung đột. */
  mergeKeep(branch: string, msg: string): Promise<{ ok: boolean; conflicts: string[] }>;
  /** Tên nhánh hiện tại. */
  branchName(): Promise<string>;
  resetHard(sha: string): Promise<void>;
  /** Tạo worktree ở path cho nhánh (chưa có thì tạo từ base); đã có worktree ở path thì giữ. */
  worktreeAdd(path: string, branch: string, base: string): Promise<void>;
  /** Gỡ junction/symlink trong worktree trước (không xóa xuyên sang node_modules của nhánh chính) rồi xóa worktree. */
  worktreeRemove(path: string): Promise<void>;
  branchDelete(branch: string): Promise<void>;
  /** HEAD đã có commit ghép nhánh này (chạy tiếp sau khi dừng giữa lúc ghép: không ghép lần hai). */
  mergedBranch(branch: string): Promise<boolean>;
  /** Lệnh git tùy ý (test, tình huống hiếm). */
  raw(args: string[]): Promise<string>;
}

type Out = { code: number; stdout: string; stderr: string };

function exec(cwd: string, args: string[]): Promise<Out> {
  return new Promise((resolve) => {
    execFile('git', args, { cwd, windowsHide: true, maxBuffer: 64 * 1024 * 1024, encoding: 'utf8' }, (err, stdout, stderr) => {
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? ((err as { code: number }).code) : 1) : 0;
      resolve({ code, stdout, stderr: stderr || (err && !stderr ? err.message : '') });
    });
  });
}

/** Danh tính commit khi máy chưa cấu hình git (CI, máy mới): commit của AIPSO vẫn tạo được. */
const IDENTITY = ['-c', 'user.name=AIPSO', '-c', 'user.email=aipso@localhost'];
const zsplit = (s: string) => s.split('\0').filter(Boolean);

/** Gỡ symlink/junction trong cây (không đi vào .git, không đi xuyên link). */
function unlinkLinks(dir: string, depth = 3): void {
  if (depth < 0 || !existsSync(dir)) return;
  for (const e of readdirSync(dir)) {
    if (e === '.git') continue;
    const p = join(dir, e);
    let st;
    try {
      st = lstatSync(p);
    } catch {
      continue;
    }
    if (st.isSymbolicLink()) unlinkSync(p);
    else if (st.isDirectory() && e !== 'node_modules') unlinkLinks(p, depth - 1);
  }
}

export function gitAt(cwd: string): Git {
  let identity: string[] | null = null;
  const run = (args: string[]) => exec(cwd, args);
  const must = async (args: string[]): Promise<string> => {
    const r = await run(args);
    if (r.code !== 0) throw new GitError(`git ${args.join(' ')} lỗi (mã ${r.code}): ${r.stderr.trim()}`, r.stderr);
    return r.stdout;
  };
  const who = async () => {
    if (identity) return identity;
    const name = await run(['config', 'user.name']);
    const email = await run(['config', 'user.email']);
    identity = name.stdout.trim() && email.stdout.trim() ? [] : IDENTITY;
    return identity;
  };
  /** Pathspec loại .aipso/ khi nó nằm trong khung mà chưa bị ignore (đã ignore thì git tự bỏ, thêm pathspec lại báo lỗi). */
  const noAipso = async (): Promise<string[]> =>
    existsSync(join(cwd, '.aipso')) && (await run(['check-ignore', '-q', '.aipso'])).code !== 0 ? ['--', '.', ':(exclude).aipso'] : [];
  const g: Git = {
    cwd,
    isRepo: async () => existsSync(join(cwd, '.git')),
    async init() {
      await must(['init', '-q']);
      await must(['symbolic-ref', 'HEAD', 'refs/heads/main']);
      // Khung dùng LF (R-ENV): không để autocrlf của máy đổi file khi checkout/hoàn tác.
      await must(['config', 'core.autocrlf', 'false']);
    },
    head: async () => (await must(['rev-parse', 'HEAD'])).trim(),
    isAncestor: async (sha, ref = 'HEAD') => (await run(['merge-base', '--is-ancestor', sha, ref])).code === 0,
    async changed(base) {
      const tracked = zsplit(await must(['diff', '--name-only', '-z', base]));
      const untracked = zsplit(await must(['ls-files', '--others', '--exclude-standard', '-z']));
      return [...new Set([...tracked, ...untracked])].sort();
    },
    async revertPaths(base, paths) {
      for (const p of paths) {
        if ((await run(['cat-file', '-e', `${base}:${p}`])).code === 0) await must(['checkout', base, '--', p]);
        else {
          await run(['rm', '-q', '--cached', '--ignore-unmatch', '--', p]);
          rmSync(join(cwd, p), { force: true });
        }
      }
    },
    async commitAll(msg) {
      // Dữ liệu AIPSO (khung nằm ngay thư mục dự án) không bao giờ vào git của khung.
      await must(['add', '-A', ...(await noAipso())]);
      // Đang ghép (đã giải xung đột): vẫn phải commit để kết thúc lần ghép, kể cả khi nội dung trùng HEAD.
      if ((await run(['diff', '--cached', '--quiet'])).code === 0 && !(await g.mergeInProgress())) return null;
      await must([...(await who()), 'commit', '-q', '-m', msg]);
      return g.head();
    },
    dirty: async () => (await must(['status', '--porcelain'])).trim().length > 0,
    async stash(msg) {
      if (!(await g.dirty())) return null;
      // Không cất dữ liệu AIPSO (khung nằm ngay thư mục dự án).
      await must([...(await who()), 'stash', 'push', '-u', '-m', msg, ...(await noAipso())]);
      return msg;
    },
    mergeInProgress: async () => (await run(['rev-parse', '-q', '--verify', 'MERGE_HEAD'])).code === 0,
    async abortMerge() {
      if (await g.mergeInProgress()) await must(['merge', '--abort']);
    },
    async merge(branch, msg) {
      const r = await run([...(await who()), 'merge', '--no-ff', '-m', msg, branch]);
      if (r.code === 0) return { ok: true, conflicts: [] };
      const conflicts = zsplit((await run(['diff', '--name-only', '--diff-filter=U', '-z'])).stdout).sort();
      if (await g.mergeInProgress()) await must(['merge', '--abort']);
      if (!conflicts.length) throw new GitError(`git merge ${branch} lỗi: ${r.stderr.trim()}`, r.stderr);
      return { ok: false, conflicts };
    },
    async mergeKeep(branch, msg) {
      const r = await run([...(await who()), 'merge', '--no-ff', '-m', msg, branch]);
      if (r.code === 0) return { ok: true, conflicts: [] };
      const conflicts = zsplit((await run(['diff', '--name-only', '--diff-filter=U', '-z'])).stdout).sort();
      if (!conflicts.length) throw new GitError(`git merge ${branch} lỗi: ${r.stderr.trim()}`, r.stderr);
      return { ok: false, conflicts };
    },
    branchName: async () => (await must(['rev-parse', '--abbrev-ref', 'HEAD'])).trim(),
    async resetHard(sha) {
      await must(['reset', '-q', '--hard', sha]);
    },
    async worktreeAdd(path, branch, base) {
      if (existsSync(join(path, '.git'))) return;
      const exists = (await run(['rev-parse', '-q', '--verify', `refs/heads/${branch}`])).code === 0;
      await must(['worktree', 'prune']);
      await must(exists ? ['worktree', 'add', '-q', path, branch] : ['worktree', 'add', '-q', '-b', branch, path, base]);
    },
    async worktreeRemove(path) {
      unlinkLinks(path);
      if (existsSync(path)) {
        const r = await run(['worktree', 'remove', '--force', path]);
        if (r.code !== 0 && existsSync(path)) rmSync(path, { recursive: true, force: true });
      }
      await run(['worktree', 'prune']);
    },
    async branchDelete(branch) {
      await run(['branch', '-q', '-D', branch]);
    },
    async mergedBranch(branch) {
      const tip = await run(['rev-parse', '-q', '--verify', `refs/heads/${branch}`]);
      if (tip.code !== 0) return false;
      const parents = (await must(['log', '--merges', '--format=%P', 'HEAD'])).split(/\s+/);
      return parents.includes(tip.stdout.trim());
    },
    raw: (args) => must(args),
  };
  return g;
}

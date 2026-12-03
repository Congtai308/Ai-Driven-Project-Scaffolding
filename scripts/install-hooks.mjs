// Bật hook git của nhóm (scripts/git-hooks) sau npm install. Bỏ qua trong CI hoặc khi không phải repo git.
import { execFileSync } from 'node:child_process';
if (process.env.CI) process.exit(0);
try {
  execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' });
  execFileSync('git', ['config', 'core.hooksPath', 'scripts/git-hooks']);
  console.log('Đã bật hook git của nhóm (commit-msg, pre-push).');
} catch {
  // không phải repo git: bỏ qua
}

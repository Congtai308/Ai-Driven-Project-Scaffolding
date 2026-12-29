// Gộp extension và tiến trình con đội Agent thành file CJS, webview thành một file IIFE; không thư viện native.
// --production: thu gọn, không sourcemap. --watch: tự build lại khi sửa mã nguồn.
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { context } from 'esbuild';

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');
// Bản đóng gói ghi commit để tự kiểm bản mới; chạy từ mã nguồn thì là 'dev'.
function buildSha() {
  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return process.env.GITHUB_SHA ? process.env.GITHUB_SHA.slice(0, 7) : 'dev';
  }
}
const sha = production ? buildSha() : 'dev';
const common = { bundle: true, minify: production, sourcemap: !production, logLevel: 'info', legalComments: 'none' };

// Bộ khung mẫu (stack-packs) đi kèm .vsix: đội Agent thật dựng khung từ đây (không tải mạng).
rmSync('dist/stack-packs', { recursive: true, force: true });
cpSync('../../stack-packs', 'dist/stack-packs', { recursive: true });
// Prompt viết SRS đi kèm để chép ngay ở màn Bộ tri thức.
cpSync('../../docs/PROMPT-VIET-SRS.md', 'dist/PROMPT-VIET-SRS.md');

const ctxs = await Promise.all([
  context({ ...common, entryPoints: ['src/extension.ts'], outfile: 'dist/extension.cjs', platform: 'node', format: 'cjs', target: 'node22', external: ['vscode'], define: { __AIPSO_BUILD__: JSON.stringify(sha) } }),
  // Tiến trình con chạy đội Agent (fork từ extension).
  context({ ...common, entryPoints: ['src/runner/child-main.ts'], outfile: 'dist/runner.cjs', platform: 'node', format: 'cjs', target: 'node22' }),
  context({ ...common, entryPoints: ['src/webview/main.ts'], outfile: 'dist/webview.js', platform: 'browser', format: 'iife', target: 'es2022' }),
]);

if (watch) {
  await Promise.all(ctxs.map((c) => c.watch()));
} else {
  await Promise.all(ctxs.map((c) => c.rebuild()));
  await Promise.all(ctxs.map((c) => c.dispose()));
}

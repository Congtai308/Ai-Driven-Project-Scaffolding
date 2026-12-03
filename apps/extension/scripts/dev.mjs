// Chạy AIPSO thẳng từ mã nguồn, không cần cài .vsix:
//   npm run dev:ext                 mở VS Code
//   npm run dev:ext -- --antigravity mở Antigravity
// Sửa mã thì esbuild tự build lại; trong cửa sổ editor bấm Ctrl+R (Reload Window) để thấy bản mới.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const extDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rootDir = resolve(extDir, '..', '..');
const local = process.env.LOCALAPPDATA ?? '';
const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files';

const EDITORS = {
  vscode: { name: 'VS Code', paths: [join(local, 'Programs', 'Microsoft VS Code', 'Code.exe'), join(programFiles, 'Microsoft VS Code', 'Code.exe')] },
  antigravity: { name: 'Antigravity', paths: [join(local, 'Programs', 'Antigravity IDE', '_', 'Antigravity IDE.exe'), join(local, 'Programs', 'Antigravity', 'Antigravity.exe'), join(programFiles, 'Antigravity', 'Antigravity.exe')] },
};
const editor = process.argv.includes('--antigravity') ? EDITORS.antigravity : EDITORS.vscode;
const exe = process.env.AIPSO_EDITOR_EXE || editor.paths.find((p) => existsSync(p));
if (!exe) {
  console.error(`Không tìm thấy ${editor.name}. Đặt biến AIPSO_EDITOR_EXE trỏ tới file .exe của editor rồi chạy lại.`);
  process.exit(1);
}

// 1. Build kiểu dữ liệu chung (extension gộp từ bản đã build).
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const pre = spawnSync(npm, ['run', 'build', '-w', '@aipco/contracts'], { cwd: rootDir, stdio: 'inherit', shell: process.platform === 'win32' });
if (pre.status !== 0) process.exit(pre.status ?? 1);

// 2. Build lần đầu rồi theo dõi thay đổi.
const once = spawnSync(process.execPath, ['esbuild.mjs'], { cwd: extDir, stdio: 'inherit' });
if (once.status !== 0) process.exit(once.status ?? 1);
const watcher = spawn(process.execPath, ['esbuild.mjs', '--watch'], { cwd: extDir, stdio: 'inherit' });

// 3. Mở cửa sổ editor chạy extension từ thư mục mã nguồn.
spawn(exe, [`--extensionDevelopmentPath=${extDir}`, '--new-window'], { detached: true, stdio: 'ignore' }).unref();
console.log(`\nĐã mở ${editor.name} chạy AIPSO từ mã nguồn.\nSửa mã xong, bấm Ctrl+R trong cửa sổ đó để nạp bản mới. Nhấn Ctrl+C ở đây để dừng theo dõi.\n`);

process.on('SIGINT', () => {
  watcher.kill();
  process.exit(0);
});

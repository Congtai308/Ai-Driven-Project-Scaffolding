#!/usr/bin/env node
// Kiểm môi trường trước khi Coding Agent bắt đầu (R-CFG-3, R-ENV-6). Do AIPSO sinh – không sửa.
//   npm run doctor            → chỉ kiểm tra
//   npm run doctor -- --fix   → tự sửa các lỗi an toàn (.env, npm install, trình duyệt Playwright, database)
import { execSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import { join } from 'node:path';

const cfg = JSON.parse(readFileSync(new URL('./doctor.config.json', import.meta.url), 'utf8'));
const FIX = process.argv.includes('--fix');
const WIN = process.platform === 'win32';
const MAC = process.platform === 'darwin';
const IN_CONTAINER = process.env.AIPSO_DEVCONTAINER === '1';
const problems = [];
const warnings = [];

const ok = (m) => console.log(`  ✓ ${m}`);
const bad = (m, fix) => { problems.push(m); console.log(`  ✗ ${m}\n    → ${fix}`); };
const warn = (m, fix) => { warnings.push(m); console.log(`  ! ${m}\n    → ${fix}`); };
const has = (cmd) => spawnSync(cmd, ['--version'], { shell: true, stdio: 'ignore' }).status === 0;
const run = (cmd) => { console.log(`    $ ${cmd}`); execSync(cmd, { stdio: 'inherit' }); };
const setupCmd = WIN ? 'powershell -ExecutionPolicy Bypass -File scripts/setup.ps1' : 'bash scripts/setup.sh';

console.log(`AIPSO doctor${FIX ? ' --fix' : ''}${IN_CONTAINER ? ' (Dev Container)' : ''}`);

/* 1. Node */
const major = Number(process.versions.node.split('.')[0]);
if (major === Number(cfg.node)) ok(`Node ${process.versions.node}`);
else {
  const how = WIN
    ? `Chạy ${setupCmd} (tự cài Node ${cfg.node}), hoặc dùng nvm-windows: nvm install ${cfg.node} rồi nvm use <bản 22 vừa cài>`
    : MAC
      ? `Chạy ${setupCmd}, hoặc: brew install node@${cfg.node} && brew link --overwrite --force node@${cfg.node}`
      : `Chạy ${setupCmd}, hoặc: nvm install ${cfg.node} && nvm use ${cfg.node}`;
  bad(`Node ${process.versions.node} (cần ${cfg.node}.x)`, how);
}

/* 2. Đường dẫn có dấu / dấu cách (một số công cụ Node lỗi) */
const nonAscii = (s) => /[^\x20-\x7E]/.test(s);
if (nonAscii(process.cwd()) || /\s/.test(process.cwd())) warn(`Thư mục dự án có dấu hoặc dấu cách: ${process.cwd()}`, 'Chuyển dự án sang đường dẫn không dấu, ví dụ D:\\projects\\ten-du-an');
else ok('Đường dẫn dự án không dấu');
if (WIN && nonAscii(os.homedir()) && !process.env.PLAYWRIGHT_BROWSERS_PATH) {
  warn(`Thư mục người dùng có dấu: ${os.homedir()}`, `Chạy ${setupCmd} để chuyển cache npm/Playwright sang thư mục không dấu`);
}

/* 3. Git */
if (has('git')) {
  if (existsSync('.git')) ok('Git đã khởi tạo');
  else if (FIX) { run('git init'); ok('Đã git init'); }
  else warn('Chưa có git repo', 'git init && git add . && git commit -m "baseline" (PROCESS.md commit sau mỗi task)');
} else bad('Chưa cài Git', WIN ? 'winget install Git.Git (hoặc tải ở git-scm.com) rồi mở lại terminal' : MAC ? 'xcode-select --install' : 'sudo apt install git');

/* 4. Claude Code */
if (has('claude')) ok('Claude Code đã cài');
else {
  const home = join(os.homedir(), '.local', 'bin', WIN ? 'claude.exe' : 'claude');
  if (existsSync(home)) bad('Đã cài Claude Code nhưng terminal chưa thấy (PATH)', `Chạy ${setupCmd} để thêm PATH, rồi mở terminal MỚI (VS Code: File → Exit rồi mở lại)`);
  else bad('Chưa cài Claude Code', WIN ? 'irm https://claude.ai/install.ps1 | iex   (hoặc chạy ' + setupCmd + ')' : 'curl -fsSL https://claude.ai/install.sh | bash');
}

/* 5. .env */
if (existsSync('.env')) ok('.env tồn tại');
else if (FIX) { copyFileSync('.env.example', '.env'); ok('Đã tạo .env từ .env.example'); }
else bad('Thiếu .env', 'npm run doctor -- --fix   (hoặc: copy .env.example .env)');

/* 6. Thư viện gốc + trình duyệt Playwright */
const pwInstalled = () => {
  try {
    const out = execSync('node -e "process.stdout.write(require(\'playwright-core\').chromium.executablePath())"', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    return out && existsSync(out);
  } catch { return false; }
};
if (!existsSync('node_modules/@playwright/test')) {
  if (FIX) { run('npm install'); ok('Đã npm install'); }
  else bad('Chưa cài thư viện gốc (node_modules)', 'npm install   (hoặc npm run doctor -- --fix)');
}
if (existsSync('node_modules/@playwright/test')) {
  if (pwInstalled()) ok('Trình duyệt Playwright (chromium) đã cài');
  else if (FIX) { run(`npx playwright install ${IN_CONTAINER || process.platform === 'linux' ? '--with-deps ' : ''}chromium`); ok('Đã cài chromium cho Playwright'); }
  else bad('Chưa cài trình duyệt cho test giao diện', 'npx playwright install chromium   (hoặc npm run doctor -- --fix)');
}

/* 7. Docker / database */
const portOpen = (port) => new Promise((resolve) => {
  const s = net.connect({ port, host: '127.0.0.1' }).once('connect', () => { s.end(); resolve(true); }).once('error', () => resolve(false));
  s.setTimeout(1500, () => { s.destroy(); resolve(false); });
});
if (IN_CONTAINER) {
  if (await portOpen(cfg.ports.database)) ok(`Database (port ${cfg.ports.database}) sẵn sàng`);
  else bad('Database của Dev Container chưa chạy', 'Rebuild Dev Container (VS Code: Dev Containers: Rebuild Container)');
} else {
  let dockerUp = false;
  try { execSync('docker info', { stdio: 'ignore' }); dockerUp = true; ok('Docker đang chạy'); }
  catch { bad('Docker chưa chạy hoặc chưa cài', WIN || MAC ? 'Mở Docker Desktop (chưa có thì tải ở docker.com/products/docker-desktop) rồi chờ biểu tượng cá voi đứng yên' : 'sudo systemctl start docker'); }
  if (dockerUp) {
    if (await portOpen(cfg.ports.database)) ok(`Database (port ${cfg.ports.database}) đang chạy`);
    else if (FIX) { run('docker compose up -d --wait'); ok('Đã bật database'); }
    else warn('Database chưa bật', 'npm run db:up   (hoặc npm run doctor -- --fix)');
  }
}

/* 8. Port FE/BE trống */
const portFree = (port) => new Promise((resolve) => {
  const s = net.createServer().once('error', () => resolve(false)).once('listening', () => s.close(() => resolve(true))).listen(port, '127.0.0.1');
});
for (const [name, port] of Object.entries(cfg.ports)) {
  if (name === 'database') continue;
  if (await portFree(port)) ok(`Port ${port} (${name}) trống`);
  else warn(`Port ${port} (${name}) đang bị chiếm`, `Tắt tiến trình đang dùng port ${port} (có thể là dev server đang chạy – không sao nếu đó là dự án này)`);
}

console.log('');
if (problems.length) {
  console.log(`${problems.length} vấn đề cần sửa trước khi chạy PROMPT.md${FIX ? '' : ' – thử: npm run doctor -- --fix'}`);
  process.exit(1);
}
console.log(`Môi trường sẵn sàng${warnings.length ? ` (${warnings.length} cảnh báo)` : ''} → mở Claude Code: claude  rồi gõ: Đọc PROMPT.md và thực hiện đúng theo đó.`);

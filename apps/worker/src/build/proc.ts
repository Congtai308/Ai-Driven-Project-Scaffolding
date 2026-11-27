import { spawn, spawnSync } from 'node:child_process';
import { connect, createServer } from 'node:net';

const WIN = process.platform === 'win32';

export interface SpawnOpts {
  cwd: string;
  env: Record<string, string>;
  onStdout?: (s: string) => void;
  onStderr?: (s: string) => void;
}

/** Trên Windows, npm/npx là file .cmd → phải chạy qua cmd.exe (Node 22 chặn spawn .cmd không có shell). */
function resolve(cmd: string, args: string[]): { file: string; argv: string[]; verbatim: boolean } {
  if (!WIN || !/^(npm|npx)(\.cmd)?$|\.(cmd|bat)$/i.test(cmd)) return { file: cmd, argv: args, verbatim: false };
  const q = (s: string) => (/[\s"&|<>^]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
  return { file: process.env.ComSpec ?? 'cmd.exe', argv: ['/d', '/s', '/c', `"${[cmd, ...args].map(q).join(' ')}"`], verbatim: true };
}

/** Chạy tiến trình con, theo dõi pid để kill cả cây khi cần. Không dùng shell (tránh chèn lệnh). */
export function spawnTracked(cmd: string, args: string[], o: SpawnOpts): { pid: number; done: Promise<number> } {
  const r = resolve(cmd, args);
  const child = spawn(r.file, r.argv, {
    cwd: o.cwd,
    env: o.env,
    shell: false,
    detached: !WIN, // POSIX: nhóm tiến trình riêng để kill(-pid)
    windowsHide: true,
    windowsVerbatimArguments: r.verbatim,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout?.setEncoding('utf8').on('data', (s: string) => o.onStdout?.(s));
  child.stderr?.setEncoding('utf8').on('data', (s: string) => o.onStderr?.(s));
  const done = new Promise<number>((res) => {
    child.on('error', (err) => { o.onStderr?.(`${err.message}\n`); res(127); });
    child.on('close', (code, signal) => res(code ?? (signal ? 137 : 1)));
  });
  return { pid: child.pid ?? -1, done };
}

/** Diệt tiến trình và TẤT CẢ tiến trình con/cháu của nó (chỉ cây này, không đụng tiến trình khác). */
export async function killTree(pid: number): Promise<void> {
  if (pid <= 0) return;
  if (WIN) {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    return;
  }
  try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch { /* đã chết */ } }
}

/** Chờ URL trả 200–399, thử mỗi giây. */
export async function waitForHttp(url: string, timeoutMs: number): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(Math.min(3000, Math.max(200, end - Date.now()))) });
      if (res.status >= 200 && res.status < 400) return true;
    } catch { /* chưa lên */ }
    await new Promise((r) => setTimeout(r, Math.min(1000, Math.max(0, end - Date.now()))));
  }
  return false;
}

function canListen(port: number, host: string): Promise<boolean> {
  return new Promise((res) => {
    const srv = createServer();
    srv.once('error', () => res(false));
    srv.listen(port, host, () => srv.close(() => res(true)));
  });
}

function accepts(port: number): Promise<boolean> {
  return new Promise((res) => {
    const sock = connect({ port, host: '127.0.0.1' });
    const finish = (v: boolean) => { sock.destroy(); res(v); };
    sock.setTimeout(500, () => finish(false));
    sock.once('connect', () => finish(true));
    sock.once('error', () => finish(false));
  });
}

/**
 * Cổng có đang trống không. Trên Windows, thử nghe 127.0.0.1 vẫn thành công khi tiến trình khác (vd Docker)
 * nghe 0.0.0.0 → phải thử kết nối trước, rồi thử nghe cả 0.0.0.0 lẫn 127.0.0.1.
 */
export async function isPortFree(port: number): Promise<boolean> {
  if (await accepts(port)) return false;
  return (await canListen(port, '0.0.0.0')) && (await canListen(port, '127.0.0.1'));
}


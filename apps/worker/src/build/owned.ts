import { spawn } from 'node:child_process';

export interface ProcInfo { pid: number; ppid: number; cmd: string }

const norm = (s: string) => s.replaceAll('\\', '/').toLowerCase();

/**
 * Tiến trình gốc cần dừng để giải phóng cổng: lần ngược từ tiến trình giữ cổng lên cha, lấy tổ tiên XA NHẤT
 * mà dòng lệnh còn nằm trong thư mục build của AIPSO. Tiến trình ngoài thư mục build → không đụng tới.
 * (Trên Windows, tiến trình gốc `cmd.exe` của npm có thể đã chết cùng worker, nhưng Vite/Nest vẫn giữ cổng.)
 */
export function ownedRoots(procs: ProcInfo[], portPids: number[], buildsDir: string): number[] {
  const dir = norm(buildsDir).replace(/\/+$/, '');
  const byPid = new Map(procs.map((p) => [p.pid, p]));
  const inBuilds = (p: ProcInfo | undefined) => Boolean(p && norm(p.cmd).includes(dir));
  const roots = new Set<number>();
  for (const pid of new Set(portPids)) {
    let cur = byPid.get(pid);
    let root: number | undefined;
    const seen = new Set<number>();
    while (cur && !seen.has(cur.pid)) {
      seen.add(cur.pid);
      if (inBuilds(cur)) root = cur.pid;
      cur = byPid.get(cur.ppid);
    }
    if (root !== undefined) roots.add(root);
  }
  return [...roots];
}

function capture(cmd: string, args: string[]): Promise<string> {
  return new Promise((res) => {
    let out = '';
    const c = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    c.stdout.setEncoding('utf8').on('data', (s: string) => { out += s; });
    c.on('error', () => res(''));
    c.on('close', () => res(out));
  });
}

/** Danh sách tiến trình + pid đang nghe các cổng (Windows: PowerShell/CIM; nơi khác: ps + lsof). */
export async function snapshot(ports: number[]): Promise<{ procs: ProcInfo[]; portPids: number[] }> {
  if (process.platform === 'win32') {
    const script = [
      `$ports = @(${ports.join(',')})`,
      '$l = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $ports -contains $_.LocalPort } | ForEach-Object { [int]$_.OwningProcess })',
      '$p = @(Get-CimInstance Win32_Process | ForEach-Object { @{ pid = [int]$_.ProcessId; ppid = [int]$_.ParentProcessId; cmd = [string]$_.CommandLine } })',
      '@{ portPids = $l; procs = $p } | ConvertTo-Json -Depth 3 -Compress',
    ].join('; ');
    const out = await capture('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script]);
    try {
      const j = JSON.parse(out) as { portPids?: number[] | number; procs?: ProcInfo[] };
      const portPids = Array.isArray(j.portPids) ? j.portPids : j.portPids ? [j.portPids] : [];
      return { procs: (j.procs ?? []).map((p) => ({ pid: p.pid, ppid: p.ppid, cmd: p.cmd ?? '' })), portPids };
    } catch {
      return { procs: [], portPids: [] };
    }
  }
  const ps = await capture('ps', ['-axo', 'pid=,ppid=,args=']);
  const procs = ps.split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter((m): m is RegExpExecArray => Boolean(m))
    .map((m) => ({ pid: Number(m[1]), ppid: Number(m[2]), cmd: m[3]! }));
  const portPids: number[] = [];
  for (const port of ports) {
    const out = await capture('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']);
    portPids.push(...out.split('\n').map(Number).filter((n) => n > 0));
  }
  return { procs, portPids };
}

/** Pid gốc của web do AIPSO bật (nằm trong buildsDir) đang giữ các cổng. */
export async function ownedPortRoots(ports: number[], buildsDir: string): Promise<number[]> {
  const s = await snapshot(ports);
  return ownedRoots(s.procs, s.portPids, buildsDir);
}

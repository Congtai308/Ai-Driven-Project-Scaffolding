import type { RunResult, Shell } from './shell';

/**
 * Shell giả cho test G3 / Build Agent: kết quả theo dòng lệnh ("npm run lint"), ghi lại các lệnh đã gọi.
 * Không khai báo thì lệnh đạt (mã 0). Không dùng trong mã chạy thật.
 */
export interface FakeShellScript {
  /** Theo "cmd args…"; mảng = kết quả lần lượt mỗi lần gọi (hết thì dùng phần tử cuối). */
  results?: Record<string, Partial<RunResult> | Partial<RunResult>[]>;
  /** Cổng đang bận. */
  busyPorts?: number[];
  /** Kết quả httpGet lần lượt (hết thì dùng phần tử cuối); mặc định 200 {"status":"ok","db":"ok"}. */
  http?: ({ status: number; body: string } | null)[];
  /** Tiến trình nền thoát ngay với mã này (backend lỗi khi khởi động). */
  startExitCode?: number;
  /** Gọi trước mỗi lệnh run (vd. giả Agent đã sửa file). */
  onRun?: (line: string) => void;
}

export interface FakeShell extends Shell {
  calls: string[];
  stops: number;
}

export function fakeShell(script: FakeShellScript = {}): FakeShell {
  const seen = new Map<string, number>();
  let httpIdx = 0;
  const shell: FakeShell = {
    calls: [],
    stops: 0,
    async run(cmd, args, o) {
      const line = [cmd, ...args].join(' ');
      shell.calls.push(line);
      script.onRun?.(line);
      if (o.signal?.aborted) return { code: 1, tail: 'đã hủy', ms: 0, timedOut: false };
      const r = script.results?.[line];
      const n = seen.get(line) ?? 0;
      seen.set(line, n + 1);
      const pick = Array.isArray(r) ? r[Math.min(n, r.length - 1)] : r;
      return { code: 0, tail: '', ms: 1, timedOut: false, ...pick };
    },
    start(cmd, args) {
      shell.calls.push(`start ${[cmd, ...args].join(' ')}`);
      let resolveExit: (c: number) => void = () => {};
      const exited = new Promise<number>((r) => (resolveExit = r));
      if (script.startExitCode !== undefined) resolveExit(script.startExitCode);
      return {
        exited,
        tail: () => (script.startExitCode !== undefined ? 'Error: Cannot find module dist/main.js' : 'Nest application successfully started'),
        stop: async () => {
          shell.stops++;
          resolveExit(1);
        },
      };
    },
    async portFree(port) {
      return !(script.busyPorts ?? []).includes(port);
    },
    async httpGet() {
      const list = script.http ?? [{ status: 200, body: '{"status":"ok","db":"ok"}' }];
      return list[Math.min(httpIdx++, list.length - 1)] ?? null;
    },
  };
  return shell;
}

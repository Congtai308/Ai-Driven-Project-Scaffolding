import { emptySnapshot, reduceTeam, RunnerMessage, type RunnerCommand, type TeamSnapshot } from '@aipco/contracts';

export type ChildLike = {
  send(m: unknown): void;
  on(ev: 'message', f: (m: unknown) => void): void;
  on(ev: 'exit', f: (code: number | null) => void): void;
  kill(): void;
};

export type HostDeps = {
  fork: (script: string) => ChildLike;
  script: string;
  post: (s: TeamSnapshot) => void;
  log: (m: string) => void;
  notify: (m: string) => void;
};

/** Phía extension của bộ chạy: fork tiến trình con, gộp sự kiện thành snapshot cho M3. */
export class RunnerHost {
  #child: ChildLike | null = null;
  #snapshot: TeamSnapshot = emptySnapshot();
  #finished = false;

  constructor(private readonly d: HostDeps) {}

  get running(): boolean {
    return this.#child !== null;
  }

  get snapshot(): TeamSnapshot {
    return this.#snapshot;
  }

  start(cmd: Extract<RunnerCommand, { type: 'start' }>): boolean {
    if (this.#child) {
      this.d.notify('Đội Agent đang chạy, chờ xong hoặc tạm dừng trước');
      return false;
    }
    const child = this.d.fork(this.d.script);
    this.#child = child;
    this.#finished = false;
    this.#snapshot = emptySnapshot();
    this.d.post(this.#snapshot);
    child.on('message', (raw) => this.#onMessage(raw));
    child.on('exit', (code) => {
      if (this.#child !== child) return;
      this.#child = null;
      if (!this.#finished) {
        this.#snapshot = { ...this.#snapshot, status: 'failed' };
        this.d.post(this.#snapshot);
        this.d.notify(`Bộ chạy dừng bất thường (mã ${code ?? 'không rõ'})`);
      }
    });
    child.send(cmd);
    return true;
  }

  pause(): void {
    this.#child?.send({ type: 'pause' } satisfies RunnerCommand);
  }

  #onMessage(raw: unknown): void {
    const r = RunnerMessage.safeParse(raw);
    if (!r.success) {
      this.d.log(`Bỏ qua thông điệp không hợp lệ từ bộ chạy: ${JSON.stringify(raw)?.slice(0, 200)}`);
      return;
    }
    const m = r.data;
    if (m.type === 'event') {
      this.#snapshot = reduceTeam(this.#snapshot, m.event);
      this.d.post(this.#snapshot);
    } else if (m.type === 'done') {
      this.#finished = true;
    } else {
      this.#finished = true;
      this.d.notify(`AIPSO: ${m.message}`);
    }
  }
}

import { emptySnapshot, reduceTeam, RunnerMessage, type RunnerCommand, type TeamRunStatus, type TeamSnapshot } from '@aipco/contracts';

export type ChildLike = {
  send(m: unknown): void;
  on(ev: 'message', f: (m: unknown) => void): void;
  on(ev: 'exit', f: (code: number | null) => void): void;
  kill(): void;
};

export type ProbeReply = Extract<RunnerMessage, { type: 'probe' | 'error' }>;

export type HostDeps = {
  fork: (script: string) => ChildLike;
  script: string;
  post: (s: TeamSnapshot) => void;
  log: (m: string) => void;
  notify: (m: string) => void;
  /** Lần chạy kết thúc (done, paused, failed) và tiến trình con đã thoát, chạy lại được ngay: sao lưu .aipso/, cập nhật hạn mức. */
  onDone?: (status: TeamRunStatus, cmd: Extract<RunnerCommand, { type: 'start' }>) => void;
  /** Tiến trình con thoát mà không có kết quả (lỗi, chết giữa chừng): vẽ lại để nút không kẹt "Đang chạy". */
  onStop?: () => void;
  /** Một màn chờ duyệt (M2, M11, M3) đã sẵn sàng trong lúc đội Agent vẫn làm việc khác; báo một lần mỗi màn mỗi lần chạy. */
  onAwait?: (screen: string, detail: string) => void;
};

/**
 * Người dùng duyệt (M2, M3, M11) khi đội Agent còn chạy việc không phụ thuộc (việc chờ duyệt đứng chờ, xem engine):
 * - 'run': không có lần chạy nào, chạy ngay;
 * - 'restart': giữ lựa chọn, tự chạy tiếp khi lần chạy này dừng (không hủy G3 hay việc AI đang làm dở);
 * - 'pause-restart': đổi hướng ở M11 khi Agent UX/UI đang vẽ theo hướng cũ: tạm dừng ngay rồi chạy lại (L-02).
 */
export type ChoiceAction = 'run' | 'restart' | 'pause-restart';
export function choiceAction(running: boolean, snap: TeamSnapshot, stopUx: boolean): ChoiceAction {
  if (!running) return 'run';
  const uxBusy = Object.entries(snap.tasks).some(([id, t]) => id.startsWith('ux-') && (t.state === 'running' || t.state === 'retrying'));
  return stopUx && uxBusy ? 'pause-restart' : 'restart';
}

/** Hẹn chạy lại khi lần chạy hiện tại dừng. always = false: chỉ khi dừng đúng vì người dùng bấm Tạm dừng rồi Chạy tiếp. */
export type Restart = { dir: string; always: boolean };
/** Lần chạy vừa dừng thì có chạy lại theo hẹn không: đã xong, chờ duyệt, còn lỗi hay hết hạn mức thì không tự chạy lại. */
export function restartNow(r: Restart | null, status: TeamRunStatus, pauseReason: TeamSnapshot['pauseReason']): boolean {
  return !!r && (r.always || (status === 'paused' && pauseReason === 'user'));
}

/** Dừng ngay mà bộ chạy chưa tự thoát (đang kẹt ở một việc không hủy được) thì tắt tiến trình sau chừng này. */
export const HALT_KILL_MS = 20_000;

/** Phía extension của bộ chạy: fork tiến trình con, gộp sự kiện thành snapshot cho M3. */
export class RunnerHost {
  #child: ChildLike | null = null;
  #snapshot: TeamSnapshot = emptySnapshot();
  #finished = false;
  #ended: TeamRunStatus | null = null;
  #cmd: Extract<RunnerCommand, { type: 'start' }> | null = null;
  #awaited = new Set<string>();
  /** Đã bấm Dừng ngay: quá HALT_KILL_MS mà bộ chạy chưa thoát thì tắt hẳn tiến trình. */
  #haltTimer: ReturnType<typeof setTimeout> | null = null;
  /** Thư mục dự án của trạng thái đang hiện (lần chạy hoặc bản dựng lại từ đĩa); null khi chưa hiện dự án nào. */
  #dir: string | null = null;

  constructor(private readonly d: HostDeps) {}

  get running(): boolean {
    return this.#child !== null;
  }

  /** Thư mục dự án của lần chạy đang có (null: không chạy). */
  get runningDir(): string | null {
    return this.#child ? (this.#cmd?.projectDir ?? null) : null;
  }

  get snapshot(): TeamSnapshot {
    return this.#snapshot;
  }

  /** Trạng thái đang hiện có phải của dự án ở thư mục này không (so không phân biệt hoa thường, kiểu gạch chéo). */
  isFor(dir: string): boolean {
    const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    return this.#dir !== null && norm(this.#dir) === norm(dir);
  }

  /** Hiện lần chạy dựng lại từ đĩa (mở dự án đang dở) của dự án ở `dir`. Đang có lần chạy thật thì giữ nguyên. */
  show(s: TeamSnapshot, dir: string | null = null): boolean {
    if (this.#child) return false;
    this.#dir = dir;
    this.#snapshot = s;
    this.d.post(s);
    return true;
  }

  start(cmd: Extract<RunnerCommand, { type: 'start' }>): boolean {
    if (this.#child) {
      this.d.notify('Đội Agent đang chạy, chờ xong hoặc tạm dừng trước');
      return false;
    }
    const child = this.d.fork(this.d.script);
    this.#child = child;
    this.#finished = false;
    this.#ended = null;
    this.#cmd = cmd;
    this.#dir = cmd.projectDir;
    this.#awaited.clear();
    this.#snapshot = emptySnapshot();
    this.d.post(this.#snapshot);
    child.on('message', (raw) => this.#onMessage(raw));
    child.on('exit', (code) => {
      if (this.#child !== child) return;
      this.#child = null;
      const halted = this.#haltTimer !== null;
      if (this.#haltTimer) clearTimeout(this.#haltTimer);
      this.#haltTimer = null;
      if (!this.#finished && halted) {
        // Tắt hẳn vì người dùng bấm Dừng ngay: là tạm dừng, không phải lỗi (run.json được healStaleRun sửa khi đọc lại).
        const { stopping: _s, halting: _h, resumeQueued: _q, ...rest } = this.#snapshot;
        const tasks: TeamSnapshot['tasks'] = Object.fromEntries(Object.entries(rest.tasks).map(([k, t]) => [k, t.state === 'running' || t.state === 'retrying' ? { ...t, state: 'waiting' as const } : t]));
        this.#snapshot = { ...rest, tasks, status: 'paused', pauseReason: 'user' };
        this.#ended = 'paused';
        this.d.post(this.#snapshot);
      } else if (!this.#finished) {
        this.#snapshot = { ...this.#snapshot, status: 'failed' };
        this.d.post(this.#snapshot);
        this.d.notify(`Bộ chạy dừng bất thường (mã ${code ?? 'không rõ'})`);
      }
      if (this.#ended) this.d.onDone?.(this.#ended, cmd);
      else this.d.onStop?.();
    });
    child.send(cmd);
    return true;
  }

  /** Thử kết nối AI ở tiến trình con riêng, không ảnh hưởng lần chạy đang có. */
  probe(cmd: Extract<RunnerCommand, { type: 'probe' }>): Promise<ProbeReply> {
    return new Promise((resolve) => {
      const child = this.d.fork(this.d.script);
      let done = false;
      const finish = (r: ProbeReply) => {
        if (done) return;
        done = true;
        resolve(r);
      };
      child.on('message', (raw) => {
        const r = RunnerMessage.safeParse(raw);
        if (r.success && (r.data.type === 'probe' || r.data.type === 'error')) finish(r.data);
      });
      child.on('exit', (code) => finish({ type: 'error', message: `Bộ chạy dừng bất thường (mã ${code ?? 'không rõ'})` }));
      child.send(cmd);
    });
  }

  pause(): void {
    if (!this.#child) return;
    this.#child.send({ type: 'pause' } satisfies RunnerCommand);
    // Việc đang dở làm xong mới dừng (có khi vài phút): M3 hiện "Đang dừng…" thay vì nút Tạm dừng bấm lại được.
    // Đang hẹn chạy tiếp mà bấm Tạm dừng lần nữa thì bỏ hẹn.
    this.#snapshot = { ...this.#snapshot, stopping: true, resumeQueued: false };
    this.d.post(this.#snapshot);
  }

  /** Dừng ngay: hủy cả lời gọi AI và lệnh đang chạy. Phần đã xong giữ nguyên, việc đang dở làm lại khi Chạy tiếp. */
  stop(): void {
    const child = this.#child;
    if (!child || this.#haltTimer) return;
    child.send({ type: 'stop' } satisfies RunnerCommand);
    this.#haltTimer = setTimeout(() => {
      if (this.#child === child) child.kill();
    }, HALT_KILL_MS);
    this.#snapshot = { ...this.#snapshot, stopping: true, halting: true, resumeQueued: false };
    this.d.post(this.#snapshot);
  }

  /** Đang dừng (hoặc đã dừng mà tiến trình con chưa thoát): Chạy tiếp phải chờ thoát hẳn rồi mới chạy. */
  // Không tính 'done': giữa hai pha của một lần chạy trạng thái thoáng là 'done' rồi chạy tiếp.
  get ending(): boolean {
    return this.#child !== null && (this.#snapshot.stopping === true || this.#finished || this.#snapshot.status === 'paused' || this.#snapshot.status === 'failed');
  }

  /** Người dùng bấm Chạy tiếp trong lúc đang dừng: M3 hiện đã hẹn; extension chạy lại khi onDone. */
  queueResume(): void {
    if (!this.#child) return;
    this.#snapshot = { ...this.#snapshot, resumeQueued: true };
    this.d.post(this.#snapshot);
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
      if (m.event.kind === 'await' && !this.#awaited.has(m.event.screen)) {
        this.#awaited.add(m.event.screen);
        this.d.onAwait?.(m.event.screen, m.event.detail);
      }
    } else if (m.type === 'done') {
      this.#finished = true;
      // Báo onDone khi tiến trình con thoát hẳn: báo sớm thì chạy lại ngay bị từ chối "đang chạy", M4 kẹt "Đang chạy…".
      this.#ended = m.status;
    } else if (m.type === 'error') {
      this.#finished = true;
      // Đang hiện "đang chạy" thì đổi sang lỗi, không để M3 quay mãi (L-41).
      if (this.#snapshot.status === 'running') {
        this.#snapshot = { ...this.#snapshot, status: 'failed' };
        this.d.post(this.#snapshot);
      }
      this.d.log(`Bộ chạy báo lỗi: ${m.message}`);
      this.d.notify(`AIPSO: ${m.message}`);
    }
  }
}

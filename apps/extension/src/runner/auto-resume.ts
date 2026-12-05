/** Chờ thêm sau giờ mở lại của gói Claude để chắc hạn mức đã mở. */
export const AUTO_RESUME_GRACE_MS = 60_000;

export interface AutoResumeDeps {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  now: () => number;
  /** Chạy tiếp dự án (như bấm Chạy tiếp). */
  resume: (dir: string) => void;
  /** Dự án đang mở; khác dự án đã hẹn thì không chạy. */
  activeDir: () => string | null;
  /** Đang có lần chạy khác thì không chạy chồng. */
  busy: () => boolean;
}

/**
 * Hẹn tự chạy tiếp khi gói Claude hết hạn mức và CLI báo giờ mở lại. Chỉ sống trong cửa sổ editor đang mở:
 * tắt cửa sổ thì mất hẹn, mở lại vẫn bấm Chạy tiếp được. Một hẹn mỗi lúc; hẹn mới thay hẹn cũ.
 */
export class AutoResume {
  #handle: unknown = null;
  #pending: { dir: string; at: Date } | null = null;

  constructor(private readonly d: AutoResumeDeps) {}

  get pending(): { dir: string; at: Date } | null {
    return this.#pending;
  }

  schedule(dir: string, at: Date): void {
    this.cancel();
    this.#pending = { dir, at };
    const ms = Math.max(0, at.getTime() - this.d.now()) + AUTO_RESUME_GRACE_MS;
    this.#handle = this.d.setTimeout(() => {
      const p = this.#pending;
      this.#handle = null;
      this.#pending = null;
      if (!p || this.d.busy() || this.d.activeDir() !== p.dir) return;
      this.d.resume(p.dir);
    }, ms);
  }

  cancel(): void {
    if (this.#handle !== null) this.d.clearTimeout(this.#handle);
    this.#handle = null;
    this.#pending = null;
  }
}

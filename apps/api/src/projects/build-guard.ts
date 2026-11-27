interface RunLike { kind: string; status: string; report: unknown; outDir: string | null }

const ACTIVE = new Set(['QUEUED', 'RUNNING', 'CANCELLING']);
const RESUMABLE = new Set(['CANCELLED', 'FAILED']);

/** Điều kiện bấm Build lại / Tiếp tục build. `runs` theo thứ tự tạo tăng dần. */
export function canStartBuild(runs: RunLike[], resume: boolean): { ok: true; resumeDir?: string } | { ok: false; message: string } {
  const hasPackage = runs.some((r) => r.kind === 'generate' && r.status === 'DONE' && Boolean(r.outDir) && (r.report as { ok?: boolean } | null)?.ok === true);
  if (!hasPackage) return { ok: false, message: 'Dự án chưa có gói hợp lệ' };
  const builds = runs.filter((r) => r.kind === 'build');
  if (builds.some((r) => ACTIVE.has(r.status))) return { ok: false, message: 'Đang build' };
  if (!resume) return { ok: true };
  const last = builds.at(-1);
  if (!last || !RESUMABLE.has(last.status) || !last.outDir) return { ok: false, message: 'Không có build dang dở để tiếp tục' };
  return { ok: true, resumeDir: last.outDir };
}

export function canCancel(run: { kind: string; status: string }): boolean {
  return run.kind === 'build' && (run.status === 'QUEUED' || run.status === 'RUNNING');
}

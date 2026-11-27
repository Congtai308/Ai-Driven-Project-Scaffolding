export const STALE_BUILD_ERROR = 'Worker khởi động lại giữa chừng';

export interface StaleBuildStore {
  /** id các run build đang RUNNING/CANCELLING (tiến trình build đã mất cùng worker cũ). */
  staleBuildIds(): Promise<string[]>;
  markFailed(ids: string[], error: string): Promise<void>;
}

/** Lúc worker khởi động: build dang dở của worker cũ → FAILED, không chạy lại ngầm (Review Focus #3). */
export async function recoverStaleBuilds(store: StaleBuildStore): Promise<number> {
  const ids = await store.staleBuildIds();
  if (!ids.length) return 0;
  await store.markFailed(ids, STALE_BUILD_ERROR);
  return ids.length;
}

import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { ProjectFile, RunFile, STORE_PATHS } from '@aipco/contracts';
import type { AipsoStore } from './aipso-store.js';
import { holderPid, lockExists, processAlive } from './lock.js';

/**
 * Lần chạy bị bỏ dở (tải lại cửa sổ, đóng editor, bộ chạy chết): run.json còn "running", project.json còn bước "running",
 * run.lock của tiến trình đã chết. Đổi thành "Tạm dừng" để màn Dự án, Dashboard và nút Chạy tiếp đúng thực tế.
 * Lock của tiến trình còn sống (đang chạy thật, kể cả ở cửa sổ khác) thì không đụng tới. Trả true nếu đã sửa.
 */
export async function healStaleRun(store: AipsoStore, now: () => Date = () => new Date(), isAlive: (pid: number) => boolean = processAlive): Promise<boolean> {
  const lockFile = join(store.root, STORE_PATHS.lock);
  if (await lockExists(lockFile)) {
    const pid = await holderPid(lockFile);
    if (pid !== null && isAlive(pid)) return false;
  }
  let healed = false;
  const ids = await readdir(join(store.root, 'runs')).then((x) => x.sort(), () => [] as string[]);
  for (const id of ids) {
    const run = await store.readJson(STORE_PATHS.run(id), RunFile).catch(() => null);
    if (run?.status !== 'running') continue;
    await store.writeJson(STORE_PATHS.run(id), { ...run, status: 'paused', finishedAt: run.finishedAt ?? now().toISOString(), pauseReason: 'user', pauseScreen: null });
    healed = true;
  }
  const project = await store.readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
  if (project && Object.values(project.steps).includes('running')) {
    const steps = Object.fromEntries(Object.entries(project.steps).map(([k, v]) => [k, v === 'running' ? 'paused' : v]));
    await store.writeJson(STORE_PATHS.project, { ...project, steps });
    healed = true;
  }
  if (healed) await rm(lockFile, { force: true });
  return healed;
}

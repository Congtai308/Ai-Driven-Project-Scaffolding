import { access, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { artifactOf, BuildPartResult, buildPartPath, ProjectFile, RunFile, STORE_PATHS } from '@aipco/contracts';
import type { AipsoStore } from '../store/aipso-store.js';

/**
 * Sửa dữ liệu ghi sai trước bản sửa L-13: bấm Tạm dừng khi phần Tích hợp đang chạy, phần đó vẫn xong và qua G4, nhưng
 * lần chạy bị ghi "bạn tạm dừng" và bước build "paused". Bằng chứng: modules/_integration/module.json do chính lần chạy
 * đó ghi, G4 đạt. Chỉ sửa đúng trường hợp này; đội Agent đang chạy (có run.lock) thì không đụng tới.
 */
export async function repairFinishedRuns(store: AipsoStore): Promise<void> {
  if (await access(join(store.root, STORE_PATHS.lock)).then(() => true, () => false)) return;
  const integ = await store.readJson(buildPartPath('_integration'), artifactOf(BuildPartResult)).catch(() => null);
  if (!integ?.data.g4.passed) return;
  const runId = integ.meta.runId;
  const run = await store.readJson(STORE_PATHS.run(runId), RunFile).catch(() => null);
  if (!run || run.status !== 'paused' || run.pauseReason !== 'user') return;
  await store.writeJson(STORE_PATHS.run(runId), { ...run, status: 'done', pauseReason: null, pauseScreen: null });
  // Bước build chỉ sửa khi đây là lần chạy cuối (lần sau có thể đã đổi trạng thái).
  const ids = await readdir(join(store.root, 'runs')).then((x) => x.sort(), () => [] as string[]);
  if (ids.at(-1) !== runId) return;
  const project = await store.readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
  if (project && project.steps.build !== 'done') await store.writeJson(STORE_PATHS.project, { ...project, steps: { ...project.steps, build: 'done' } });
}

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ARTIFACT_PATHS, artifactOf, ScaffoldReport, type RunnerCommand } from '@aipco/contracts';
import { gitAt, writeProjectReport } from '@aipco/core/team';
import type { AipsoStore } from '../store/aipso-store.js';

type ReportOpts = Extract<RunnerCommand, { type: 'start' }>['report'];

/**
 * Cập nhật báo cáo dự án trong khung sau mỗi lần chạy (S2-91): docs/BAO-CAO-DU-AN.md và docs/input/. Chỉ commit đúng các file
 * báo cáo (không cuốn theo thay đổi dở của Build), commit riêng "docs(report)". Chưa dựng khung thì không làm gì.
 * Trả về đường dẫn (trong khung) đã đổi.
 */
export async function updateProjectReport(store: AipsoStore, projectDir: string, o?: ReportOpts): Promise<string[]> {
  const sc = await store.readJson(ARTIFACT_PATHS.scaffold, artifactOf(ScaffoldReport)).catch(() => null);
  if (!sc) return [];
  const khung = join(projectDir, sc.data.outDir);
  const changed = writeProjectReport(store.root, khung, { copyInputs: o?.copyInputs !== false, ...(o?.cost ? { cost: o.cost } : {}) });
  if (changed.length && existsSync(join(khung, '.git'))) {
    const git = gitAt(khung);
    await git.raw(['add', '--', ...changed]);
    await git.raw(['commit', '-q', '-m', 'docs(report): cập nhật báo cáo dự án', '--', ...changed]);
  }
  return changed;
}

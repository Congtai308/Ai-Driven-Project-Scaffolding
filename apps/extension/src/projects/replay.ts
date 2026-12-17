import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { emptySnapshot, ProjectFile, reduceTeam, RunFile, STORE_PATHS, TeamEvent, type TeamSnapshot } from '@aipco/contracts';
import { AipsoStore } from '../store/aipso-store.js';

const lines = async (file: string) => (await readFile(file, 'utf8').catch(() => '')).split(/\r?\n/).filter(Boolean);

/**
 * Dựng lại màn Đội Agent (M3) của lần chạy gần nhất từ đĩa, để mở dự án đang dở sau khi tải lại cửa sổ vẫn thấy đủ việc,
 * cổng, token. Có `events.jsonl` (bản mới) thì phát lại từng sự kiện; lần chạy cũ chỉ có run.json, steps.jsonl thì dựng
 * bản tóm tắt (bước, cổng, token). Trạng thái cuối lấy theo run.json. Chưa chạy lần nào thì trả null.
 */
export async function replaySnapshot(dir: string): Promise<TeamSnapshot | null> {
  const store = new AipsoStore(dir);
  const ids = await readdir(join(store.root, 'runs')).then((x) => x.sort(), () => [] as string[]);
  const id = ids.at(-1);
  if (!id) return null;
  const run = await store.readJson(STORE_PATHS.run(id), RunFile).catch(() => null);
  if (!run) return null;
  let s = emptySnapshot();
  for (const l of await lines(join(store.root, STORE_PATHS.events(id)))) {
    let raw: unknown;
    try { raw = JSON.parse(l); } catch { continue; }
    const e = TeamEvent.safeParse(raw);
    if (e.success) s = reduceTeam(s, e.data);
  }
  const project = await store.readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
  if (project) {
    // Bước đã xong theo project.json vẫn hiện xong dù lần chạy cuối chỉ có một phần (vd. chỉ pha build).
    const steps = { ...s.steps };
    for (const k of Object.keys(steps) as (keyof typeof steps)[]) if (steps[k] === 'pending') steps[k] = project.steps[k];
    s = { ...s, steps };
  }
  if (!Object.keys(s.tasks).length) {
    // Lần chạy cũ chưa ghi sự kiện: bước theo project.json, cổng theo steps.jsonl, token theo run.json.
    if (project) s = { ...s, steps: { ...project.steps } };
    for (const l of await lines(join(store.root, STORE_PATHS.steps(id)))) {
      try {
        const r = JSON.parse(l) as { gate?: string; passed?: boolean };
        if (r.gate && typeof r.passed === 'boolean') s.gates = { ...s.gates, [r.gate]: r.passed };
      } catch { /* dòng hỏng: bỏ qua */ }
    }
    s = { ...s, tokensIn: run.tokensIn, tokensOut: run.tokensOut, tokens: run.tokensIn + run.tokensOut };
  }
  return {
    ...s,
    runId: run.id,
    status: run.status,
    startedAt: s.startedAt ?? run.startedAt,
    pauseReason: run.status === 'paused' ? (run.pauseReason ?? s.pauseReason ?? null) : null,
    pauseScreen: run.status === 'paused' ? (run.pauseScreen ?? s.pauseScreen ?? null) : null,
  };
}

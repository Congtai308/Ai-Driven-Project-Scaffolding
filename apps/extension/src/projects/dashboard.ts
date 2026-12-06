import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ARTIFACT_PATHS, artifactOf, BuildPartResult, buildPartPath, RunFile, ScaffoldReport, STORE_PATHS, type DashboardRun, type DashboardView } from '@aipco/contracts';
import { AipsoStore } from '../store/aipso-store.js';
import { costOf, readCalls } from '../usage/usage.js';

export type DashboardProject = { id: string; name: string; dir: string };

/** Số lần chạy gần nhất hiện trên Dashboard. */
export const DASHBOARD_RUNS = 12;
/** Lần dừng cần người dùng: duyệt, phiếu còn lại sau 2 vòng, bấm Tạm dừng. */
const NEEDS_YOU = new Set(['review', 'tickets', 'user']);

const subdirs = (dir: string) => readdir(dir, { withFileTypes: true }).then((es) => es.filter((e) => e.isDirectory()).map((e) => e.name).sort(), () => [] as string[]);

/**
 * Dashboard (M8): đọc .aipso/ của các dự án (run.json, calls.jsonl, kết quả build từng phần) và docs/TASKS.md của khung.
 * Chỉ số thật, không có số minh họa; chưa đo được thì để null.
 */
export async function readDashboard(projects: DashboardProject[], selected: string | null): Promise<DashboardView> {
  const pick = selected ? projects.filter((p) => p.id === selected) : projects;
  const kpi = { tasksDone: 0, tasksTotal: 0, g4Passed: 0, g4Total: 0, minutes: null as number | null, tokens: 0, usd: null as number | null, retries: 0, interventions: 0 };
  const byAgent = new Map<string, number>();
  const add = (agent: string, n: number) => byAgent.set(agent, (byAgent.get(agent) ?? 0) + n);
  const runs: DashboardRun[] = [];

  for (const p of pick) {
    const store = new AipsoStore(p.dir);
    for (const id of await subdirs(join(store.root, 'runs'))) {
      const r = await store.readJson(STORE_PATHS.run(id), RunFile).catch(() => null);
      if (!r) continue;
      const minutes = r.finishedAt ? Math.max(0, (Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 60_000) : null;
      if (minutes !== null) kpi.minutes = (kpi.minutes ?? 0) + minutes;
      kpi.tokens += r.tokensIn + r.tokensOut;
      if (r.pauseReason && NEEDS_YOU.has(r.pauseReason)) kpi.interventions++;
      runs.push({ project: p.name, runId: r.id, startedAt: r.startedAt, status: r.status, minutes: minutes === null ? null : Math.round(minutes * 10) / 10, tokens: r.tokensIn + r.tokensOut, pauseReason: r.pauseReason ?? null });
    }
    for (const part of await subdirs(join(store.root, 'modules'))) {
      const a = await store.readJson(buildPartPath(part), artifactOf(BuildPartResult)).catch(() => null);
      if (!a) continue;
      kpi.g4Total++;
      if (a.data.g4.passed) kpi.g4Passed++;
      kpi.retries += a.data.rounds;
      add('build', a.data.tokensIn + a.data.tokensOut);
    }
    const sc = await store.readJson(ARTIFACT_PATHS.scaffold, artifactOf(ScaffoldReport)).catch(() => null);
    if (sc) {
      const md = await readFile(join(p.dir, sc.data.outDir, 'docs', 'TASKS.md'), 'utf8').catch(() => '');
      kpi.tasksTotal += (md.match(/^- \[[ xX]\] \*\*T\d+/gm) ?? []).length;
      kpi.tasksDone += (md.match(/^- \[[xX]\] \*\*T\d+/gm) ?? []).length;
    }
  }
  for (const { rec } of await readCalls(pick.map((p) => ({ name: p.name, dir: p.dir })))) {
    add(rec.agent, rec.tokensIn + rec.tokensOut);
    const usd = costOf(rec);
    if (usd !== null) kpi.usd = (kpi.usd ?? 0) + usd;
  }
  if (kpi.minutes !== null) kpi.minutes = Math.round(kpi.minutes * 10) / 10;

  return {
    projects: projects.map((p) => ({ id: p.id, name: p.name })),
    selected: pick.length === projects.length && !selected ? null : selected,
    kpi,
    byAgent: [...byAgent].map(([agent, tokens]) => ({ agent, tokens })).filter((x) => x.tokens > 0).sort((a, b) => b.tokens - a.tokens || a.agent.localeCompare(b.agent)),
    runs: runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, DASHBOARD_RUNS),
  };
}

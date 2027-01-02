import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ARTIFACT_PATHS, artifactOf, BuildPartResult, buildPartPath, ProjectFile, RunFile, ScaffoldReport, STEP_LABEL, StepRecord, STORE_PATHS, type PipelineStep, type StoryEvent, type StoryGroup, type StoryRun, type StoryView } from '@aipco/contracts';
import { z } from 'zod';
import { listChanges } from './changes.js';
import { AipsoStore } from '../store/aipso-store.js';
import { readDashboard } from './dashboard.js';
import { reqsView, type ReqRow } from './reqs.js';

/** Số mốc tối đa trên Story. */
export const STORY_MAX = 60;
/** Lần dừng cần người dùng: duyệt, phiếu còn lại sau 2 vòng, bấm Tạm dừng. */
const NEEDS_YOU = new Set(['review', 'tickets', 'user', 'env', 'fix']);
const PAUSE: Record<string, string> = { review: 'chờ bạn duyệt', tickets: 'còn phiếu sau 2 vòng sửa', user: 'bạn bấm Tạm dừng', ai: 'AI chưa sẵn sàng hoặc hết hạn mức', budget: 'chạm ngân sách', env: 'máy chưa sẵn sàng', fix: 'cần bạn xem lỗi' };
const PART: Record<string, string> = { _foundation: 'Nền tảng', _integration: 'Tích hợp' };
/** Dòng ví dụ có sẵn trong DECISIONS.md mẫu của stack pack: không phải giả định thật của Agent. */
const TEMPLATE_EXAMPLE = 'Tài liệu không nói sắp xếp mặc định danh sách sản phẩm';

const subdirs = (dir: string) => readdir(dir, { withFileTypes: true }).then((es) => es.filter((e) => e.isDirectory()).map((e) => e.name).sort(), () => [] as string[]);
const range = (ts: string[]) => (ts.length > 1 ? `${ts[0]}–${ts.at(-1)}` : (ts[0] ?? ''));
const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Giả định thật trong bảng "Giả định" của DECISIONS.md: "vấn đề: quyết định". */
export function assumptionsOf(md: string): string[] {
  const out: string[] = [];
  for (const line of md.split('\n')) {
    const cols = line.split('|').map((c) => c.trim());
    // | Dxxx | Txx | vấn đề | quyết định | căn cứ |
    if (cols.length < 6 || !/^D\d+$/.test(cols[1] ?? '')) continue;
    const [issue, decision] = [cols[3] ?? '', cols[4] ?? ''];
    if (!issue || issue === TEMPLATE_EXAMPLE) continue;
    out.push(decision ? `${issue}: ${decision}` : issue);
  }
  return out;
}

const NamesLite = z.object({ modules: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()).default([]) }).passthrough();
const STEP_DOES: Record<PipelineStep, string> = { analyze: 'đọc yêu cầu', design: 'thiết kế', scaffold: 'dựng khung', build: 'làm chức năng' };

type Span = [number, number];
type RunLog = { spans: Span[]; tasks: string[]; steps: PipelineStep[] };

/** Nhật ký một lần chạy: khoảng thời gian các việc đã xong, việc và bước đã bắt đầu; null khi không còn events.jsonl. */
async function runLog(file: string): Promise<RunLog | null> {
  const text = await readFile(file, 'utf8').catch(() => null);
  if (text === null) return null;
  const log: RunLog = { spans: [], tasks: [], steps: [] };
  for (const line of text.split('\n')) {
    let e: { kind?: unknown; at?: unknown; taskId?: unknown; step?: unknown; durationMs?: unknown };
    try {
      e = JSON.parse(line) as typeof e;
    } catch {
      continue;
    }
    if (typeof e?.taskId !== 'string') continue;
    if (e.kind === 'task.start') {
      log.tasks.push(e.taskId);
      if (typeof e.step === 'string' && Object.hasOwn(STEP_DOES, e.step)) log.steps.push(e.step as PipelineStep);
    } else if (e.kind === 'task.done' && typeof e.durationMs === 'number' && e.durationMs > 0) {
      const end = Date.parse(String(e.at));
      if (Number.isFinite(end)) log.spans.push([end - e.durationMs, end]);
      log.tasks.push(e.taskId);
    }
  }
  return log;
}

/** Phút của các khoảng thời gian gộp lại: việc làm cùng lúc chỉ tính một lần, khoảng trống (chờ) không tính. */
function minutesOf(spans: Span[]): number {
  let total = 0;
  let until = 0;
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    total += Math.max(0, to - Math.max(from, until));
    until = Math.max(until, to);
  }
  return Math.round((total / 60_000) * 10) / 10;
}

/** Thư mục modules/<...> của một phần build từ mã việc (build-module:x → x). */
const partDir = (task: string) => (task === 'build-foundation' ? '_foundation' : task === 'build-integration' ? '_integration' : task.replace(/^build-module:/, ''));

/** Tên nhóm story: theo tên module trong Kiến trúc; phần ghép chung và nền tảng có tên riêng. */
function groupName(key: string, rows: ReqRow[], names: Map<string, string>): string {
  if (key === 'build-integration') return 'Phần ghép chung';
  const mods = [...new Set(rows.flatMap((r) => (r.module ? [names.get(r.module) ?? r.module] : [])))];
  return mods.join(' · ') || (key === 'build-foundation' ? 'Nền tảng' : 'Chức năng');
}

/** Lần chạy này làm gì, bằng lời thường. */
function runLabel(log: RunLog | null, groups: Map<string, string>, from: PipelineStep): string {
  const parts = [...new Set((log?.tasks ?? []).filter((t) => t.startsWith('build-')))];
  const built = parts.filter((t) => t.startsWith('build-module:')).map((t) => groups.get(t) ?? partDir(t));
  const words = [
    ...(parts.includes('build-foundation') ? ['dựng nền tảng'] : []),
    // Nhiều nhóm thì ghi số lượng cho gọn.
    ...(built.length > 2 ? [`làm ${built.length} nhóm chức năng`] : built.length ? [`làm nhóm ${built.join(', ')}`] : []),
    ...(parts.includes('build-integration') ? ['tích hợp'] : []),
  ];
  const text = (words.length ? words : [...new Set(log?.steps ?? [])].map((s) => STEP_DOES[s])).join(', ') || `từ bước ${STEP_LABEL[from]}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Story (M6) của một dự án: mốc thật đọc từ .aipso/ (run.json, steps.jsonl, kết quả build); null khi không có dự án. */
export async function readStory(dir: string): Promise<StoryView | null> {
  const store = new AipsoStore(dir);
  const project = await store.readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
  if (!project) return null;
  const events: StoryEvent[] = [];
  const runs: StoryRun[] = [];
  const ev = (e: Omit<StoryEvent, 'runId' | 'needsYou' | 'step'> & Partial<Pick<StoryEvent, 'runId' | 'needsYou' | 'step'>>) => events.push({ runId: null, needsYou: false, step: null, ...e });
  /** Phút từng bước: lần chạy mới nhất có bước đó thắng (chạy lại không cộng dồn). */
  const stepMs: Partial<Record<StepRecord['step'], { at: string; ms: number }>> = {};
  const logs = new Map<string, { log: RunLog | null; from: PipelineStep; cr: string | null }>();
  const crs = new Map((await listChanges(dir)).map((c) => [c.id, c]));
  for (const id of await subdirs(join(store.root, 'runs'))) {
    const r = await store.readJson(STORE_PATHS.run(id), RunFile).catch(() => null);
    if (!r) continue;
    const log = await runLog(join(store.root, STORE_PATHS.events(id)));
    logs.set(r.id, { log, from: r.fromStep, cr: r.cr ?? null });
    const minutes = r.finishedAt ? Math.max(0, (Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 60_000) : null;
    runs.push({ id: r.id, n: 0, startedAt: r.startedAt, finishedAt: r.finishedAt ?? null, status: r.status, pauseReason: r.pauseReason ?? null, minutes: minutes === null ? null : Math.round(minutes * 10) / 10, tokens: r.tokensIn + r.tokensOut, label: '', activeMinutes: log ? minutesOf(log.spans) : null });
    // Lần chạy của yêu cầu bổ sung (S2-77): mốc ghi mã CR, nội dung và phần chênh.
    const cr = r.cr ? crs.get(r.cr) : undefined;
    const delta = cr?.summary ? [cr.summary.added.length ? `thêm ${cr.summary.added.join(', ')}` : '', cr.summary.modified.length ? `sửa ${cr.summary.modified.join(', ')}` : '', cr.summary.modules.length ? `module ${cr.summary.modules.join(', ')}` : ''].filter(Boolean).join(' · ') : '';
    ev({ at: r.startedAt, kind: 'run', title: r.cr ? `Bắt đầu yêu cầu bổ sung ${r.cr}` : 'Bắt đầu', detail: r.cr ? (cr?.text ?? '') : `Từ bước ${STEP_LABEL[r.fromStep]}`, tone: 'muted', runId: r.id, step: r.fromStep });
    if (r.finishedAt && minutes !== null) {
      const spent = `${num(minutes)} phút · ${num(r.tokensIn + r.tokensOut)} token`;
      if (r.status === 'done') ev({ at: r.finishedAt, kind: 'run', title: r.cr ? `Yêu cầu bổ sung ${r.cr} xong` : 'Lần chạy xong', detail: delta ? `${spent} · ${delta}` : spent, tone: 'pos', runId: r.id });
      else if (r.status === 'paused') ev({ at: r.finishedAt, kind: 'pause', title: `Tạm dừng: ${PAUSE[r.pauseReason ?? ''] ?? 'đội Agent dừng'}`, detail: spent, tone: 'warn', runId: r.id, needsYou: NEEDS_YOU.has(r.pauseReason ?? '') });
      else if (r.status === 'failed') ev({ at: r.finishedAt, kind: 'pause', title: 'Lần chạy lỗi', detail: spent, tone: 'neg', runId: r.id });
    }
    const steps = await readFile(join(store.root, STORE_PATHS.steps(id)), 'utf8').catch(() => '');
    const runMs: Partial<Record<StepRecord['step'], number>> = {};
    for (const line of steps.split('\n')) {
      if (!line.trim()) continue;
      const s = (() => {
        try {
          return StepRecord.safeParse(JSON.parse(line));
        } catch {
          return null;
        }
      })();
      if (!s?.success) continue;
      runMs[s.data.step] = (runMs[s.data.step] ?? 0) + s.data.durationMs;
      if (!s.data.gate) continue;
      const g = s.data;
      ev({ at: g.at, kind: 'gate', title: `Cổng ${g.gate} ${g.passed ? 'đạt' : 'trượt'}`, detail: [STEP_LABEL[g.step], g.note.slice(0, 160)].filter(Boolean).join(' · '), tone: g.passed ? 'pos' : 'neg', runId: r.id, step: g.step });
    }
    for (const [st, ms] of Object.entries(runMs) as [StepRecord['step'], number][]) {
      // Lần chạy sau bỏ qua bước đã xong (0 ms) thì giữ thời gian thật của lần trước.
      if (ms > 0 && (!stepMs[st] || stepMs[st]!.at < r.startedAt)) stepMs[st] = { at: r.startedAt, ms };
    }
  }
  for (const part of await subdirs(join(store.root, 'modules'))) {
    const a = await store.readJson(buildPartPath(part), artifactOf(BuildPartResult)).catch(() => null);
    if (!a) continue;
    const p = a.data;
    const name = PART[p.part] ?? `Module ${p.part}`;
    const detail = [range(p.tasks), `commit ${p.commit.slice(0, 7)}`, p.branch ? `nhánh ${p.branch}` : '', `${p.rounds} vòng sửa`, p.reverted.length ? `hoàn tác ${p.reverted.length} file ngoài vùng` : ''].filter(Boolean).join(' · ');
    ev({ at: a.meta.producedAt, kind: 'build', title: `${name} ${p.g4.passed ? 'đạt' : 'trượt'} G4`, detail, tone: p.g4.passed ? 'pos' : 'neg', step: 'build' });
  }
  // Lần chạy theo thứ tự bắt đầu; mốc build (không ghi runId) gắn vào lần chạy có khoảng thời gian chứa nó.
  runs.sort((a, b) => a.startedAt.localeCompare(b.startedAt)).forEach((r, i) => { r.n = i + 1; });
  for (const e of events) {
    if (e.runId) continue;
    e.runId = [...runs].reverse().find((r) => r.startedAt <= e.at && (!r.finishedAt || e.at <= r.finishedAt))?.id ?? null;
  }
  events.sort((x, y) => y.at.localeCompare(x.at));

  const sc = await store.readJson(ARTIFACT_PATHS.scaffold, artifactOf(ScaffoldReport)).catch(() => null);
  const decisions = sc ? await readFile(join(dir, sc.data.outDir, 'DECISIONS.md'), 'utf8').catch(() => '') : '';
  const dash = await readDashboard([{ id: project.id, name: project.name, dir }], null);
  // Nhóm story = phần build phụ trách (chưa có kế hoạch build thì theo module), đúng thứ tự build.
  const arch = await store.readJson(ARTIFACT_PATHS.architecture, artifactOf(NamesLite)).catch(() => null);
  const names = new Map((arch?.data.modules ?? []).map((m) => [m.id, m.name]));
  const byKey = new Map<string, ReqRow[]>();
  for (const q of [...(await reqsView(dir, store))].sort((x, y) => x.order - y.order)) {
    const key = q.part ?? (q.module ? `build-module:${q.module}` : 'build-integration');
    byKey.set(key, [...(byKey.get(key) ?? []), q]);
  }
  const built = project.steps.build === 'done';
  const latest = runs.at(-1);
  const groups: StoryGroup[] = [];
  const groupNames = new Map<string, string>();
  for (const [key, rows] of byKey) {
    const a = await store.readJson(buildPartPath(partDir(key)), artifactOf(BuildPartResult)).catch(() => null);
    // progress.json chỉ còn khi phần đang làm dở (xong thì bị xóa), kể cả khi làm lại theo yêu cầu bổ sung.
    const live = latest?.status === 'running' && (await readFile(join(store.root, STORE_PATHS.buildProgress(partDir(key))), 'utf8').then(() => true, () => false));
    const done = !live && (built || !!a?.data.g4.passed);
    const name = groupName(key, rows, names);
    groupNames.set(key, name);
    groups.push({ name, state: done ? 'done' : live ? 'live' : 'todo', doneAt: done ? (a?.meta.producedAt ?? null) : null, stories: rows.map((r) => r.title) });
  }
  for (const r of runs) {
    const x = logs.get(r.id)!;
    r.label = x.cr ? `Yêu cầu bổ sung ${x.cr}` : runLabel(x.log, groupNames, x.from);
  }
  const known = [...logs.values()].flatMap((x) => (x.log ? [x.log] : []));
  const activeMinutes = known.length ? minutesOf(known.flatMap((l) => l.spans)) : null;
  const stepMinutes = Object.fromEntries(Object.entries(stepMs).map(([st, v]) => [st, Math.round((v!.ms / 60_000) * 10) / 10]));
  return { project: project.name, summary: dash.kpi, events: events.slice(0, STORY_MAX), assumptions: assumptionsOf(decisions), runs: runs.reverse(), groups, activeMinutes, built, stepMinutes };
}

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ARTIFACT_PATHS, artifactOf, BuildPartResult, buildPartPath, ProjectFile, RunFile, ScaffoldReport, STEP_LABEL, StepRecord, STORE_PATHS, type StoryEvent, type StoryRun, type StoryView } from '@aipco/contracts';
import { listChanges } from './changes.js';
import { AipsoStore } from '../store/aipso-store.js';
import { readDashboard } from './dashboard.js';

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
  const crs = new Map((await listChanges(dir)).map((c) => [c.id, c]));
  for (const id of await subdirs(join(store.root, 'runs'))) {
    const r = await store.readJson(STORE_PATHS.run(id), RunFile).catch(() => null);
    if (!r) continue;
    const minutes = r.finishedAt ? Math.max(0, (Date.parse(r.finishedAt) - Date.parse(r.startedAt)) / 60_000) : null;
    runs.push({ id: r.id, n: 0, startedAt: r.startedAt, finishedAt: r.finishedAt ?? null, status: r.status, pauseReason: r.pauseReason ?? null, minutes: minutes === null ? null : Math.round(minutes * 10) / 10, tokens: r.tokensIn + r.tokensOut });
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
  const stepMinutes = Object.fromEntries(Object.entries(stepMs).map(([st, v]) => [st, Math.round((v!.ms / 60_000) * 10) / 10]));
  return { project: project.name, summary: dash.kpi, events: events.slice(0, STORY_MAX), assumptions: assumptionsOf(decisions), runs: runs.reverse(), stepMinutes };
}

const STEP_NAME: Record<string, string> = { analyze: 'Hiểu đề (Phân tích)', design: 'Chọn kiến trúc', scaffold: 'Dựng khung', build: 'Build và chạy web' };
const p2 = (n: number) => String(n).padStart(2, '0');
const at = (iso: string) => {
  const d = new Date(iso);
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
/** Ô bảng Markdown: thoát dấu "|", gộp xuống dòng thành dấu cách. */
const cell = (t: string) => t.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

/** M6 "Xuất báo cáo": Story thành Markdown (số liệu, thời gian từng bước, các lần chạy, mốc theo thời gian, giả định của Agent). */
export function storyReport(v: StoryView): string {
  const k = v.summary;
  const runs = [...(v.runs ?? [])].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const lines = [
    `# Story · ${v.project}`,
    '',
    '## Số liệu',
    '',
    `- Thời gian chạy: ${k.minutes === null ? 'chưa có' : `${num(k.minutes)} phút`}`,
    `- Task xong: ${k.tasksDone}/${k.tasksTotal}${k.g4Total ? ` · ${k.g4Passed}/${k.g4Total} phần đạt G4` : ''}`,
    `- Lần chạy: ${runs.length} · lần làm lại: ${k.retries} · can thiệp: ${k.interventions}`,
    `- Token: ${num(k.tokens)}`,
  ];
  const sm = Object.entries(v.stepMinutes ?? {}).filter(([, m]) => (m ?? 0) > 0);
  if (sm.length) lines.push('', '## Thời gian từng bước', '', ...sm.map(([st, m]) => `- ${STEP_NAME[st] ?? st}: ${m} phút`));
  if (runs.length) {
    lines.push('', '## Các lần chạy', '', '| Lần | Bắt đầu | Trạng thái | Phút | Token |', '|---|---|---|---|---|');
    for (const r of runs) lines.push(`| ${r.n} | ${at(r.startedAt)} | ${r.status} | ${r.minutes === null ? '–' : num(r.minutes)} | ${num(r.tokens)} |`);
  }
  if (v.events.length) {
    lines.push('', '## Mốc theo thời gian', '', '| Lúc | Mốc | Chi tiết | Cần bạn |', '|---|---|---|---|');
    for (const e of [...v.events].sort((a, b) => a.at.localeCompare(b.at))) lines.push(`| ${at(e.at)} | ${cell(e.title)} | ${cell(e.detail)} | ${e.needsYou ? 'có' : ''} |`);
  }
  if (v.assumptions.length) lines.push('', '## Agent tự quyết (DECISIONS.md)', '', ...v.assumptions.map((a) => `- ${a}`));
  return `${lines.join('\n')}\n`;
}

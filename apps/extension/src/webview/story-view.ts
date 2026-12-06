// Màn M6 Story: dòng thời gian thật của dự án (lần chạy, cổng kiểm, build, tạm dừng). Chỉ import kiểu.
import type { StoryView } from '@aipco/contracts';
import { icon } from './art.js';
import { tokensShort } from './dashboard-view.js';
import { projectTabs } from './project-tabs.js';
import { esc } from './team-view.js';

export type StoryFilter = 'all' | 'gate' | 'build' | 'pause';
const FILTERS: [StoryFilter, string][] = [['all', 'Tất cả'], ['gate', 'Cổng kiểm duyệt'], ['build', 'Build'], ['pause', 'Tạm dừng']];
const KIND_ICON: Record<string, string> = { run: 'play', gate: 'shield', build: 'branch', pause: 'pause' };
/** Số giả định hiện trên Story; còn lại xem ở DECISIONS.md. */
const SHOW_ASSUMPTIONS = 5;

const time = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return { hm: `${p(d.getHours())}:${p(d.getMinutes())}`, day: `${p(d.getDate())}/${p(d.getMonth() + 1)}` };
};

export function renderStory(v: StoryView | null, filter: StoryFilter): string {
  if (!v) {
    return `<section class="story"><div class="hd"><div><h1>Story</h1><p class="sub">Chọn một dự án để xem dòng thời gian từ ý tưởng tới web chạy.</p></div></div><button type="button" data-screen="M0">${icon('folder')}Mở danh sách dự án</button></section>`;
  }
  const k = v.summary;
  const sub = `${k.minutes === null ? 'Chưa có lần chạy nào xong' : `Tổng ${Math.round(k.minutes)} phút chạy`} · ${k.tasksDone} / ${k.tasksTotal} task · ${k.interventions} lần cần bạn`;
  const pills = FILTERS.map(([f, t]) => `<button type="button" class="pill" data-filter="${f}" aria-pressed="${f === filter}">${t}</button>`).join('');
  let day = '';
  const items = v.events
    .filter((e) => filter === 'all' || e.kind === filter || (filter === 'pause' && e.tone === 'neg' && e.kind === 'run'))
    .map((e) => {
      const t = time(e.at);
      const head = t.day !== day ? `<li class="tl-day">${t.day}</li>` : '';
      day = t.day;
      return `${head}<li class="ev ${e.tone}"><span class="t num">${t.hm}</span><span class="dot-ic">${icon(KIND_ICON[e.kind] ?? 'check')}</span><div><b>${esc(e.title)}</b>${e.detail ? `<p class="muted">${esc(e.detail)}</p>` : ''}</div></li>`;
    })
    .join('');
  const shown = v.assumptions.slice(0, SHOW_ASSUMPTIONS).map((a) => `<li>${esc(a)}</li>`).join('');
  const more = v.assumptions.length > SHOW_ASSUMPTIONS ? `<p class="small muted">và ${v.assumptions.length - SHOW_ASSUMPTIONS} giả định khác trong DECISIONS.md</p>` : '';
  return `<section class="story"><div class="hd"><div><h1>Story của ${esc(v.project)}</h1><p class="sub">${sub}</p></div></div>
${projectTabs('story')}
<div class="story-grid"><div><div class="filters" role="group" aria-label="Lọc mốc">${pills}</div>
${items ? `<ol class="timeline">${items}</ol>` : '<p class="muted">Không có mốc nào ở mục này.</p>'}</div>
<aside><section class="panel"><h2>Tóm tắt</h2><dl class="sum">
<div><dt>Thời gian</dt><dd class="num">${k.minutes === null ? '–' : `${Math.round(k.minutes)} phút`}</dd></div>
<div><dt>Task</dt><dd class="num">${k.tasksDone} / ${k.tasksTotal}</dd></div>
<div><dt>Phần đạt G4</dt><dd class="num">${k.g4Passed} / ${k.g4Total}</dd></div>
<div><dt>Token</dt><dd class="num">${tokensShort(k.tokens)}</dd></div></dl></section>
<section><h2>Agent tự quyết (DECISIONS.md)</h2>${shown ? `<ol class="assume">${shown}</ol>${more}` : '<p class="muted">Chưa có giả định nào.</p>'}</section></aside></div></section>`;
}

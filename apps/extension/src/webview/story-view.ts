// Màn M6 Story theo mockup-v2: mỗi lần chạy một thẻ (gập/mở), mốc theo thời gian trong lần chạy, lọc và tìm,
// cột phải "Agent tự quyết" và "Lần cần bạn". Dữ liệu thật đọc từ .aipso/. Chỉ import kiểu.
import type { PipelineStep, StoryEvent, StoryRun, StoryView } from '@aipco/contracts';
import { icon } from './art.js';
import { tokensShort } from './dashboard-view.js';
import { box, kband } from './frame.js';
import { projectTabs } from './project-tabs.js';
import { esc } from './team-view.js';

export type StoryFilter = 'all' | 'gate' | 'build' | 'you' | 'pause';
const FILTERS: [StoryFilter, string][] = [['all', 'Tất cả'], ['gate', 'Cổng kiểm duyệt'], ['build', 'Build'], ['you', 'Cần bạn'], ['pause', 'Tạm dừng']];
const KIND_ICON: Record<string, string> = { run: 'play', gate: 'shield', build: 'branch', pause: 'pause' };
/** Số giả định hiện trên Story; còn lại xem ở DECISIONS.md. */
const SHOW_ASSUMPTIONS = 5;
/** Số lần chạy mở sẵn (mới nhất trước); các lần cũ hơn gập lại. */
const OPEN_RUNS = 3;
const RUN_STATUS: Record<StoryRun['status'], [string, string]> = { done: ['pos', 'Xong'], running: ['blue', 'Đang chạy'], paused: ['warn', 'Tạm dừng'], failed: ['neg', 'Lỗi'] };
const PAUSE: Record<string, string> = { review: 'Chờ bạn duyệt', tickets: 'Còn phiếu', user: 'Bạn tạm dừng', ai: 'AI chưa sẵn sàng', budget: 'Hết ngân sách' };

const p2 = (n: number) => String(n).padStart(2, '0');
const hm = (iso: string) => { const d = new Date(iso); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const day = (iso: string) => { const d = new Date(iso); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`; };
const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function match(e: StoryEvent, filter: StoryFilter, q: string): boolean {
  const okKind = filter === 'all' || (filter === 'you' ? e.needsYou : filter === 'pause' ? e.kind === 'pause' : e.kind === filter);
  if (!okKind) return false;
  if (!q) return true;
  const t = `${e.title} ${e.detail}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => t.includes(w));
}

const evRow = (e: StoryEvent) =>
  `<li class="se"><span class="num small muted t">${hm(e.at)}</span><span class="sic ${e.tone}">${icon(KIND_ICON[e.kind] ?? 'check')}</span><b class="small">${esc(e.title)}</b><span class="small muted ell">${esc(e.detail)}</span>${e.needsYou ? '<span class="chip warn">Cần bạn</span>' : ''}</li>`;

function runBox(r: StoryRun | null, events: StoryEvent[], open: boolean, total: number): string {
  const rows = [...events].sort((a, b) => a.at.localeCompare(b.at)).map(evRow).join('');
  if (!r) return `<details class="box run"${open ? ' open' : ''}><summary class="bh">${icon('chev', 'chev')}<h2>Mốc khác</h2><span class="r small muted">${events.length} mốc</span></summary><ol class="bb tight se-list">${rows}</ol></details>`;
  const [tone, label] = RUN_STATUS[r.status];
  const status = r.status === 'paused' && r.pauseReason ? (PAUSE[r.pauseReason] ?? label) : label;
  const time = r.finishedAt && day(r.finishedAt) === day(r.startedAt) ? `${day(r.startedAt)} · ${hm(r.startedAt)} – ${hm(r.finishedAt)}` : `${day(r.startedAt)} · ${hm(r.startedAt)}`;
  const meta = [r.minutes === null ? null : `${num(r.minutes)} phút`, `${num(r.tokens)} token`].filter(Boolean).join(' · ');
  const count = events.length < total ? ` · ${events.length}/${total} mốc` : ` · ${total} mốc`;
  return `<details class="box run" data-run="${esc(r.id)}"${open ? ' open' : ''}><summary class="bh">${icon('chev', 'chev')}<h2>Lần chạy ${r.n}</h2><span class="small muted">${time}${count}</span><span class="r"><span class="chip ${tone}">${esc(status)}</span><span class="small muted num">${meta}</span></span></summary>
<ol class="bb tight se-list">${rows || '<li class="small muted se-empty">Không có mốc nào khớp bộ lọc.</li>'}</ol></details>`;
}

const CH: [PipelineStep, string, string][] = [['analyze', 'Hiểu đề', 'G1'], ['design', 'Chọn kiến trúc', 'G2'], ['scaffold', 'Dựng khung', 'G3'], ['build', 'Build và chạy web', 'G4']];

/** Đầu Story (bản 4): số phút lớn, thanh thời gian tỉ lệ theo bước (khi có stepMinutes), 5 số. */
function hero(v: StoryView, you: number): string {
  const sm = v.stepMinutes ?? {};
  const total = CH.reduce((a, [st]) => a + (sm[st] ?? 0), 0);
  const k = v.summary;
  const big = total > 0 ? total : k.minutes ?? 0;
  const bar = total > 0
    ? `<div class="tbar" role="img" aria-label="${CH.map(([st, n]) => `${n} ${num(sm[st] ?? 0)} phút`).join(', ')}">${CH.filter(([st]) => (sm[st] ?? 0) > 0).map(([st, n]) => `<span class="s ${st}" data-w="${Math.round(((sm[st] ?? 0) / total) * 100)}" title="${n}: ${num(sm[st] ?? 0)} phút">${num(sm[st] ?? 0)}′</span>`).join('')}</div><div class="tlg small muted">${CH.map(([, n]) => `<span>${n}</span>`).join('')}</div>`
    : '';
  const n = (val: string, label: string, cls = '') => `<span><b class="${cls}">${val}</b> ${label}</span>`;
  return `<section class="story-hero"><div><b class="big">${num(big)}</b><span class="unit">phút</span><div class="small muted">từ ý tưởng tới khung và web</div></div><div class="hr">${bar}<div class="nums">${n(`${k.tasksDone}/${k.tasksTotal}`, 'task')}${n(String((v.runs ?? []).length), 'lần chạy')}${n(String(you), 'lần cần bạn', 'you')}${n(String(k.retries), 'lần làm lại')}${n(String(k.interventions), 'can thiệp', k.interventions ? '' : 'ok')}</div></div></section>`;
}

/** Tên bước trong chi tiết mốc (giống STEP_LABEL): suy ra bước cho dữ liệu cũ chưa ghi step. */
const STEP_WORDS: [PipelineStep, RegExp][] = [['analyze', /Phân tích yêu cầu/], ['design', /Kiến trúc và giao diện/], ['scaffold', /Dựng khung project/], ['build', /Build đủ chức năng/]];
function stepOf(e: StoryEvent): PipelineStep | null {
  if (e.step) return e.step;
  if (e.kind === 'build') return 'build';
  const text = `${e.title} ${e.detail}`;
  return STEP_WORDS.find(([, re]) => re.test(text))?.[0] ?? null;
}

/** 4 chương: mốc gắn bước; mốc không có bước xếp theo chương của mốc trước nó. Mỗi chương tối đa 3 khoảnh khắc. */
function chapters(v: StoryView): string {
  const by: Record<PipelineStep, StoryEvent[]> = { analyze: [], design: [], scaffold: [], build: [] };
  let cur: PipelineStep = 'analyze';
  for (const e of [...v.events].sort((a, b) => a.at.localeCompare(b.at))) {
    cur = stepOf(e) ?? cur;
    by[cur].push(e);
  }
  return `<div class="ch4">${CH.map(([st, name, g], i) => {
    const evs = by[st];
    const you = evs.filter((e) => e.needsYou);
    const bad = evs.filter((e) => !e.needsYou && (e.tone === 'neg' || e.tone === 'warn'));
    const pick = [...new Set([...you, ...bad, ...evs.slice().reverse()])].slice(0, 3).sort((a, b) => a.at.localeCompare(b.at));
    const gate = [...evs].reverse().find((e) => e.kind === 'gate' && e.title.includes(g));
    const gchip = gate ? `<span class="gt ${gate.tone}">${esc(gate.title.replace(/^Cổng /, ''))}</span>` : '';
    const mo = pick.map((e) => `<li class="mo${e.needsYou ? ' you' : e.tone === 'neg' ? ' neg' : e.tone === 'warn' ? ' warn' : ''}"><i aria-hidden="true"></i><span>${e.needsYou ? '<b>Bạn</b> · ' : ''}${esc(e.title)}${e.detail ? ` <span class="muted">· ${esc(e.detail)}</span>` : ''}</span></li>`).join('');
    const time = evs.length ? `${hm(evs[0]!.at)} → ${hm(evs[evs.length - 1]!.at)}` : 'chưa tới';
    return `<article class="chp${evs.length ? '' : ' empty'}" data-step="${st}"><span class="no">CHƯƠNG ${i + 1}</span>${gchip}<h3>${name}</h3><ul>${mo || '<li class="mo"><i aria-hidden="true"></i><span class="muted">Chưa có mốc</span></li>'}</ul><span class="ft small muted">${time}</span></article>`;
  }).join('')}</div>`;
}

export function renderStory(v: StoryView | null, filter: StoryFilter, query = ''): string {
  if (!v) {
    return `<section class="story"><div class="hd"><div><h1>Story</h1><p class="sub">Chọn một dự án để xem dòng thời gian từ ý tưởng tới web chạy.</p></div></div><button type="button" data-screen="M0">${icon('folder')}Mở danh sách dự án</button></section>`;
  }
  const k = v.summary;
  const runs = v.runs ?? [];
  const you = v.events.filter((e) => e.needsYou);
  const band = kband([
    ['Tổng thời gian chạy', k.minutes === null ? '–' : `${Math.round(k.minutes)} phút`],
    ['Lần chạy', String(runs.length)],
    ['Task xong', `${k.tasksDone} / ${k.tasksTotal}`, k.g4Total ? `${k.g4Passed} / ${k.g4Total} phần đạt G4` : 'chưa build'],
    ['Lần cần bạn', String(k.interventions), you.length ? `${you.length} lần dừng chờ bạn` : undefined],
    ['Token', tokensShort(k.tokens)],
  ]);
  const pills = FILTERS.map(([f, t]) => `<button type="button" class="pill" data-filter="${f}" aria-pressed="${f === filter}">${t}</button>`).join('');
  const search = `<label class="story-search">${icon('search')}<span class="sr-only">Tìm sự kiện</span><input type="search" data-story-search value="${esc(query)}" placeholder="Tìm sự kiện…" autocomplete="off"></label>`;
  const shown = v.events.filter((e) => match(e, filter, query));
  const byRun = new Map<string | null, StoryEvent[]>();
  for (const e of shown) byRun.set(e.runId ?? null, [...(byRun.get(e.runId ?? null) ?? []), e]);
  const totalOf = (id: string | null) => v.events.filter((e) => (e.runId ?? null) === id).length;
  const filtering = filter !== 'all' || !!query;
  const boxes = [
    ...runs.filter((r) => !filtering || byRun.has(r.id)).map((r, i) => runBox(r, byRun.get(r.id) ?? [], i < OPEN_RUNS || filtering, totalOf(r.id))),
    byRun.has(null) ? runBox(null, byRun.get(null)!, filtering || !runs.length, totalOf(null)) : '',
  ].join('');
  const decisions = v.assumptions.slice(0, SHOW_ASSUMPTIONS).map((a, i) => {
    const cut = a.indexOf(': ');
    const [issue, decision] = cut > 0 ? [a.slice(0, cut), a.slice(cut + 2)] : [a, ''];
    const main = decision || issue;
    return `<div class="dec"><span class="mono small b">D-${p2(i + 1)}</span><div><div class="small">${esc(main.charAt(0).toUpperCase() + main.slice(1))}</div>${decision ? `<div class="small muted">${esc(issue)}</div>` : ''}</div></div>`;
  }).join('');
  const more = v.assumptions.length > SHOW_ASSUMPTIONS ? `<p class="small muted">và ${v.assumptions.length - SHOW_ASSUMPTIONS} giả định khác trong DECISIONS.md</p>` : '';
  const latest = runs[0];
  const youList = you.map((e) => {
    const waiting = !!latest && e.runId === latest.id && latest.status === 'paused';
    return `<div class="kv small"><span><span class="num muted">${day(e.at)} ${hm(e.at)}</span> ${esc(e.title.replace(/^Tạm dừng: /, ''))}</span><span class="${waiting ? 'warn' : 'ok'}">${waiting ? 'đang chờ' : 'đã tiếp tục'}</span></div>`;
  }).join('');
  return `<section class="story"><div class="hd"><div><h1>Story của ${esc(v.project)}</h1><p class="sub">Kể theo 4 chương; chi tiết từng lần chạy ở dưới.</p></div><div class="acts"><button type="button" data-action="story.replay">${icon('play')}Phát lại</button></div></div>
${projectTabs('story')}
${hero(v, you.length)}
${chapters(v)}
<details class="box mb story-kpi"><summary class="bh">${icon('chev', 'chev')}<h2>Số liệu</h2></summary><div class="bb">${band}</div></details>
<div class="grid-side"><div class="stackv"><div class="story-tools"><div class="filters" role="group" aria-label="Lọc mốc">${pills}</div>${search}</div>
${boxes || `<p class="muted" role="status">${v.events.length ? 'Không có mốc nào khớp bộ lọc.' : 'Chưa có lần chạy nào.'}</p>`}</div>
<div class="stackv">${box('Agent tự quyết', 'list', decisions ? `${decisions}${more}` : '<p class="muted small">Chưa có giả định nào. Agent ghi vào DECISIONS.md khi tự quyết thay vì hỏi bạn.</p>', { body: 'tight', right: '<span class="small muted mono">DECISIONS.md</span>' })}
${box('Lần cần bạn', 'bell', youList || '<p class="muted small">Đội Agent chưa phải dừng chờ bạn lần nào.</p>', { body: 'tight', right: `<span class="chip">${you.length}</span>` })}</div></div></section>`;
}

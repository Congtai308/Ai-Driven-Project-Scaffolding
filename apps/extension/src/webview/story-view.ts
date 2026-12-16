// Màn M6 Story theo mockup-v2: mỗi lần chạy một thẻ (gập/mở), mốc theo thời gian trong lần chạy, lọc và tìm,
// cột phải "Agent tự quyết" và "Lần cần bạn". Dữ liệu thật đọc từ .aipso/. Chỉ import kiểu.
import type { PipelineStep, StoryEvent, StoryRun, StoryView } from '@aipco/contracts';
import { avatar, icon } from './art.js';
import { box } from './frame.js';
import { px } from './pixel-icons.js';
import { esc } from './team-view.js';

export type StoryFilter = 'all' | 'gate' | 'build' | 'you' | 'pause';
const FILTERS: [StoryFilter, string][] = [['all', 'Tất cả'], ['gate', 'Cổng kiểm duyệt'], ['build', 'Build'], ['you', 'Cần bạn'], ['pause', 'Tạm dừng']];
const KIND_ICON: Record<string, string> = { run: 'play', gate: 'shield', build: 'branch', pause: 'pause' };
/** Số giả định hiện sẵn trên Story; còn lại bấm "+n xem tất cả". */
const SHOW_ASSUMPTIONS = 5;
/** Số lần chạy mở sẵn (mới nhất trước); các lần cũ hơn gập lại. */
const OPEN_RUNS = 3;
const RUN_STATUS: Record<StoryRun['status'], [string, string]> = { done: ['pos', 'Xong'], running: ['blue', 'Đang chạy'], paused: ['warn', 'Tạm dừng'], failed: ['neg', 'Lỗi'] };
const PAUSE: Record<string, string> = { review: 'Chờ bạn duyệt', tickets: 'Còn phiếu', user: 'Bạn tạm dừng', ai: 'AI chưa sẵn sàng', budget: 'Hết ngân sách', env: 'Máy chưa sẵn sàng', fix: 'Cần bạn xem lỗi' };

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
/** Tên ngắn dưới thanh thời gian (bản vẽ v4). */
const BAR_NAME: Record<PipelineStep, string> = { analyze: 'Phân tích', design: 'Kiến trúc', scaffold: 'Khung', build: 'Build' };
/** Agent tham gia từng chương (ảnh ở chân thẻ). */
const CH_PX: Record<PipelineStep, string> = { analyze: 'doc', design: 'puzzle', scaffold: 'test', build: 'rocket' };
const CH_AGENTS: Record<PipelineStep, string[]> = { analyze: ['spec', 'domain', 'accept', 'critic'], design: ['arch', 'design', 'ux'], scaffold: ['scaffold', 'validator'], build: ['build', 'orchestrator'] };

/**
 * Phút từng bước: lấy stepMinutes (đo thật từ steps.jsonl); dữ liệu cũ chưa đo thì ước theo mốc của lần chạy gần nhất
 * đi qua từ 2 bước trở lên (bước bắt đầu ở mốc đầu tiên của nó, kết thúc ở mốc đầu của bước sau hoặc lúc lần chạy xong).
 */
export function stepSpans(v: StoryView): { minutes: Partial<Record<PipelineStep, number>>; from: 'measured' | 'events' | null } {
  const sm = v.stepMinutes ?? {};
  if (CH.some(([st]) => (sm[st] ?? 0) > 0)) return { minutes: sm, from: 'measured' };
  for (const r of v.runs ?? []) {
    const evs = v.events.filter((e) => e.runId === r.id).sort((a, b) => a.at.localeCompare(b.at));
    const starts: [PipelineStep, number][] = [];
    for (const e of evs) {
      const st = stepOf(e);
      if (st && !starts.some(([x]) => x === st)) starts.push([st, Date.parse(e.at)]);
    }
    if (starts.length < 2) continue;
    const end = Date.parse(r.finishedAt ?? evs[evs.length - 1]!.at);
    const minutes: Partial<Record<PipelineStep, number>> = {};
    starts.forEach(([st, t], i) => { minutes[st] = Math.max(0, Math.round((((starts[i + 1]?.[1] ?? end) - t) / 60_000) * 10) / 10); });
    return { minutes, from: 'events' };
  }
  return { minutes: {}, from: null };
}

/** Đầu Story (bản 4): số phút lớn, thanh thời gian tỉ lệ theo bước, 5 số. */
function hero(v: StoryView, you: number): string {
  const { minutes: sm, from } = stepSpans(v);
  const total = CH.reduce((a, [st]) => a + (sm[st] ?? 0), 0);
  const k = v.summary;
  // Đo thật thì số lớn là tổng các bước (như bản vẽ); ước theo mốc chỉ phủ một lần chạy nên dùng tổng thời gian chạy.
  const big = from === 'measured' ? total : (k.minutes ?? total);
  const steps = CH.filter(([st]) => (sm[st] ?? 0) > 0);
  const label = (st: PipelineStep, m: number, w: number) => (w >= 30 ? `${BAR_NAME[st]} ${num(m)}′` : w >= 6 ? `${num(m)}′` : '');
  const webAt = [...v.events].filter((e) => e.kind === 'build' && e.tone === 'pos').sort((a, b) => b.at.localeCompare(a.at))[0];
  const bar = total > 0
    ? `<div class="tbar" role="img" aria-label="${steps.map(([st]) => `${BAR_NAME[st]} ${num(sm[st] ?? 0)} phút`).join(', ')}">${steps.map(([st]) => { const w = Math.round(((sm[st] ?? 0) / total) * 100); return `<span class="s ${st}" data-w="${w}" title="${BAR_NAME[st]}: ${num(sm[st] ?? 0)} phút">${label(st, sm[st] ?? 0, w)}</span>`; }).join('')}</div>
<div class="tlg small muted">${steps.map(([st]) => `<span data-w="${Math.round(((sm[st] ?? 0) / total) * 100)}">${BAR_NAME[st]}</span>`).join('')}</div>
<div class="tlg2 small muted"><span>${from === 'events' ? 'ước theo mốc của lần chạy gần nhất' : ''}</span>${webAt ? `<span>web chạy ${hm(webAt.at)}</span>` : ''}</div>`
    : '';
  const n = (val: string, unit: string, cls = '') => `<span><b class="${cls}">${val}</b> ${unit}</span>`;
  const built = (v.stepMinutes?.build ?? 0) > 0 || v.events.some((e) => e.kind === 'build');
  return `<section class="story-hero"><div><b class="big">${num(big)}</b><span class="unit">phút</span><div class="small muted">${built ? 'từ ý tưởng tới web chạy' : 'từ ý tưởng tới khung chạy được'}</div></div><div class="hr">${bar}<div class="nums">${n(`${k.tasksDone}/${k.tasksTotal}`, 'task')}${n(String((v.runs ?? []).length), 'lần chạy')}${n(String(you), 'lần cần bạn', 'you')}${n(String(k.retries), 'lần làm lại')}${n(String(k.interventions), 'can thiệp', k.interventions ? '' : 'ok')}</div></div></section>`;
}

/**
 * Dòng sông thời gian (R3, duyệt 12/12/2026): từ mốc đầu tới mốc cuối, cắm cờ ở những lần cần bạn (tối đa 6),
 * dưới là thanh phát: nút Phát lại, giờ đầu, thanh tua có vạch ở các lần cần bạn, giờ cuối.
 */
function river(v: StoryView): string {
  const evs = [...v.events].sort((a, b) => a.at.localeCompare(b.at));
  if (evs.length < 2) return '';
  const t0 = Date.parse(evs[0]!.at);
  const t1 = Date.parse(evs[evs.length - 1]!.at);
  const span = Math.max(1, t1 - t0);
  const seen = new Set<string>();
  const you = evs.filter((e) => e.needsYou && !seen.has(e.title) && seen.add(e.title)).slice(0, 6);
  const fx = (e: StoryEvent) => Math.round(((Date.parse(e.at) - t0) / span) * 1000) / 10;
  const flags = you.map((e, i) => {
    const x = 20 + fx(e) * 7.6;
    const label = e.title.replace(/^Tạm dừng: /, '');
    return `<g class="flag"><line x1="${x}" y1="${i % 2 ? 24 : 6}" x2="${x}" y2="44"/><path d="M${x} ${i % 2 ? 24 : 6}h12l-3.5 3.5 3.5 3.5H${x}z"/><text x="${x + 15}" y="${(i % 2 ? 24 : 6) + 6}">${esc(label.length > 22 ? `${label.slice(0, 21)}…` : label)}</text><circle cx="${x}" cy="44" r="4"/><title>${esc(`${hm(e.at)} · ${label}`)}</title></g>`;
  }).join('');
  const marks = you.map((e) => `<u data-l="${fx(e)}" title="${esc(e.title)}"></u>`).join('');
  return `<section class="riverbox"><svg class="river" viewBox="0 0 800 64" role="img" aria-label="Dòng thời gian ${hm(evs[0]!.at)} tới ${hm(evs[evs.length - 1]!.at)}, ${you.length} lần cần bạn">
<path class="bed" d="M20 44 C 140 30, 220 58, 320 44 S 500 30, 580 44 S 720 58, 780 44"/>${flags}</svg>
<div class="player"><button type="button" class="play" data-action="story.replay" aria-label="Phát lại">${icon('play')}</button><span class="num small">${hm(evs[0]!.at)}</span><div class="scrub" aria-hidden="true"><i></i>${marks}<b></b></div><span class="num small muted">${hm(evs[evs.length - 1]!.at)}</span></div></section>`;
}

/** Tên bước trong chi tiết mốc (giống STEP_LABEL): suy ra bước cho dữ liệu cũ chưa ghi step. */
const STEP_WORDS: [PipelineStep, RegExp][] = [['analyze', /Phân tích yêu cầu/], ['design', /Kiến trúc và giao diện/], ['scaffold', /Dựng khung project/], ['build', /Build đủ chức năng/]];
function stepOf(e: StoryEvent): PipelineStep | null {
  if (e.step) return e.step;
  if (e.kind === 'build') return 'build';
  const text = `${e.title} ${e.detail}`;
  return STEP_WORDS.find(([, re]) => re.test(text))?.[0] ?? null;
}

/** 4 chương: mốc gắn bước; mốc không có bước xếp theo chương của mốc trước nó. Mỗi chương tối đa 3 khoảnh khắc (bỏ mốc trùng). */
function chapters(v: StoryView): string {
  const by: Record<PipelineStep, StoryEvent[]> = { analyze: [], design: [], scaffold: [], build: [] };
  let cur: PipelineStep = 'analyze';
  for (const e of [...v.events].sort((a, b) => a.at.localeCompare(b.at))) {
    cur = stepOf(e) ?? cur;
    by[cur].push(e);
  }
  const last = [...CH].reverse().find(([st]) => by[st].length)?.[0];
  return `<div class="ch4">${CH.map(([st, name, g], i) => {
    const evs = by[st];
    const seen = new Set<string>();
    const uniq = evs.slice().reverse().filter((e) => { const key = `${e.title}|${e.detail}|${e.needsYou}`; if (seen.has(key)) return false; seen.add(key); return true; });
    const you = uniq.filter((e) => e.needsYou);
    const bad = uniq.filter((e) => !e.needsYou && (e.tone === 'neg' || e.tone === 'warn'));
    const pick = [...new Set([...you, ...bad, ...uniq])].slice(0, 3).sort((a, b) => a.at.localeCompare(b.at));
    const gate = [...evs].reverse().find((e) => e.kind === 'gate' && e.title.includes(g));
    const gchip = gate ? `<span class="gt ${gate.tone}">${esc(gate.title.replace(/^Cổng /, ''))}</span>` : '';
    const mo = pick.map((e) => `<li class="mo${e.needsYou ? ' you' : e.tone === 'neg' ? ' neg' : e.tone === 'warn' ? ' warn' : ''}"><i aria-hidden="true"></i><span>${e.needsYou ? '<b>Bạn</b> · ' : ''}${esc(e.title.replace(/^Tạm dừng: /, e.needsYou ? '' : 'Tạm dừng: '))}${e.detail ? ` <span class="muted">· ${esc(e.detail)}</span>` : ''}</span></li>`).join('');
    const time = evs.length ? `${hm(evs[0]!.at)} → ${hm(evs[evs.length - 1]!.at)}` : 'chưa tới';
    const who = evs.length ? `<span class="stack">${CH_AGENTS[st].map((a) => avatar(a, 20)).join('')}</span>` : '';
    return `<article class="chp${evs.length ? '' : ' empty'}${st === last ? ' cur' : ''}" data-step="${st}"><span class="wm" aria-hidden="true">${i + 1}</span>${px(CH_PX[st], 28, 'chpx')}<span class="no">CHƯƠNG ${i + 1}</span>${gchip}<h3>${name}</h3><ul>${mo || '<li class="mo"><i aria-hidden="true"></i><span class="muted">Chưa có mốc</span></li>'}</ul><span class="ft small muted">${who}${time}</span></article>`;
  }).join('')}</div>`;
}

export function renderStory(v: StoryView | null, filter: StoryFilter, query = ''): string {
  if (!v) {
    return `<section class="story"><div class="hd"><div><h1>Story</h1><p class="sub">Chọn một dự án để xem dòng thời gian từ ý tưởng tới web chạy.</p></div></div><button type="button" data-screen="M0">${icon('folder')}Mở danh sách dự án</button></section>`;
  }
  const runs = v.runs ?? [];
  const you = v.events.filter((e) => e.needsYou);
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
  // Agent tự quyết: mỗi giả định một chip (quyết định), vấn đề ở title; dư thì "+n xem tất cả" mở DECISIONS.md.
  const decisions = v.assumptions.map((a, i) => {
    const cut = a.indexOf(': ');
    const [issue, decision] = cut > 0 ? [a.slice(0, cut), a.slice(cut + 2)] : [a, ''];
    const main = decision || issue;
    return `<span class="dchip${i >= SHOW_ASSUMPTIONS ? ' x' : ''}" title="${esc(decision ? `${issue}: ${decision}` : issue)}">${esc(main.charAt(0).toUpperCase() + main.slice(1))}</span>`;
  }).join('');
  const more = v.assumptions.length > SHOW_ASSUMPTIONS ? `<button type="button" class="dchip more" data-action="story.decisions" aria-expanded="false" data-more="+${v.assumptions.length - SHOW_ASSUMPTIONS} xem tất cả">+${v.assumptions.length - SHOW_ASSUMPTIONS} xem tất cả</button>` : '';
  const latest = runs[0];
  const youList = you.map((e) => {
    const waiting = !!latest && e.runId === latest.id && latest.status === 'paused';
    return `<div class="kv small"><span><span class="num muted">${day(e.at)} ${hm(e.at)}</span> ${esc(e.title.replace(/^Tạm dừng: /, ''))}</span><span class="${waiting ? 'warn' : 'ok'}">${waiting ? 'đang chờ' : 'đã tiếp tục'}</span></div>`;
  }).join('');
  const detail = `<details class="story-more"${filtering ? ' open' : ''}><summary>${icon('chev', 'chev')}Chi tiết từng lần chạy <span class="muted">(${runs.length} lần · ${v.events.length} mốc · ${you.length} lần cần bạn)</span></summary>
<div class="grid-side"><div class="stackv"><div class="story-tools"><div class="filters" role="group" aria-label="Lọc mốc">${pills}</div>${search}</div>
${boxes || `<p class="muted" role="status">${v.events.length ? 'Không có mốc nào khớp bộ lọc.' : 'Chưa có lần chạy nào.'}</p>`}</div>
<div class="stackv">${box('Lần cần bạn', 'bell', youList || '<p class="muted small">Đội Agent chưa phải dừng chờ bạn lần nào.</p>', { body: 'tight', right: `<span class="chip">${you.length}</span>` })}</div></div></details>`;
  const youChips = [...new Set(you.map((e) => e.title.replace(/^Tạm dừng: /, '')))].slice(0, 6).map((t) => `<span class="chip">${esc(t)}</span>`).join('');
  const side = `${hero(v, you.length)}${youChips ? `<div class="you-chips"><span class="eyebrow">Lần cần bạn</span><div class="chips">${youChips}</div></div>` : ''}<button type="button" class="cta wide" data-action="story.export">${icon('down')}Xuất báo cáo</button>`;
  return `<section class="story story4 r3"><div class="hd"><div><h1>Story · ${esc(v.project)}</h1></div><div class="acts"><button type="button" data-action="story.replay">${icon('play')}Phát lại</button></div></div>
<div class="grid-side"><div class="stackv">${river(v)}
${chapters(v)}
<details class="box run decbox" open><summary class="bh">${icon('chev', 'chev')}<h2>Agent tự quyết thay bạn</h2><span class="r small muted">DECISIONS.md · ${v.assumptions.length} giả định</span></summary><div class="bb tight">${decisions ? `<div class="dchips">${decisions}${more}</div>` : '<p class="muted small">Chưa có giả định nào. Agent ghi vào DECISIONS.md khi tự quyết thay vì hỏi bạn.</p>'}</div></details>
${detail}</div><aside class="story-side stackv">${side}</aside></div></section>`;
}

// Màn M8 Dashboard: chỉ số thật của các dự án trên máy (không số minh họa). Chỉ import kiểu để webview không gộp zod.
import type { DashboardIssue, DashboardView } from '@aipco/contracts';
import { avatar, icon } from './art.js';
import { box, kband } from './frame.js';
import { planetMark } from './projects-view.js';
import { AGENT_NAME, esc } from './team-view.js';

const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Token gọn: 4,2 tr · 65 n · 812. */
export function tokensShort(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  if (n >= 10_000) return `${Math.round(n / 1000)} n`;
  return num(n);
}
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
const STATUS: Record<string, [string, string]> = { done: ['Xong', 'pos'], running: ['Đang chạy', 'blue'], paused: ['Tạm dừng', 'warn'], failed: ['Lỗi', 'neg'] };
const PAUSE: Record<string, string> = { review: 'chờ bạn duyệt', tickets: 'phiếu còn lại', user: 'bạn tạm dừng', ai: 'AI chưa sẵn sàng', budget: 'hết ngân sách' };
const when = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Token theo Agent: cột ngang một màu (một chuỗi số liệu, không cần chú giải), nhãn giá trị mỗi dòng, tooltip mỗi cột. */
function agentChart(v: DashboardView): string {
  if (!v.byAgent.length) return '<p class="muted small">Chưa có lời gọi AI nào.</p>';
  const max = Math.max(1, ...v.byAgent.map((a) => a.tokens));
  const rows = v.byAgent
    .map((a) => {
      const name = esc(AGENT_NAME[a.agent] ?? a.agent);
      const label = `${name}: ${num(a.tokens)} token`;
      return `<li title="${label}"><span class="who2">${avatar(a.agent, 20)}<span class="ell">${name}</span></span><span class="track" role="img" aria-label="${label}"><span class="fill" data-w="${Math.max(1, Math.round((a.tokens / max) * 100))}"></span></span><span class="num">${tokensShort(a.tokens)}</span></li>`;
    })
    .join('');
  return `<ul class="hbars">${rows}</ul><p class="small muted">Build gồm các phiên Claude Code có công cụ; Agent tổng và Scaffold chạy bằng code, không dùng AI.</p>`;
}

function runsTable(v: DashboardView): string {
  if (!v.runs.length) return '<p class="muted small bb-pad">Chưa có lần chạy nào.</p>';
  // Gọn: 5 lần gần nhất, chỉ dự án, lúc chạy và kết quả; thời gian, token, lý do để trong chú thích khi rê chuột.
  const rows = v.runs.slice(0, 5)
    .map((r) => {
      const [label, tone] = STATUS[r.status] ?? [r.status, ''];
      const tip = [r.minutes === null ? '' : `${num(r.minutes)} phút`, `${tokensShort(r.tokens)} token`, r.pauseReason ? (PAUSE[r.pauseReason] ?? r.pauseReason) : ''].filter(Boolean).join(' · ');
      return `<tr title="${esc(tip)}"><th scope="row" class="ell">${esc(r.project)}</th><td class="num muted small">${when(r.startedAt)}</td><td><span class="chip ${tone}">${label}</span></td></tr>`;
    })
    .join('');
  return `<div class="table-wrap"><table class="mt runs"><thead><tr><th scope="col">Dự án</th><th scope="col" class="num">Lúc</th><th scope="col">Kết quả</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

const ACTION: Record<NonNullable<DashboardIssue['action']>, string> = { review: 'Mở để duyệt', resume: 'Chạy tiếp', build: 'Mở Tổng quan', env: 'Kiểm tra môi trường', usage: 'Xem Usage' };


const STEP_KEYS = ['analyze', 'design', 'scaffold', 'build'] as const;
const STEP_TITLE: Record<(typeof STEP_KEYS)[number], string> = { analyze: 'Phân tích', design: 'Kiến trúc', scaffold: 'Dựng khung', build: 'Build' };


/** Kết quả các lần chạy: thanh xếp chồng Xong / Tạm dừng / Lỗi / Đang chạy + lý do dừng. */
function runOutcome(v: DashboardView): string {
  const r = v.runStats;
  const total = r.done + r.paused + r.failed + r.running;
  if (!total) return '<p class="muted small">Chưa có lần chạy.</p>';
  const parts: [string, string, number][] = [['pos', 'Xong', r.done], ['warn', 'Tạm dừng', r.paused], ['neg', 'Lỗi', r.failed], ['blue', 'Đang chạy', r.running]];
  const bar = parts.filter(([, , n]) => n).map(([t, l, n]) => `<span class="st ${t}" data-w="${Math.max(2, Math.round((n / total) * 100))}" title="${l}: ${n}"></span>`).join('');
  const legend = parts.map(([t, l, n]) => `<div class="kv small"><span><i class="dot ${t}"></i> ${l}</span><b class="num">${n}</b></div>`).join('');
  const reasons = Object.entries(r.byReason).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="chip">${esc(PAUSE[k] ?? k)} · ${n}</span>`).join('');
  return `<div class="stacked" role="img" aria-label="${parts.map(([, l, n]) => `${l} ${n}`).join(', ')}">${bar}</div>${legend}${reasons ? `<p class="small muted mt8">Lý do tạm dừng</p><div class="chips">${reasons}</div>` : ''}`;
}


/* ===== M8 R3 "trạm điều khiển" (duyệt 12/12/2026): chỉ dữ liệu thật của DashboardView ===== */
const STEP_AGENT: Record<(typeof STEP_KEYS)[number], string> = { analyze: 'spec', design: 'arch', scaffold: 'scaffold', build: 'build' };
const curStep = (p: DashboardView['perProject'][number]) => STEP_KEYS.find((k) => p.steps[k] !== 'done') ?? 'build';

/** Khối "Đang chạy": dự án đang chạy (4 bước, tiến độ task, mở Đội Agent để tạm dừng/dừng); không có thì lần chạy gần nhất. */
function liveBox(v: DashboardView): string {
  const live = v.perProject.find((p) => p.lastStatus === 'running');
  const lane = (p: DashboardView['perProject'][number]) => `<ol class="lane8" aria-label="4 bước">${STEP_KEYS.map((k) => { const st = p.steps[k]; return `<li class="${st}">${avatar(STEP_AGENT[k], 28, st === 'running' ? 'work' : st === 'done' ? 'done' : 'off')}<span class="small">${STEP_TITLE[k]}</span></li>`; }).join('')}</ol>`;
  if (!live) {
    const last = v.runs[0];
    return `<section class="live8 idle"><div class="lh"><span class="eyebrow">Đang chạy</span><b>Không có lần chạy nào</b></div>${last ? `<p class="small muted">Lần gần nhất: <b>${esc(last.project)}</b> · ${when(last.startedAt)} · ${esc(STATUS[last.status]?.[0] ?? last.status)}${last.pauseReason ? ` (${esc(PAUSE[last.pauseReason] ?? last.pauseReason)})` : ''}</p>` : ''}</section>`;
  }
  const pctTask = live.tasksTotal ? Math.round((live.tasksDone / live.tasksTotal) * 100) : null;
  return `<section class="live8"><div class="lh"><span class="eyebrow">Đang chạy</span><b>${esc(live.name)}</b><span class="chip blue">${STEP_TITLE[curStep(live)]}</span></div>${lane(live)}
${pctTask === null ? '' : `<div class="pbar" role="img" aria-label="Build ${live.tasksDone}/${live.tasksTotal} task"><b data-w="${pctTask}"></b></div><p class="small muted">${live.tasksDone}/${live.tasksTotal} task · ${tokensShort(live.tokens)} token</p>`}
<div class="dock8"><button type="button" class="cta" data-screen="M3">${icon('users')}Mở Đội Agent</button><span class="small muted">Tạm dừng, dừng, xem từng Agent ở màn Đội Agent</span></div></section>`;
}

/** Ba vòng: task, G4, hạn mức tháng. */
function rings(v: DashboardView): string {
  const k = v.kpi;
  const q = v.health?.quotaPercent ?? null;
  const ring = (p: number | null, val: string, label: string, tone: string) => `<div class="rg8"><span class="ring8 ${tone}" data-p="${p ?? 0}" role="img" aria-label="${label}: ${val}"><b>${val}</b></span><span class="small muted">${label}</span></div>`;
  return `<div class="rings8">${ring(k.tasksTotal ? Math.round((k.tasksDone / k.tasksTotal) * 100) : null, k.tasksTotal ? `${k.tasksDone}/${k.tasksTotal}` : '–', 'Task', 'pos')}${ring(k.g4Total ? Math.round((k.g4Passed / k.g4Total) * 100) : null, k.g4Total ? `${k.g4Passed}/${k.g4Total}` : '–', 'Đạt G4', 'pos')}${ring(q === null ? null : Math.min(100, Math.round(q)), q === null ? '–' : `${Math.round(q)}%`, 'Hạn mức', q !== null && q >= 80 ? 'warn' : 'acc')}</div>`;
}

/** Việc cần bạn: Agent "nói" từng việc, nút đi tới chỗ sửa (như danh sách cũ). */
function asks(v: DashboardView): string {
  if (!v.issues.length) return `<p class="ok small issue-none">${icon('check')}Không có việc nào cần bạn xử lý.</p>`;
  const who: Record<string, string> = { review: 'arch', resume: 'orchestrator', build: 'build', env: 'validator', usage: 'orchestrator' };
  return `<ul class="asks8">${v.issues.map((i) => {
    const btn = !i.action ? ''
      : i.action === 'env' ? `<button type="button" class="sm" data-screen="M9">${ACTION.env}</button>`
        : i.action === 'usage' ? `<button type="button" class="sm" data-screen="M7">${ACTION.usage}</button>`
          : i.projectId ? `<button type="button" class="sm${i.action === 'review' ? ' cta' : ''}" data-project="${esc(i.projectId)}" data-act="${i.action}">${ACTION[i.action]}</button>` : '';
    return `<li class="issue" data-tone="${i.tone}">${avatar(who[i.action ?? ''] ?? 'orchestrator', 28)}<div class="bub8"><b class="small">${esc(i.title)}</b>${i.project ? ` <span class="small muted">· ${esc(i.project)}</span>` : ''}<div class="small muted">${esc(i.detail)}</div>${btn ? `<div class="mt6">${btn}</div>` : ''}</div></li>`;
  }).join('')}</ul>`;
}

/** Ô dự án: vòng 4 cung theo bước, tên, kết quả, việc tiếp. */
function projectTiles(v: DashboardView): string {
  if (!v.perProject.length) return '<p class="muted small">Chưa có dự án.</p>';
  const arc = (i: number, cls: string) => { const r = 24; const c = 28; const a0 = (i * 90 + 4) * Math.PI / 180; const a1 = (i * 90 + 86) * Math.PI / 180; const pt = (a: number) => `${(c + r * Math.sin(a)).toFixed(1)} ${(c - r * Math.cos(a)).toFixed(1)}`; return `<path class="${cls}" d="M${pt(a0)} A${r} ${r} 0 0 1 ${pt(a1)}"/>`; };
  return `<div class="ptiles8">${v.perProject.map((p) => {
    const [label, tone] = p.lastStatus ? (STATUS[p.lastStatus] ?? [p.lastStatus, '']) : ['Chưa chạy', ''];
    const next = p.lastStatus === 'paused' || p.lastStatus === 'failed' ? `<button type="button" class="sm" data-project="${esc(p.id)}" data-act="resume">${icon('play')}Chạy tiếp</button>` : `<button type="button" class="sm" data-project="${esc(p.id)}" data-act="build">Mở</button>`;
    return `<div class="pt8"><span class="ring4" role="img" aria-label="${STEP_KEYS.map((k) => `${STEP_TITLE[k]} ${p.steps[k]}`).join(', ')}"><svg viewBox="0 0 56 56" aria-hidden="true">${STEP_KEYS.map((k, i) => arc(i, `a ${p.steps[k]}`)).join('')}</svg>${planetMark(p.name, STEP_KEYS.every((k) => p.steps[k] === 'done'), 40)}</span><span class="pt8-t"><b class="ell" title="${esc(p.name)}">${esc(p.name)}</b><span class="pt8-m"><span class="chip ${tone}">${label}</span><span class="small muted num">${tokensShort(p.tokens)} token${p.g4Total ? ` · G4 ${p.g4Passed}/${p.g4Total}` : ''}</span></span></span>${next}</div>`;
  }).join('')}</div>`;
}

/** Máy: đèn trạng thái môi trường và hạn mức. */
function lights(v: DashboardView): string {
  const h = v.health;
  if (!h) return '';
  const l = (ok: boolean | null, t: string) => `<span class="light8 ${ok === null ? 'idle' : ok ? 'pos' : 'warn'}"><i></i>${t}</span>`;
  return box('Máy', 'monitor', `<div class="lights8">${l(h.envOk, h.envOk === false ? `Thiếu ${h.envMissing.length}` : 'Môi trường')}${l(h.quotaPercent === null ? null : h.quotaLevel !== 'over', h.quotaPercent === null ? 'Hạn mức chưa đặt' : `Hạn mức ${Math.round(h.quotaPercent)}%`)}</div>${h.envMissing.length ? `<p class="small muted">${h.envMissing.map(esc).join(', ')}</p>` : ''}`, { body: 'tight', right: '<button type="button" class="link small" data-screen="M9">Kiểm tra</button>' });
}

export function renderDashboard(v: DashboardView): string {
  const opts = [`<option value=""${v.selected ? '' : ' selected'}>Tất cả dự án</option>`, ...v.projects.map((p) => `<option value="${esc(p.id)}"${p.id === v.selected ? ' selected' : ''}>${esc(p.name)}</option>`)].join('');
  const picker = v.projects.length > 1 ? `<label class="picker"><span class="muted">Dự án</span><select data-dash="project">${opts}</select></label>` : '';
  const head = `<div class="hd"><div><h1>Dashboard</h1><p class="sub">Số liệu thật đo từ các lần chạy trên máy này: tiến độ, chất lượng, chi phí và việc cần bạn xử lý.</p></div><div class="acts">${picker}</div></div>`;
  const k = v.kpi;
  if (!v.runs.length && !k.tasksTotal) {
    return `<section class="dash">${head}${box('Chưa có số liệu', 'chart', `<p>Tạo dự án và chạy đội Agent: thời gian, token, task, kết quả G4 và việc cần xử lý sẽ hiện ở đây.</p><button type="button" class="cta" data-screen="M1">${icon('plus')}Dự án mới</button>`)}</section>`;
  }
  const running = v.perProject.filter((p) => p.lastStatus === 'running').length;
  const band = kband([
    ['Dự án', String(v.selected ? 1 : v.projects.length), running ? `${running} đang chạy` : `${v.runStats.done + v.runStats.paused + v.runStats.failed + v.runStats.running} lần chạy`],
    ['Task hoàn thành', k.tasksTotal ? pct(k.tasksDone, k.tasksTotal) : '–', `${k.tasksDone} / ${k.tasksTotal} task`],
    ['Đạt G4', k.g4Total ? pct(k.g4Passed, k.g4Total) : '–', k.g4Total ? `${k.g4Passed} / ${k.g4Total} phần build` : 'chưa build'],
    ['Thời gian', k.minutes === null ? '–' : `${num(k.minutes)} phút`, 'các lần chạy đã xong'],
    ['Token', tokensShort(k.tokens), k.usd === null ? 'Gói Claude' : `≈ $${k.usd.toFixed(2)}`],
    ['Cần bạn', String(k.interventions), `${k.retries} vòng tự sửa`],
  ]);
  return `<section class="dash r3">${head}
<section class="box mb">${band}</section>
<div class="grid-side"><div class="stackv">
<section class="glass8">${liveBox(v)}${rings(v)}</section>
${box('Cần bạn', 'bell', asks(v), { body: 'tight', right: `<span class="chip ${v.issues.some((i) => i.tone === 'neg') ? 'neg' : v.issues.length ? 'warn' : 'pos'}">${v.issues.length}</span>` })}
${box('Dự án', 'folder', projectTiles(v), { right: '<button type="button" class="link small" data-screen="M0">Tất cả dự án</button>' })}
${box('Các lần chạy', 'clock', runsTable(v), { body: 'flush', right: `<span class="small muted">${Math.min(5, v.runs.length)} lần gần nhất</span>` })}
</div><div class="stackv">
${box('Kết quả lần chạy', 'target', runOutcome(v))}
${box('Token theo Agent', 'users', agentChart(v), { body: 'tight' })}
${lights(v)}
</div></div>
</section>`;
}

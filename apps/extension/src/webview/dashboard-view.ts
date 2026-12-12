// Màn M8 Dashboard: chỉ số thật của các dự án trên máy (không số minh họa). Chỉ import kiểu để webview không gộp zod.
import type { DashboardIssue, DashboardView } from '@aipco/contracts';
import { icon } from './art.js';
import { box, kband } from './frame.js';
import { folderMark } from './projects-view.js';
import { AGENT_NAME, esc } from './team-view.js';

const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Token gọn: 4,2 tr · 65 n · 812. */
export function tokensShort(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  if (n >= 10_000) return `${Math.round(n / 1000)} n`;
  return num(n);
}
const STATUS: Record<string, [string, string]> = { done: ['Xong', 'pos'], running: ['Đang chạy', 'blue'], paused: ['Tạm dừng', 'warn'], failed: ['Lỗi', 'neg'] };
const PAUSE: Record<string, string> = { review: 'chờ bạn duyệt', tickets: 'phiếu còn lại', user: 'bạn tạm dừng', ai: 'AI chưa sẵn sàng', budget: 'hết ngân sách' };
const when = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

const ACTION: Record<NonNullable<DashboardIssue['action']>, string> = { review: 'Mở để duyệt', resume: 'Chạy tiếp', build: 'Mở Tổng quan', env: 'Kiểm tra môi trường', usage: 'Xem Usage' };


const STEP_KEYS = ['analyze', 'design', 'scaffold', 'build'] as const;
const STEP_TITLE: Record<(typeof STEP_KEYS)[number], string> = { analyze: 'Phân tích', design: 'Kiến trúc', scaffold: 'Dựng khung', build: 'Build' };


/* ===== M8 Bento chi phí (duyệt 12/12/2026, bản C): chỉ dữ liệu thật của DashboardView ===== */
const curStep = (p: DashboardView['perProject'][number]) => STEP_KEYS.find((k) => p.steps[k] !== 'done') ?? 'build';
const seg4 = (p: DashboardView['perProject'][number]) => `<span class="seg48" role="img" aria-label="${STEP_KEYS.map((k) => `${STEP_TITLE[k]} ${p.steps[k]}`).join(', ')}">${STEP_KEYS.map((k) => `<i class="${p.steps[k]}"></i>`).join('')}</span>`;
const usdTxt = (n: number) => `$${n.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Ô lớn: chi phí và token tháng này, cột 31 ngày (hôm nay tô đậm), thanh hạn mức. */
function moneyTile(v: DashboardView): string {
  const m = v.money;
  const k = v.kpi;
  if (!m) return `<div class="tl8 b-money"><span class="lab8">Chi phí và token</span><div class="big8">${k.usd === null ? '<span class="chip plan8">Gói Claude · không tính tiền</span>' : `<b class="usd">${usdTxt(k.usd)}</b>`}<b>${tokensShort(k.tokens)} token</b></div><p class="small muted">${k.usd === null ? 'Gói Claude không tính tiền theo lời gọi.' : 'Ước tính theo giá model, chỉ lời gọi qua API key.'}</p></div>`;
  const max = Math.max(1, ...m.days.map((d) => d.tokens));
  const bars = m.days.map((d, i) => `<i class="${i === m.days.length - 1 ? 't' : ''}" data-h="${d.tokens ? Math.max(3, Math.round((d.tokens / max) * 100)) : 0}" title="${esc(d.date.slice(8, 10))}/${esc(d.date.slice(5, 7))}: ${num(d.tokens)} token"></i>`).join('');
  const cache = m.calls ? Math.round((m.cacheHits / m.calls) * 100) : 0;
  const lim = m.limitPercent === null
    ? '<span class="small muted">Chưa đặt hạn mức tháng</span><button type="button" class="link small" data-screen="M7">Đặt hạn mức</button>'
    : `<span class="small">Hạn mức tháng</span><span class="track lim8" role="img" aria-label="Đã dùng ${Math.round(m.limitPercent)}% hạn mức"><span class="fill" data-w="${Math.min(100, Math.round(m.limitPercent))}"></span></span><b class="small">${Math.round(m.limitPercent)}%${m.limitTokens ? ` · còn ${tokensShort(Math.max(0, m.limitTokens - m.tokens))}` : ''}</b>`;
  return `<div class="tl8 b-money"><span class="lab8">Chi phí và token tháng ${esc(m.label)}</span>
<div class="big8">${m.usd === null ? '<span class="chip plan8" title="Gói Claude không tính tiền theo lời gọi">Gói Claude · không tính tiền</span>' : `<b class="usd" title="Ước tính theo giá model, chỉ lời gọi qua API key">${usdTxt(m.usd)}</b>`}<b>${tokensShort(m.tokens)} token</b><span class="small muted">vào ${tokensShort(m.tokensIn)} · ra ${tokensShort(m.tokensOut)} · cache trúng ${cache}%</span></div>
<div class="days8" role="img" aria-label="Token 31 ngày gần nhất, hôm nay ở cuối">${bars}</div>
<div class="limrow8">${lim}</div></div>`;
}

/** Ô Đang chạy: dự án đang chạy (4 bước, task) hoặc lần chạy gần nhất. */
function liveTile(v: DashboardView): string {
  const live = v.perProject.find((p) => p.lastStatus === 'running');
  if (live) {
    const pt = live.tasksTotal ? Math.round((live.tasksDone / live.tasksTotal) * 100) : 0;
    return `<div class="tl8 b-live on"><span class="lab8 run">● Đang chạy</span><div class="who8">${folderMark(live.name, 46)}<span><b class="ell" title="${esc(live.name)}">${esc(live.name)}</b><span class="small muted block">${STEP_TITLE[curStep(live)]}${live.tasksTotal ? ` · ${live.tasksDone}/${live.tasksTotal} task` : ''}</span></span></div>${seg4(live)}<span class="track" role="img" aria-label="${pt}% task"><span class="fill" data-w="${pt}"></span></span><button type="button" class="cta" data-screen="M3">${icon('users')}Mở Đội Agent</button></div>`;
  }
  const p = v.perProject[0];
  const last = v.runs[0];
  return `<div class="tl8 b-live"><span class="lab8">Đang nghỉ</span>${p ? `<div class="who8">${folderMark(p.name, 46)}<span><b class="ell" title="${esc(p.name)}">${esc(p.name)}</b><span class="small muted block">${last ? `${when(last.startedAt)} · ${esc(STATUS[last.status]?.[0] ?? last.status)}` : 'Chưa chạy'}</span></span></div>${seg4(p)}` : ''}
<span class="small muted">Không có lần chạy nào.</span><button type="button" class="cta" ${p ? `data-project="${esc(p.id)}" data-act="build"` : 'data-screen="M1"'}>${p ? 'Mở dự án' : `${icon('plus')}Dự án mới`}</button></div>`;
}

/** Ô Cần bạn: số việc, 3 việc nặng nhất với nút đi tới chỗ sửa. */
function asksTile(v: DashboardView): string {
  const n = v.issues.length;
  const btn = (i: DashboardIssue) => !i.action ? ''
    : i.action === 'env' ? `<button type="button" class="sm" data-screen="M9">${ACTION.env}</button>`
      : i.action === 'usage' ? `<button type="button" class="sm" data-screen="M7">${ACTION.usage}</button>`
        : i.projectId ? `<button type="button" class="sm" data-project="${esc(i.projectId)}" data-act="${i.action}">${ACTION[i.action]}</button>` : '';
  const rows = v.issues.slice(0, 3).map((i) => `<li class="issue" data-tone="${i.tone}"><span class="ell"><b class="small">${esc(i.title)}</b>${i.project ? `<span class="small muted block">${esc(i.project)}</span>` : ''}</span>${btn(i)}</li>`).join('');
  return `<div class="tl8 b-asks"><span class="lab8">Cần bạn</span><b class="cnt8 ${n ? 'warn' : 'pos'}">${n}</b>${n ? `<ul class="asks8">${rows}</ul>${n > 3 ? `<span class="small muted">và ${n - 3} việc nữa</span>` : ''}` : `<p class="ok small">${icon('check')}Không có việc nào cần bạn.</p>`}</div>`;
}

/** Ba ô vòng: task xong, đạt G4, lần chạy xong. */
function ringTiles(v: DashboardView): string {
  const k = v.kpi;
  const r = v.runStats;
  const runs = r.done + r.paused + r.failed + r.running;
  const ring = (a: number, b: number, label: string, sub: string, tone: string) => {
    const p = b ? Math.round((a / b) * 100) : 0;
    return `<div class="tl8 b-ring"><span class="ring8 big ${tone}" data-p="${p}" role="img" aria-label="${label}: ${b ? `${p}%` : 'chưa có'}"><b>${b ? `${p}%` : '–'}</b></span><span class="small">${label}</span><span class="small muted">${sub}</span></div>`;
  };
  return ring(k.tasksDone, k.tasksTotal, 'Task xong', `${k.tasksDone} / ${k.tasksTotal}`, 'pos')
    + ring(k.g4Passed, k.g4Total, 'Đạt G4', k.g4Total ? `${k.g4Passed} / ${k.g4Total} phần build` : 'chưa build', 'pos')
    + ring(r.done, runs, 'Lần chạy xong', `${r.done} / ${runs} · ${k.retries} vòng tự sửa`, '');
}

/** Ô Dự án (cao 2 hàng): hành tinh, tên, 4 bước, bấm để mở. */
function projectsTile(v: DashboardView): string {
  const rows = v.perProject.map((p) => {
    const [label, tone] = p.lastStatus ? (STATUS[p.lastStatus] ?? [p.lastStatus, '']) : ['Chưa chạy', ''];
    const facts = [p.tasksTotal ? `${p.tasksDone}/${p.tasksTotal} task` : '', `${tokensShort(p.tokens)} token`, p.g4Total ? `G4 ${p.g4Passed}/${p.g4Total}` : '', p.runs ? `${p.runs} lần chạy` : '', p.lastRunAt ? when(p.lastRunAt) : ''].filter(Boolean).join(' · ');
    return `<li><button type="button" class="prow8" data-project="${esc(p.id)}" data-act="${p.lastStatus === 'paused' || p.lastStatus === 'failed' ? 'resume' : 'build'}" title="${esc(`${p.name}: ${label}`)}">${folderMark(p.name, 34)}<span class="ell pname8">${esc(p.name)}</span><span class="chip ${tone}">${label}</span>${seg4(p)}<span class="small muted facts8">${facts}</span></button></li>`;
  }).join('');
  return `<div class="tl8 b-projs"><span class="lab8">Dự án · ${v.perProject.length}</span>${rows ? `<ul class="plist8">${rows}</ul>` : '<p class="muted small">Chưa có dự án.</p>'}<button type="button" class="link small" data-screen="M0">Mở quỹ đạo dự án ›</button></div>`;
}

/** Ô Token theo Agent (thanh xếp chồng 5 phần) + chi phí theo model. */
function agentsTile(v: DashboardView): string {
  const all = v.byAgent;
  const total = all.reduce((a, x) => a + x.tokens, 0);
  const top = all.slice(0, 4);
  const rest = total - top.reduce((a, x) => a + x.tokens, 0);
  const parts: [string, number][] = [...top.map((a) => [AGENT_NAME[a.agent] ?? a.agent, a.tokens] as [string, number]), ...(rest > 0 ? [['Còn lại', rest] as [string, number]] : [])];
  const bar = total ? `<div class="stack8" role="img" aria-label="${esc(parts.map(([n, t]) => `${n} ${tokensShort(t)}`).join(', '))}">${parts.map(([n, t], i) => `<i class="c${i}" data-w="${Math.max(1, Math.round((t / total) * 100))}" title="${esc(n)}: ${num(t)} token"></i>`).join('')}</div>
<ul class="leg8">${parts.map(([n, t], i) => `<li><i class="c${i}"></i><span class="ell">${esc(n)}</span><b>${tokensShort(t)}</b></li>`).join('')}</ul>` : '<p class="muted small">Chưa có lời gọi AI nào.</p>';
  const models = v.money?.byModel.length ? `<table class="mt models8"><tbody>${v.money.byModel.map((m) => `<tr><td>${esc(m.model)}</td><td class="num">${tokensShort(m.tokens)}</td><td class="num usd">${m.usd === null ? '—' : usdTxt(m.usd)}</td></tr>`).join('')}</tbody></table>` : '';
  return `<div class="tl8 b-agents"><span class="lab8">Token theo Agent</span>${bar}${models}</div>`;
}

/** Ô Các lần chạy: 5 lần gần nhất, gọn; đèn máy ở đáy. */
function runsTile(v: DashboardView): string {
  const rows = v.runs.slice(0, 5).map((r) => {
    const [label, tone] = STATUS[r.status] ?? [r.status, ''];
    const tip = [when(r.startedAt), r.minutes === null ? '' : `${num(r.minutes)} phút`, `${tokensShort(r.tokens)} token`, r.pauseReason ? (PAUSE[r.pauseReason] ?? r.pauseReason) : ''].filter(Boolean).join(' · ');
    return `<li title="${esc(tip)}"><span class="ell">${esc(r.project)}</span><span class="chip ${tone}">${label}</span></li>`;
  }).join('');
  const h = v.health;
  const light = (ok: boolean | null, t: string) => `<span class="light8 ${ok === null ? 'idle' : ok ? 'pos' : 'warn'}"><i></i>${t}</span>`;
  const lights = h ? `<div class="lights8">${light(h.envOk, h.envOk === false ? `Thiếu ${h.envMissing.length}` : 'Môi trường')}${light(h.quotaPercent === null ? null : h.quotaLevel !== 'over', h.quotaPercent === null ? 'Hạn mức' : `Hạn mức ${Math.round(h.quotaPercent)}%`)}</div>` : '';
  return `<div class="tl8 b-runs"><span class="lab8">Các lần chạy</span>${rows ? `<ul class="rlist8">${rows}</ul>` : '<p class="muted small">Chưa có lần chạy.</p>'}${lights}</div>`;
}

/** Dải chỉ số tổng ở đầu trang: dự án, task, G4, thời gian, token, chi phí, cần bạn. */
function kpis(v: DashboardView): string {
  const k = v.kpi;
  const running = v.perProject.filter((p) => p.lastStatus === 'running').length;
  const builtN = v.perProject.filter((p) => STEP_KEYS.every((s) => p.steps[s] === 'done')).length;
  const runs = v.runStats.done + v.runStats.paused + v.runStats.failed + v.runStats.running;
  const usd = v.money?.usd ?? k.usd;
  return `<section class="box mb kpi8">${kband([
    ['Dự án', String(v.selected ? 1 : v.projects.length), running ? `${running} đang chạy · ${builtN} xong 4 bước` : `${builtN} xong 4 bước`],
    ['Lần chạy', String(runs), `${v.runStats.done} xong · ${v.runStats.paused} tạm dừng · ${v.runStats.failed} lỗi`],
    ['Task', k.tasksTotal ? `${k.tasksDone}/${k.tasksTotal}` : '–', k.tasksTotal ? `${Math.round((k.tasksDone / k.tasksTotal) * 100)}% hoàn thành` : 'chưa có khung'],
    ['Đạt G4', k.g4Total ? `${k.g4Passed}/${k.g4Total}` : '–', k.g4Total ? `${k.retries} vòng tự sửa` : 'chưa build'],
    ['Thời gian chạy', k.minutes === null ? '–' : k.minutes >= 60 ? `${Math.floor(k.minutes / 60)} giờ ${Math.round(k.minutes % 60)}′` : `${num(k.minutes)} phút`, runs ? `TB ${num((k.minutes ?? 0) / Math.max(1, v.runStats.done + v.runStats.failed))} phút / lần` : ''],
    ['Token', tokensShort(k.tokens), 'mọi lần chạy'],
    ['Chi phí', usd === null ? 'Gói Claude' : usdTxt(usd), usd === null ? 'không tính tiền theo lời gọi' : 'ước tính qua API key'],
    ['Cần bạn', String(v.issues.length), `${k.interventions} lần đã dừng chờ bạn`],
  ])}</section>`;
}

export function renderDashboard(v: DashboardView): string {
  const opts = [`<option value=""${v.selected ? '' : ' selected'}>Tất cả dự án</option>`, ...v.projects.map((p) => `<option value="${esc(p.id)}"${p.id === v.selected ? ' selected' : ''}>${esc(p.name)}</option>`)].join('');
  const picker = v.projects.length > 1 ? `<label class="picker"><span class="muted">Dự án</span><select data-dash="project">${opts}</select></label>` : '';
  const head = `<div class="hd"><div><h1>Dashboard</h1><p class="sub">${v.money ? `Tháng ${esc(v.money.label)} · ` : ''}${v.selected ? '1 dự án' : `${v.projects.length} dự án`} · số đo thật từ các lần chạy trên máy này</p></div><div class="acts">${picker}</div></div>`;
  const k = v.kpi;
  if (!v.runs.length && !k.tasksTotal) {
    return `<section class="dash">${head}${box('Chưa có số liệu', 'chart', `<p>Tạo dự án và chạy đội Agent: chi phí, token, task, kết quả G4 và việc cần xử lý sẽ hiện ở đây.</p><button type="button" class="cta" data-screen="M1">${icon('plus')}Dự án mới</button>`)}</section>`;
  }
  return `<section class="dash r3">${head}
${kpis(v)}<div class="bento8">${moneyTile(v)}${liveTile(v)}${asksTile(v)}${ringTiles(v)}${projectsTile(v)}${agentsTile(v)}${runsTile(v)}</div>
</section>`;
}

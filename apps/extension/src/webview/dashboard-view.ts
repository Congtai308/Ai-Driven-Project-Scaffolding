// Màn M8 Dashboard: chỉ số thật của các dự án trên máy (không số minh họa). Chỉ import kiểu để webview không gộp zod.
import { freshTokens, paidUsd, type DashboardIssue, type DashboardView } from '@aipco/contracts';
import { icon } from './art.js';
import { box, kband } from './frame.js';
import { folderMark } from './projects-view.js';
import { esc } from './team-view.js';

const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Token gọn: 4,2 tr · 65 n · 812. */
export function tokensShort(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  if (n >= 10_000) return `${Math.round(n / 1000)} n`;
  return num(n);
}
const STATUS: Record<string, [string, string]> = { done: ['Xong', 'pos'], running: ['Đang chạy', 'blue'], paused: ['Tạm dừng', 'warn'], failed: ['Lỗi', 'neg'] };
const PAUSE: Record<string, string> = { review: 'chờ bạn duyệt', tickets: 'phiếu còn lại', user: 'bạn tạm dừng', ai: 'AI chưa sẵn sàng', budget: 'hết ngân sách', env: 'máy chưa sẵn sàng', fix: 'cần bạn xem lỗi' };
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
/** Tiền quy đổi ra VNĐ, làm tròn tới 500 đ: 1.235.000 đ. */
const vnd = (usd: number, rate: number) => `${num(Math.round((usd * rate) / 500) * 500)} đ`;
const rateOf = (v: DashboardView) => v.vndPerUsd ?? 26_000;
/**
 * Tiền theo chế độ AI đang dùng (S2-89): gói Claude (v.plan có) thì tiền gói = token chưa cache × giá gói ÷ sức chứa gói;
 * API key thì giá API. Mỗi chế độ chỉ hiện tiền của chế độ đó.
 */
const moneyOf = (v: DashboardView, apiUsd: number, freshTokens: number) =>
  vnd(v.plan ? (freshTokens * v.plan.usdPerMonth) / v.plan.tokensPerMonth : apiUsd, rateOf(v));
/** Token và tiền của một lần chạy không lỗi (L-50); tổng thật xem ở M3. */
const costFacts = (v: DashboardView, p: DashboardView['perProject'][number]): string[] => {
  const c = p.cost;
  if (!c?.total.calls) return [`${tokensShort(p.tokens)} token`, (v.plan ? p.freshTokens : p.valueUsd) ? `≈ ${moneyOf(v, p.valueUsd ?? 0, p.freshTokens ?? 0)}` : ''];
  const m = (x: typeof c.total) => `≈ ${vnd(paidUsd(x, v.plan, c.quota), rateOf(v))}`;
  return [`chạy không lỗi ${tokensShort(freshTokens(c.clean))} token ${m(c.clean)}`];
};
const planShare = (p: NonNullable<DashboardView['plan']>) => p.monthTokens / p.tokensPerMonth;
const planPct = (p: NonNullable<DashboardView['plan']>) => `${Math.round(planShare(p) * 1000) / 10}%`.replace('.', ',');
const planChip = (v: DashboardView) => (v.plan ? `<span class="chip plan8" title="Gói Claude ${usdTxt(v.plan.usdPerMonth)}/tháng, sức chứa ước tính ${tokensShort(v.plan.tokensPerMonth)} token chưa cache/tháng (Settings aipso.cost.planUsdPerMonth, aipso.cost.planTokensPerMonth)">Gói đã dùng ${planPct(v.plan)} ≈ ${vnd(v.plan.usdPerMonth * planShare(v.plan), rateOf(v))}</span>` : '');
const VALUE_TIP = 'Quy đổi token theo giá API của model (cả khi dùng gói Claude), cache đọc tính 1/10 giá; tỉ giá ở Settings aipso.cost.vndPerUsd';

/** Dự báo tháng theo nhịp trung bình từ đầu tháng tới hôm nay (ngày cuối của money.days là hôm nay). */
function forecast(m: NonNullable<DashboardView['money']>) {
  const last = m.days[m.days.length - 1]?.date ?? '2000-01-01';
  const [y, mo, d] = last.split('-').map(Number) as [number, number, number];
  const inMonth = new Date(y, mo, 0).getDate();
  const avg = m.tokens / Math.max(1, d);
  const tokens = Math.round(avg * inMonth);
  const usd = m.usd === null ? null : (m.usd / Math.max(1, d)) * inMonth;
  let runOut: string | null = null;
  if (m.limitTokens > 0 && avg > 0) {
    const day = d + Math.ceil(Math.max(0, m.limitTokens - m.tokens) / avg);
    runOut = m.tokens >= m.limitTokens ? 'đã hết' : day <= inMonth ? `hết ~${String(day).padStart(2, '0')}/${String(mo).padStart(2, '0')}` : 'đủ tới cuối tháng';
  }
  return { d, inMonth, avg, tokens, usd, runOut, mo };
}

/** Ô lớn: chi phí và token tháng, đường token theo ngày của tháng + nét đứt dự báo tới cuối tháng, thanh hạn mức. */
function moneyTile(v: DashboardView): string {
  const m = v.money;
  const k = v.kpi;
  if (!m) return `<div class="tl8 b-money"><span class="lab8">Chi phí và token</span><div class="big8">${v.plan ? `<b class="usd">${moneyOf(v, 0, k.freshTokens ?? 0)}</b>` : k.usd === null ? '<span class="chip plan8">Gói Claude · không tính tiền</span>' : `<b class="usd">${usdTxt(k.usd)}</b>`}<b>${tokensShort(k.tokens)} token</b>${v.plan ? '<span class="small muted">theo gói Claude</span>' : `<span class="small muted" title="${VALUE_TIP}">≈ ${vnd(k.valueUsd ?? 0, rateOf(v))} quy đổi</span>`}</div></div>`;
  const f = forecast(m);
  const month = m.days.slice(-f.d).map((x) => x.tokens);
  const max = Math.max(1, ...month, f.avg) * 1.12;
  const X = (i: number) => (f.inMonth > 1 ? (i / (f.inMonth - 1)) * 600 : 0);
  const Y = (t: number) => 104 - (t / max) * 94;
  const pts = month.map((t, i) => `${X(i).toFixed(1)} ${Y(t).toFixed(1)}`);
  const lastX = X(month.length - 1);
  const area = pts.length ? `<path class="ar" d="M0 110 L${pts.join(' L')} L${lastX.toFixed(1)} 110 Z"/><path class="ln" d="M${pts.join(' L')}" vector-effect="non-scaling-stroke"/>` : '';
  const fc = month.length < f.inMonth ? `<path class="fc" d="M${lastX.toFixed(1)} ${Y(month[month.length - 1] ?? 0).toFixed(1)} L${(lastX + 600 / Math.max(1, f.inMonth - 1)).toFixed(1)} ${Y(f.avg).toFixed(1)} L600 ${Y(f.avg).toFixed(1)}" vector-effect="non-scaling-stroke"/>` : '';
  const cache = m.calls ? Math.round((m.cacheHits / m.calls) * 100) : 0;
  const lim = m.limitPercent === null
    ? '<span class="small muted">Chưa đặt hạn mức tháng</span><button type="button" class="link small" data-screen="M7">Đặt hạn mức</button>'
    : `<span class="small">Hạn mức</span><span class="track lim8" role="img" aria-label="Đã dùng ${Math.round(m.limitPercent)}% hạn mức"><span class="fill" data-w="${Math.min(100, Math.round(m.limitPercent))}"></span></span><b class="small">${Math.round(m.limitPercent)}%${f.runOut ? ` · ${f.runOut}` : ''}</b>`;
  return `<div class="tl8 b-money"><span class="lab8">Chi phí và token tháng ${esc(m.label)}</span>
<div class="big8">${v.plan ? planChip(v) : m.usd === null ? '<span class="chip plan8" title="Gói Claude không tính tiền theo lời gọi">Gói Claude · không tính tiền</span>' : `<b class="usd" title="Ước tính theo giá model, chỉ lời gọi qua API key">${usdTxt(m.usd)}</b>`}<b>${tokensShort(m.tokens)} token</b>${v.plan ? '' : `<span class="chip val8" title="${VALUE_TIP}">≈ ${vnd(m.valueUsd ?? 0, rateOf(v))} quy đổi</span>`}<span class="small muted">dự báo cuối tháng ${f.usd === null ? '' : `${usdTxt(f.usd)} · `}${tokensShort(f.tokens)} token · cache trúng ${cache}%</span></div>
<svg class="area8" viewBox="0 0 600 110" preserveAspectRatio="none" role="img" aria-label="Token theo ngày trong tháng, nét đứt là dự báo tới cuối tháng">${area}${fc}</svg>
<div class="limrow8">${lim}</div></div>`;
}

/** Mở dự án: đang dở (chưa xong khung, tạm dừng, lỗi, đang chạy) thì vào thẳng Đội Agent (M3), xong rồi thì Tổng quan (M4). */
const openAct = (p: DashboardView['perProject'][number]) =>
  p.steps.scaffold === 'done' && p.lastStatus !== 'paused' && p.lastStatus !== 'failed' && p.lastStatus !== 'running' ? 'build' : 'review';

/** Ô Đang chạy: dự án đang chạy (4 bước, task) hoặc lần chạy gần nhất. */
function liveTile(v: DashboardView): string {
  const live = v.perProject.find((p) => p.lastStatus === 'running');
  if (live) {
    const pt = live.tasksTotal ? Math.round((live.tasksDone / live.tasksTotal) * 100) : 0;
    return `<div class="tl8 b-live on"><span class="lab8 run">● Đang chạy</span><div class="who8">${folderMark(live.name, 46)}<span><b class="ell" title="${esc(live.name)}">${esc(live.name)}</b><span class="small muted block">${STEP_TITLE[curStep(live)]}${live.tasksTotal ? ` · ${live.tasksDone}/${live.tasksTotal} task` : ''}${live.g4Total ? ` · G4 ${live.g4Passed}/${live.g4Total}` : ''}</span></span></div>${seg4(live)}<span class="track" role="img" aria-label="${pt}% task"><span class="fill" data-w="${pt}"></span></span><button type="button" class="cta" data-project="${esc(live.id)}" data-act="review">${icon('users')}Mở trạm theo dõi</button></div>`;
  }
  const p = v.perProject[0];
  const last = v.runs[0];
  return `<div class="tl8 b-live"><span class="lab8">Đang nghỉ</span>${p ? `<div class="who8">${folderMark(p.name, 46)}<span><b class="ell" title="${esc(p.name)}">${esc(p.name)}</b><span class="small muted block">${last ? `${when(last.startedAt)} · ${esc(STATUS[last.status]?.[0] ?? last.status)}${last.pauseReason ? ` (${esc(PAUSE[last.pauseReason] ?? last.pauseReason)})` : ''}` : 'Chưa chạy'}</span></span></div>${seg4(p)}` : ''}
${last ? '' : '<span class="small muted">Chưa chạy lần nào.</span>'}<button type="button" class="cta" ${p ? `data-project="${esc(p.id)}" data-act="${openAct(p)}"` : 'data-screen="M1"'}>${p ? 'Mở dự án' : `${icon('plus')}Dự án mới`}</button></div>`;
}

/** Ô Chất lượng: điểm G1 trung bình, G3 đạt ngay lần đầu, G4; vòng tự sửa và lần dừng chờ bạn. */
function qualityTile(v: DashboardView): string {
  const q = v.quality ?? { g1Avg: null, g3FirstPass: 0, g3Total: 0 };
  const k = v.kpi;
  // Đạt ngưỡng thì xanh: G1 từ 85 điểm (ngưỡng cổng G1), G3 và G4 từ 80%; dưới ngưỡng thì hổ phách, chưa có số thì xám.
  const tone = (p: number | null, min: number) => (p === null ? 'none' : p >= min ? 'pos' : 'warn');
  const g1 = q.g1Avg === null ? null : Math.round(q.g1Avg);
  const g3 = q.g3Total ? Math.round((q.g3FirstPass / q.g3Total) * 100) : null;
  const g4 = k.g4Total ? Math.round((k.g4Passed / k.g4Total) * 100) : null;
  const ring = (p: number | null, val: string, label: string, tone: string) => `<div class="q8"><span class="ring8 ${tone}" data-p="${p ?? 0}" role="img" aria-label="${label}: ${val}"><b>${val}</b></span><span class="small">${label}</span></div>`;
  return `<div class="tl8 b-qual"><span class="lab8">Chất lượng</span><div class="qrow8">${ring(g1, g1 === null ? '–' : String(g1), 'G1 trung bình', tone(g1, 85))}${ring(g3, q.g3Total ? `${q.g3FirstPass}/${q.g3Total}` : '–', 'G3 đạt lần đầu', tone(g3, 80))}${ring(g4, g4 === null ? '–' : `${g4}%`, 'Đạt G4', tone(g4, 80))}</div><span class="small muted">${k.retries} vòng Agent tự sửa · ${k.interventions} lần dừng chờ bạn</span></div>`;
}

/** Đường token nhỏ 14 ngày của một dự án. */
function spark(xs: number[]): string {
  if (!xs.some((x) => x > 0)) return '<span class="spark8 none small muted">chưa chạy 14 ngày</span>';
  const max = Math.max(...xs);
  const pts = xs.map((x, i) => `${((i / Math.max(1, xs.length - 1)) * 90).toFixed(1)} ${(20 - (x / max) * 18).toFixed(1)}`).join(' L');
  return `<svg class="spark8" viewBox="0 0 90 22" preserveAspectRatio="none" role="img" aria-label="Token 14 ngày"><path d="M${pts}" vector-effect="non-scaling-stroke"/></svg>`;
}

/** Ô Dự án (rộng 2 cột): thư mục, tên, đường token 14 ngày, trạng thái, 4 bước, số liệu; bấm để mở. */
function projectsTile(v: DashboardView): string {
  const rows = v.perProject.map((p) => {
    const [label, tone] = p.lastStatus ? (STATUS[p.lastStatus] ?? [p.lastStatus, '']) : ['Chưa chạy', ''];
    const facts = [p.tasksTotal ? `${p.tasksDone}/${p.tasksTotal} task` : '', ...costFacts(v, p), p.g4Total ? `G4 ${p.g4Passed}/${p.g4Total}` : '', p.runs ? `${p.runs} lần chạy` : '', p.lastRunAt ? when(p.lastRunAt) : ''].filter(Boolean).join(' · ');
    return `<li><button type="button" class="prow8" data-project="${esc(p.id)}" data-act="${openAct(p)}" title="${esc(`${p.name}: ${label}`)}">${folderMark(p.name, 36)}<span class="ell pname8">${esc(p.name)}</span>${spark(p.spark ?? [])}<span class="chip ${tone}">${label}</span>${seg4(p)}<span class="small muted facts8">${facts}</span></button></li>`;
  }).join('');
  return `<div class="tl8 b-projs"><span class="lab8">Dự án · ${v.perProject.length}</span>${rows ? `<ul class="plist8">${rows}</ul>` : '<p class="muted small">Chưa có dự án.</p>'}<button type="button" class="link small" data-screen="M0">Mở quỹ đạo dự án ›</button></div>`;
}

/** Ô Cần bạn: số việc, 3 việc nặng nhất với nút đi tới chỗ sửa; đèn máy ở đáy. */
function asksTile(v: DashboardView): string {
  const n = v.issues.length;
  const btn = (i: DashboardIssue) => !i.action ? ''
    : i.action === 'env' ? `<button type="button" class="sm" data-screen="M9">${ACTION.env}</button>`
      : i.action === 'usage' ? `<button type="button" class="sm" data-screen="M7">${ACTION.usage}</button>`
        : i.projectId ? `<button type="button" class="sm" data-project="${esc(i.projectId)}" data-act="${i.action}">${ACTION[i.action]}</button>` : '';
  const rows = v.issues.slice(0, 3).map((i) => `<li class="issue" data-tone="${i.tone}"><span class="ell"><b class="small">${esc(i.title)}</b>${i.project ? `<span class="small muted block">${esc(i.project)}</span>` : ''}</span>${btn(i)}</li>`).join('');
  const h = v.health;
  const light = (ok: boolean | null, t: string) => `<span class="light8 ${ok === null ? 'idle' : ok ? 'pos' : 'warn'}"><i></i>${t}</span>`;
  const lights = h ? `<div class="lights8">${light(h.envOk, h.envOk === false ? `Thiếu ${h.envMissing.length}` : 'Môi trường')}${light(h.quotaPercent === null ? null : h.quotaLevel !== 'over', h.quotaPercent === null ? 'Hạn mức' : `Hạn mức ${Math.round(h.quotaPercent)}%`)}</div>` : '';
  return `<div class="tl8 b-asks"><span class="lab8">Cần bạn · ${n}</span>${n ? `<ul class="asks8">${rows}</ul>${n > 3 ? `<span class="small muted">và ${n - 3} việc nữa</span>` : ''}` : `<p class="ok small">${icon('check')}Không có việc nào cần bạn.</p>`}${lights}</div>`;
}

/** Ô Nhịp chạy 14 ngày: token theo buổi sáng, chiều, tối; đậm = nhiều. */
function rhythmTile(v: DashboardView): string {
  const r = v.rhythm?.length === 3 ? v.rhythm : [[], [], []];
  const max = Math.max(1, ...r.flat());
  const lv = (x: number) => (!x ? '' : x / max > 0.66 ? 'c' : x / max > 0.33 ? 'b' : 'a');
  const NAMES = ['Sáng', 'Chiều', 'Tối'];
  const totals = r.map((row) => row.reduce((a, b) => a + b, 0));
  const top = totals.some((x) => x > 0) ? NAMES[totals.indexOf(Math.max(...totals))]!.toLowerCase() : null;
  const grid = r.map((row, i) => `<span class="small muted">${NAMES[i]}</span>${row.map((x) => `<i class="${lv(x)}" title="${NAMES[i]}: ${num(x)} token"></i>`).join('')}`).join('');
  return `<div class="tl8 b-rhythm"><span class="lab8">Nhịp chạy 14 ngày</span><div class="hm8" role="img" aria-label="Token theo buổi trong 14 ngày">${grid}</div><span class="small muted">${top ? `Chạy nhiều nhất buổi ${top}. Đậm = nhiều token.` : 'Chưa có lần chạy trong 14 ngày.'}</span></div>`;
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
    // Chế độ nào hiện tiền chế độ đó (S2-89): gói Claude thì phần gói đã dùng trong tháng; API key thì quy theo giá API.
    v.plan
      ? ['Gói Claude', vnd(v.plan.usdPerMonth * planShare(v.plan), rateOf(v)), `đã dùng ${planPct(v.plan)} gói ${usdTxt(v.plan.usdPerMonth)}/tháng · ${tokensShort(v.plan.monthTokens)} token chưa cache`]
      : ['Quy đổi tiền', vnd(k.valueUsd ?? 0, rateOf(v)), `${usdTxt(k.valueUsd ?? 0)} theo giá API · thực trả ${usd === null ? 'gói Claude' : usdTxt(usd)}`],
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
${kpis(v)}<div class="bento8 v5">${moneyTile(v)}${liveTile(v)}${qualityTile(v)}${projectsTile(v)}${asksTile(v)}${rhythmTile(v)}</div>
</section>`;
}

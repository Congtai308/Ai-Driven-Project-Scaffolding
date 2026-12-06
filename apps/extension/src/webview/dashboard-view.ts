// Màn M8 Dashboard: chỉ số thật của các dự án trên máy (không số minh họa). Chỉ import kiểu để webview không gộp zod.
import type { DashboardView } from '@aipco/contracts';
import { icon } from './art.js';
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

function tile(label: string, value: string, sub: string, ic: string): string {
  return `<div class="kpi-tile"><div class="kpi-label">${icon(ic)}${label}</div><div class="kpi-value num">${value}</div><div class="kpi-sub">${sub}</div></div>`;
}

/** Token theo Agent: cột ngang một màu (một chuỗi số liệu, không cần chú giải), nhãn giá trị mỗi dòng, tooltip mỗi cột. */
function agentChart(v: DashboardView): string {
  if (!v.byAgent.length) return '<p class="muted">Chưa có lời gọi AI nào.</p>';
  const max = Math.max(1, ...v.byAgent.map((a) => a.tokens));
  const rows = v.byAgent
    .map((a) => {
      const name = esc(AGENT_NAME[a.agent] ?? a.agent);
      const label = `${name}: ${num(a.tokens)} token`;
      return `<li title="${label}"><span class="name">${name}</span><span class="track" role="img" aria-label="${label}"><span class="fill" data-w="${Math.max(1, Math.round((a.tokens / max) * 100))}"></span></span><span class="num">${num(a.tokens)}</span></li>`;
    })
    .join('');
  return `<ul class="hbars">${rows}</ul><p class="small muted">Build gồm các phiên Claude Code có công cụ; Agent tổng và Scaffold chạy bằng code, không dùng AI.</p>`;
}

function runsTable(v: DashboardView): string {
  if (!v.runs.length) return '<p class="muted">Chưa có lần chạy nào.</p>';
  const rows = v.runs
    .map((r) => {
      const [label, tone] = STATUS[r.status] ?? [r.status, ''];
      const why = r.pauseReason ? ` <span class="muted small">${esc(PAUSE[r.pauseReason] ?? r.pauseReason)}</span>` : '';
      return `<tr><th scope="row">${esc(r.project)}</th><td class="num">${when(r.startedAt)}</td><td class="num">${r.minutes === null ? '–' : `${num(r.minutes)} phút`}</td><td class="num">${tokensShort(r.tokens)}</td><td><span class="chip ${tone}">${label}</span>${why}</td></tr>`;
    })
    .join('');
  return `<div class="table-wrap"><table class="runs"><thead><tr><th scope="col">Dự án</th><th scope="col">Bắt đầu</th><th scope="col">Thời gian</th><th scope="col">Token</th><th scope="col">Kết quả</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function renderDashboard(v: DashboardView): string {
  const opts = [`<option value=""${v.selected ? '' : ' selected'}>Tất cả dự án</option>`, ...v.projects.map((p) => `<option value="${esc(p.id)}"${p.id === v.selected ? ' selected' : ''}>${esc(p.name)}</option>`)].join('');
  const picker = v.projects.length > 1 ? `<label class="picker"><span class="muted">Dự án</span><select data-dash="project">${opts}</select></label>` : '';
  const head = `<div class="hd"><div><h1>Dashboard</h1><p class="sub">Số liệu thật đo từ các lần chạy trên máy này (.aipso/ của từng dự án).</p></div><div class="acts">${picker}</div></div>`;
  const k = v.kpi;
  if (!v.runs.length && !k.tasksTotal) {
    return `<section class="dash">${head}<div class="card empty"><p><b>Chưa có số liệu.</b> Tạo dự án và chạy đội Agent: thời gian, token, task và kết quả G4 sẽ hiện ở đây.</p><button type="button" class="cta" data-screen="M1">${icon('plus')}Dự án mới</button></div></section>`;
  }
  const tiles = [
    tile('Task hoàn thành', k.tasksTotal ? pct(k.tasksDone, k.tasksTotal) : '–', `${k.tasksDone} / ${k.tasksTotal} task trong TASKS.md`, 'check'),
    tile('Đạt G4', k.g4Total ? pct(k.g4Passed, k.g4Total) : '–', k.g4Total ? `${k.g4Passed} / ${k.g4Total} phần build` : 'Chưa build', 'shield'),
    tile('Thời gian', k.minutes === null ? '–' : `${num(k.minutes)} phút`, 'Tổng các lần chạy đã xong', 'clock'),
    tile('Token', tokensShort(k.tokens), `${num(k.tokens)} token vào + ra`, 'chart'),
    tile('Chi phí', k.usd === null ? 'Gói Claude' : `$${k.usd.toFixed(2)}`, k.usd === null ? 'Không tính tiền theo token' : 'Ước tính theo giá API', 'gauge'),
    tile('Can thiệp', String(k.interventions), `${k.retries} vòng sửa tự động`, 'users'),
  ].join('');
  return `<section class="dash">${head}
<div class="kpis">${tiles}</div>
<div class="dash-grid"><section class="card"><h2>Token theo Agent</h2>${agentChart(v)}</section>
<section class="card"><h2>Các lần chạy</h2>${runsTable(v)}</section></div>
</section>`;
}

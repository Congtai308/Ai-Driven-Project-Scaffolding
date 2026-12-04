// Màn M7 (Usage và hạn mức, UC-11). Chỉ import kiểu để webview không phải gộp zod.
import type { AiStatus, UsageReport } from '@aipco/contracts';
import { AGENT_NAME, esc } from './team-view.js';

export type UsageRange = 7 | 14 | 31;
const RANGES: [UsageRange, string][] = [[7, '7 ngày'], [14, '14 ngày'], [31, '31 ngày']];

const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const usd = (v: number | null) => (v === null ? '—' : `$${v.toFixed(2)}`);
const ddmm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** Cột token theo ngày: một chuỗi, một màu theo theme; hôm nay đậm, ngày khác nhạt; nhãn số chỉ ở hôm nay và ngày cao nhất. */
function dayChart(r: UsageReport, range: UsageRange): string {
  const days = r.days.slice(-range);
  const max = Math.max(1, ...days.map((d) => d.tokens));
  const peak = days.reduce((a, d) => (d.tokens > a.tokens ? d : a), days[0]!);
  const bars = days
    .map((d, i) => {
      const today = i === days.length - 1;
      const h = d.tokens ? Math.max(2, Math.round((d.tokens / max) * 100)) : 0;
      const label = `${ddmm(d.date)}: ${num(d.tokens)} token`;
      const show = (today || d === peak) && d.tokens > 0 ? `<span class="val">${num(d.tokens)}</span>` : '';
      return `<div class="col" title="${label}"><div class="bar${today ? ' today' : ''}" style="height:${h}%" role="img" aria-label="${label}"></div>${show}<span class="day">${ddmm(d.date)}</span></div>`;
    })
    .join('');
  return `<div class="chart days" style="--n:${days.length}">${bars}</div>`;
}

function agentBars(r: UsageReport): string {
  const max = Math.max(1, ...r.byAgent.map((a) => a.tokens));
  return r.byAgent
    .map((a) => `<li><span>${esc(AGENT_NAME[a.agent] ?? a.agent)}</span><span class="track"><span class="fill" style="width:${Math.max(1, Math.round((a.tokens / max) * 100))}%"></span></span><span class="num">${num(a.tokens)}</span></li>`)
    .join('');
}

function headline(r: UsageReport): string {
  const l = r.limit;
  const used = `Tháng ${esc(r.month.label)} đã dùng ${num(r.month.tokens)} token`;
  if (l.percent === null) return `${used} · chưa đặt hạn mức.`;
  const cap = l.monthlyTokens > 0 ? ` / ${num(l.monthlyTokens)} token bạn đặt` : ` · ${usd(r.month.usd)} / $${l.monthlyUsd} bạn đặt`;
  return `${used}${cap}. Còn ${Math.max(0, Math.round(100 - l.percent))}%.`;
}

function limitNote(r: UsageReport): string {
  const l = r.limit;
  if (l.level === 'over') {
    return `<p class="note bad" role="alert">Đã hết hạn mức tháng (${l.percent}%). ${l.onLimit === 'pause' ? 'AIPSO không cho chạy mới cho tới tháng sau hoặc khi bạn nâng hạn mức.' : 'Bạn chọn chỉ cảnh báo nên vẫn chạy được.'}</p>`;
  }
  if (l.level === 'warn') return `<p class="note" role="status">Đã dùng ${l.percent}% hạn mức tháng.</p>`;
  return '';
}

export function renderUsage(r: UsageReport, range: UsageRange, ai: Pick<AiStatus, 'mode' | 'apiKeySet'>): string {
  const l = r.limit;
  const tabs = RANGES.map(([d, t]) => `<button type="button" class="filter" data-range="${d}" aria-pressed="${d === range}">${t}</button>`).join('');
  const source = r.sources.subscription || ai.mode === 'subscription'
    ? '<p class="muted">Gói Claude không cho đọc hạn mức của gói: số liệu ở đây do AIPSO tự đo từ từng lời gọi, chi phí hiện "—" vì gói không tính tiền theo token.</p>'
    : '';
  const hasData = r.month.calls > 0 || r.days.some((d) => d.tokens > 0);
  const body = hasData
    ? `<section><div class="actions"><h2>Token theo ngày</h2><div class="filters" role="group" aria-label="Khoảng thời gian">${tabs}</div></div>${dayChart(r, range)}
<p class="muted">${num(r.month.tokensIn)} token vào · ${num(r.month.tokensOut)} token ra · cache ${r.month.cacheHits}/${r.month.calls} lời gọi${r.month.calls ? ` (${Math.round((r.month.cacheHits / r.month.calls) * 100)}%)` : ''} · chi phí ước tính ${usd(r.month.usd)}</p></section>
<div class="grid2"><section><h2>Theo model</h2><div class="scroll"><table><thead><tr><th scope="col">Model</th><th scope="col">Token</th><th scope="col">Chi phí</th></tr></thead><tbody>${r.byModel.map((m) => `<tr><td>${esc(m.model)}</td><td>${num(m.tokens)}</td><td>${usd(m.usd)}</td></tr>`).join('')}</tbody></table></div></section>
<section><h2>Theo Agent</h2><ul class="hbars">${agentBars(r)}</ul></section></div>
<section><h2>Theo dự án</h2><div class="scroll"><table><thead><tr><th scope="col">Dự án</th><th scope="col">Token</th></tr></thead><tbody>${r.byProject.map((p) => `<tr><td>${esc(p.project)}</td><td>${num(p.tokens)}</td></tr>`).join('')}</tbody></table></div></section>`
    : '<p class="muted">Chưa có lời gọi AI nào trong tháng. Số liệu sẽ hiện sau lần chạy đầu tiên hoặc sau khi bấm "Thử kết nối AI" ở M9.</p>';
  const aiCard = ai.mode === 'apiKey'
    ? `<p><b>Anthropic API key</b> · ${ai.apiKeySet ? 'đã lưu trong SecretStorage của editor' : 'chưa có key'}</p><button type="button" data-action="ai.setKey">Đặt key</button>`
    : '<p><b>Gói Claude qua Claude Code</b> · không cần API key. Hạn mức gói do Anthropic quản lý.</p>';
  return `<div class="usage">
<p class="lead">${headline(r)}</p>
${limitNote(r)}
${source}
<div class="usage-grid"><div class="usage-main">${body}</div>
<aside><section class="card"><h2>Nguồn AI</h2>${aiCard}</section>
<form class="card limits" data-form="limits"><h2>Hạn mức của bạn</h2>
<label>Token mỗi tháng (0 = không đặt)<input type="number" min="0" step="1000" name="monthlyTokens" value="${l.monthlyTokens}"></label>
<label>USD mỗi tháng (0 = không đặt)<input type="number" min="0" step="1" name="monthlyUsd" value="${l.monthlyUsd}"></label>
<label>Tối đa mỗi lần chạy (token, 0 = không giới hạn)<input type="number" min="0" step="1000" name="perRunTokens" value="${l.perRunTokens}"></label>
<label>Báo khi dùng tới (%; 0 = không báo)<input type="number" min="0" max="100" name="warnPercent" value="${l.warnPercent}"></label>
<fieldset><legend>Khi chạm hạn mức</legend>
<label><input type="radio" name="onLimit" value="pause"${l.onLimit === 'pause' ? ' checked' : ''}> Tạm dừng, không chạy mới</label>
<label><input type="radio" name="onLimit" value="warn"${l.onLimit === 'warn' ? ' checked' : ''}> Chỉ cảnh báo</label></fieldset>
<button type="button" class="primary" data-action="limits.save">Lưu hạn mức</button></form></aside></div>
</div>`;
}

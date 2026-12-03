// Khối "AI và model" trên M9 (UC-02 bước 5). Chỉ import kiểu để webview không phải gộp zod.
import type { AiStatus } from '@aipco/contracts';
import { AGENT_NAME, esc } from './team-view.js';

const PRESET: Record<AiStatus['preset'], string> = { saving: 'Tiết kiệm', balanced: 'Cân bằng', strongest: 'Mạnh nhất' };
const LEVEL: Record<AiStatus['agents'][number]['level'], [string, string]> = { ok: ['ok', 'Đạt'], warning: ['warn', 'Lưu ý'], error: ['missing', 'Lỗi'] };

const secs = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} giây`;

function probeLine(p: AiStatus['probe']): string {
  if (!p) return '<p class="muted">Chưa thử kết nối. Bấm "Thử kết nối AI" để gọi 1 lượt ngắn bằng model của Agent Trích xuất.</p>';
  if (p.state === 'running') return `<p class="muted" role="status">Đang thử kết nối bằng ${esc(p.model)}…</p>`;
  if (p.state === 'ok') {
    return `<p role="status"><span class="chip ok">Kết nối được</span> ${esc(p.model)} · ${secs(p.durationMs)} · ${p.tokensIn} token vào · ${p.tokensOut} token ra · trả lời "${esc(p.reply)}"</p>`;
  }
  return `<p role="alert"><span class="chip missing">Chưa kết nối được</span> ${esc(p.message)}</p>`;
}

export function renderAi(s: AiStatus | null): string {
  if (!s) return '<section class="ai"><h2>AI và model</h2><p class="muted">Đang đọc cấu hình AI…</p></section>';
  const source = s.mode === 'apiKey' ? `API key Anthropic · ${s.apiKeySet ? 'đã lưu key' : 'chưa có key'}` : 'Gói Claude trên máy (claude -p)';
  const rows = s.agents
    .map((a) => {
      const [cls, text] = LEVEL[a.level];
      return `<tr><th scope="row">${esc(AGENT_NAME[a.agent] ?? a.agent)}</th><td><code>${esc(a.model)}</code></td><td>${a.source === 'settings' ? 'Tự đặt' : 'Theo gói'}</td><td><span class="chip ${cls}">${text}</span></td><td class="hint">${esc(a.message ?? '')}</td></tr>`;
    })
    .join('');
  const blocked = s.errors.length
    ? `<p class="note" role="alert">Đội Agent chưa chạy được: ${s.errors.map((e) => esc(/[.!?]$/.test(e) ? e : `${e}.`)).join(' ')} Sửa trong Settings (aipso.models.*, aipso.ai.mode) rồi mở lại màn này.</p>`
    : '';
  const running = s.probe?.state === 'running';
  return `<section class="ai">
<div class="actions"><h2>AI và model</h2><button type="button" class="primary" data-action="ai.probe"${running ? ' disabled' : ''}>Thử kết nối AI</button></div>
<p>Nguồn AI: <b>${esc(source)}</b> · Gói nhanh: <b>${PRESET[s.preset]}</b></p>
${blocked}
<div class="scroll"><table><thead><tr><th scope="col">Agent</th><th scope="col">Model</th><th scope="col">Nguồn</th><th scope="col">Kiểm</th><th scope="col">Lý do</th></tr></thead><tbody>${rows}</tbody></table></div>
${probeLine(s.probe)}
</section>`;
}

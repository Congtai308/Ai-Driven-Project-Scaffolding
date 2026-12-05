// Màn M3 (Đội Agent) vẽ từ TeamSnapshot. Chỉ import kiểu để webview không phải gộp zod.
import type { GateId, PipelineStep, ProjectView, TeamSnapshot } from '@aipco/contracts';
import { renderDesignReview, renderQuality } from './result-view.js';

/** Giống STEP_LABEL trong @aipco/contracts (test kiểm). */
export const STEP_NAMES: Record<PipelineStep, string> = {
  analyze: 'Phân tích yêu cầu',
  design: 'Kiến trúc và giao diện',
  scaffold: 'Dựng khung project',
  build: 'Build đủ chức năng',
};
const STEPS: PipelineStep[] = ['analyze', 'design', 'scaffold', 'build'];
const GATES: GateId[] = ['G1', 'G2a', 'G2', 'G3', 'G4'];

export const AGENT_NAME: Record<string, string> = {
  orchestrator: 'Agent tổng', extract: 'Trích xuất', spec: 'Spec', domain: 'Mô hình nghiệp vụ', accept: 'Tiêu chí chấp nhận',
  critic: 'Phản biện', arch: 'Kiến trúc', design: 'Thiết kế module', ux: 'UX/UI', scaffold: 'Scaffold', validator: 'Validator',
  fix: 'Sửa khung', build: 'Build',
};
const TASK_STATE: Record<string, string> = { waiting: 'Chờ', running: 'Đang làm', done: 'Xong', skipped: 'Đã có, bỏ qua', retrying: 'Làm lại', failed: 'Lỗi' };
const STEP_STATE: Record<string, string> = { pending: 'chờ', running: 'đang làm', done: 'xong', paused: 'tạm dừng', failed: 'lỗi' };
const RUN_STATE: Record<TeamSnapshot['status'], string> = { idle: 'Chưa chạy', running: 'Đang chạy', paused: 'Tạm dừng', done: 'Xong', failed: 'Lỗi' };
const PAUSE: Record<string, string> = {
  user: 'Bạn đã tạm dừng',
  budget: 'Chạm ngân sách bạn đặt',
  tickets: 'Còn phiếu nghiêm trọng sau khi hết vòng sửa, cần bạn quyết: xem các phiếu Đang mở bên dưới, bấm Chạy tiếp để chấp nhận phần còn lại và đi tiếp',
  ai: 'AI chưa dùng được, làm lại cũng không khỏi',
  review: 'Chờ bạn xác nhận',
};

/** Hẹn tự chạy tiếp khi gói Claude mở lại (extension giữ hẹn, giờ hiển thị theo giờ máy). */
function autoResume(view: ProjectView | null): string {
  if (!view?.autoResumeAt) return '';
  const d = new Date(view.autoResumeAt);
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return ` <b>Tự chạy tiếp lúc ${hhmm}</b> (khi cửa sổ còn mở). <button type="button" data-action="run.cancelAutoResume">Hủy tự chạy</button>`;
}

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Số kiểu Việt Nam: 12.500 (không phụ thuộc ICU của trình duyệt). */
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const dash = (n: number) => (n ? num(n) : '–');
const secs = (ms: number) => (ms ? `${(ms / 1000).toFixed(1).replace('.', ',')} giây` : '–');

/** view: dự án thật đang chạy (điểm duyệt, điểm chất lượng); không có khi chạy thử bằng Agent giả. */
export function renderTeam(s: TeamSnapshot, view: ProjectView | null = null): string {
  const steps = STEPS.map((st) => `<li class="step ${s.steps[st]}"><b>${esc(STEP_NAMES[st])}</b> · ${esc(STEP_STATE[s.steps[st]] ?? s.steps[st])}</li>`).join('');
  const gates = GATES.map((g) => {
    const v = s.gates[g];
    const [cls, text] = v === true ? ['ok', 'đạt'] : v === false ? ['missing', 'trượt'] : ['optional', 'chưa'];
    return `<span class="chip ${cls}">${g} ${text}</span>`;
  }).join(' ');
  const rows = Object.entries(s.tasks)
    .map(([id, t]) => `<tr data-task="${esc(id)}"><th scope="row">${esc(AGENT_NAME[t.agent] ?? t.agent)}</th><td>${esc(id)}</td><td><span class="chip task-${t.state}">${esc(TASK_STATE[t.state] ?? t.state)}</span></td><td>${t.attempt || '–'}</td><td>${esc(t.level)}</td><td>${secs(t.durationMs)}</td><td>${dash(t.tokensIn)}</td><td>${dash(t.tokensOut)}</td><td>${t.calls ? `${t.cacheHits}/${t.calls}` : '–'}</td></tr>`)
    .join('');
  const tickets = s.tickets.length
    ? `<ul class="tickets">${s.tickets
        .map((t) => `<li><span>${esc(t.title)}</span> <span class="muted">gửi ${esc(AGENT_NAME[t.toAgent] ?? t.toAgent)}</span> <span class="chip ${t.status === 'closed' ? 'ok' : 'warn'}">${t.status === 'closed' ? 'Đã sửa' : 'Đang mở'}</span></li>`)
        .join('')}</ul>`
    : '<p class="muted">Chưa có phiếu.</p>';
  const detail = s.pauseDetail ? `: ${esc(s.pauseDetail)}` : '';
  const waitM2 = s.status === 'paused' && s.pauseReason === 'review' && s.pauseScreen === 'M2';
  const waitM11 = s.status === 'paused' && s.pauseReason === 'review' && s.pauseScreen === 'M11';
  const waitDesign = s.status === 'paused' && s.pauseReason === 'review' && s.pauseScreen === 'M3' && !!view?.architecture;
  const pause = s.status === 'paused' && s.pauseReason && !waitDesign
    ? `<p class="note" role="status">${esc(PAUSE[s.pauseReason] ?? s.pauseReason)}${detail}${autoResume(view)}${waitM2 ? ' <button type="button" class="primary" data-screen="M2">Mở Chức năng &amp; hỏi lại</button>' : ''}${waitM11 ? ' <button type="button" class="primary" data-screen="M11">Mở Duyệt giao diện</button>' : ''}</p>`
    : '';
  const next = [
    waitDesign && view ? renderDesignReview(view) : '',
    s.status === 'done' && view?.scaffold ? '<p class="note ok" role="status">Đã dựng xong khung project. <button type="button" class="primary" data-screen="M4">Xem kết quả</button></p>' : '',
  ].join('');
  const quality = view?.review ? renderQuality(view) : '';
  const usage = s.calls
    ? `<p class="usage">${num(s.tokensIn)} token vào · ${num(s.tokensOut)} token ra · cache ${s.cacheHits}/${s.calls} lời gọi (${Math.round((s.cacheHits / s.calls) * 100)}%)</p>`
    : '';
  return `<div class="team">
<div class="actions"><span class="run-state">${RUN_STATE[s.status]}</span>
<button type="button" data-action="run.demo">Chạy thử (Agent giả)</button>
<button type="button" data-action="run.pause">Tạm dừng</button>
<button type="button" data-action="run.resume">Chạy tiếp</button></div>
${pause}
${next}
${usage}
<ol class="steps">${steps}</ol>
<p class="gates">${gates}</p>
<div class="scroll"><table><thead><tr><th scope="col">Agent</th><th scope="col">Việc</th><th scope="col">Trạng thái</th><th scope="col">Lần thử</th><th scope="col">Nấc</th><th scope="col">Thời gian</th><th scope="col">Token vào</th><th scope="col">Token ra</th><th scope="col">Cache</th></tr></thead>
<tbody>${rows || '<tr><td colspan="9" class="muted">Chưa có lần chạy. Bấm "Chạy thử (Agent giả)" để xem đội Agent làm việc.</td></tr>'}</tbody></table></div>
<h2>Phiếu</h2>
${tickets}
${quality}
</div>`;
}

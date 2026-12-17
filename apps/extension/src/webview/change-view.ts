import type { ChangeRequest, ProjectView } from '@aipco/contracts';
import { icon } from './art.js';
import { box } from './frame.js';
import { esc } from './team-view.js';

const STATUS: Record<ChangeRequest['status'], [string, string]> = {
  queued: ['', 'Đang chờ'],
  running: ['warn', 'Đang chạy'],
  paused: ['blue', 'Tạm dừng'],
  done: ['pos', 'Xong'],
  failed: ['neg', 'Lỗi'],
  cancelled: ['', 'Đã hủy'],
};

function summaryOf(c: ChangeRequest): string {
  const s = c.summary;
  if (!s) return '';
  const bits = [
    s.added.length ? `thêm ${s.added.join(', ')}` : '',
    s.modified.length ? `sửa ${s.modified.join(', ')}` : '',
    s.removed.length ? `bỏ ${s.removed.join(', ')}` : '',
    s.modules.length ? `module ${s.modules.join(', ')}` : '',
    s.pages.length ? `trang ${s.pages.join(', ')}` : '',
  ].filter(Boolean);
  return bits.length ? `<div class="small muted">${esc(bits.join(' · '))}</div>` : '';
}

/**
 * Đội Agent và M4 khi đã xong 4 bước (S2-75): báo đã xong, ô gõ yêu cầu bổ sung (chỉ làm phần chênh, không làm lại cả bài)
 * và danh sách yêu cầu. Đang chạy thì không cho gửi thêm.
 */
export function renderChangeBox(v: ProjectView, running: boolean): string {
  const list = v.changes ?? [];
  if (!v.done4 && !list.length) return '';
  const rows = list
    .map((c) => {
      const [tone, label] = STATUS[c.status];
      const cancel = c.status !== 'cancelled' && !(running && c.status === 'running') ? ` <button type="button" class="sm" data-action="change.cancel" data-id="${esc(c.id)}">Hủy yêu cầu</button>` : '';
      return `<li><b>${esc(c.id)}</b> <span class="chip soft ${tone}">${label}</span>${cancel}<div>${esc(c.text)}</div>${summaryOf(c)}</li>`;
    })
    .join('');
  const form = v.done4 && !running
    ? `<label class="field"><span>Yêu cầu bổ sung</span><textarea data-change="text" rows="3" maxlength="4000" placeholder="Ví dụ: thêm bình luận có duyệt cho bài viết; trang chủ đổi khối tin nổi bật thành 3 cột"></textarea></label>
<button type="button" class="cta" data-action="change.submit">${icon('play')}Gửi yêu cầu</button>
<p class="small muted">Đội Agent chỉ làm phần thay đổi: thêm hoặc sửa chức năng, bảng, trường, module, hay một khối giao diện; không làm lại cả bài.</p>`
    : '';
  const banner = v.done4 ? '<p class="note ok" role="status">Đã xong 4 bước. Muốn thêm hoặc sửa gì thì gõ yêu cầu bổ sung bên dưới.</p>' : '';
  return box('Yêu cầu bổ sung', 'list', `${banner}${form}${rows ? `<ul class="changes">${rows}</ul>` : ''}`, { cls: 'change-box' });
}

/** M2 chế độ CR ("Có điểm duyệt"): phần AIPSO hiểu từ yêu cầu bổ sung, chờ bạn duyệt. */
export function renderChangeIntake(v: ProjectView | null): string {
  const ci = v?.changeIntake;
  if (!ci) return '';
  const i = ci.intake;
  const feats = i.features.map((f) => `<li><code>${esc(f.id)}</code> ${esc(f.name)} <span class="small muted">(${f.origin === 'cr' ? 'thêm mới' : 'sửa'}, module ${esc(f.module)})</span><div class="small">${esc(f.description)}</div></li>`).join('');
  const removed = i.removeRequirements.map((r) => `<li>Bỏ requirement ${esc(r)}</li>`).join('');
  const ui = i.uiTargets.map((t) => `<li>Trang <code>${esc(t.page)}</code>: ${t.wholePage ? 'làm lại cả trang' : `chỉ sửa khối ${t.parts.map(esc).join(', ')}`}</li>`).join('');
  const qs = i.questions.map((q) => `<li>${esc(q.question)} <span class="small muted">mặc định: ${esc(q.suggested)}</span></li>`).join('');
  const notes = i.assumptions.map((a) => `<li>${esc(a)}</li>`).join('');
  return box(`Yêu cầu bổ sung ${ci.id}`, 'list', `<p>${esc(i.summary)}</p>
${feats ? `<h3>Chức năng thêm hoặc sửa</h3><ul>${feats}</ul>` : ''}${removed ? `<ul>${removed}</ul>` : ''}
${ui ? `<h3>Giao diện</h3><ul>${ui}</ul>` : ''}${qs ? `<h3>Câu hỏi (dùng đáp án mặc định khi duyệt)</h3><ul>${qs}</ul>` : ''}${notes ? `<h3>Giả định</h3><ul>${notes}</ul>` : ''}
<button type="button" class="cta" data-action="change.approve" data-id="${esc(ci.id)}">${icon('check')}Duyệt và chạy tiếp</button>
<button type="button" data-action="change.cancel" data-id="${esc(ci.id)}">Hủy yêu cầu</button>`, { cls: 'accent' });
}

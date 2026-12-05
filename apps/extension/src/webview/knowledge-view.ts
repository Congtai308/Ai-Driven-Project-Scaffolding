// Màn M10 (Bộ tri thức) theo mockup docs/mockups/extension/M10.png. Chỉ import kiểu để webview không phải gộp zod.
import type { KnowledgeSystem } from '@aipco/contracts';
import { icon } from './art.js';
import { esc } from './team-view.js';

export interface KbViewState {
  builtIn: KnowledgeSystem[];
  mine: KnowledgeSystem[];
  /** Loại đang xem (mã). */
  selected: string | null;
  /** Bản đang sửa của loại "Của tôi" (chưa lưu). */
  draft: KnowledgeSystem | null;
  dirty: boolean;
  error: string | null;
}

const item = (k: KnowledgeSystem, on: boolean) =>
  `<li><button type="button" class="kb-item${on ? ' on' : ''}" data-select="${esc(k.id)}" aria-current="${on}"><span>${esc(k.name)}</span><span class="small muted">${k.features.length} chức năng</span></button></li>`;

function readOnly(k: KnowledgeSystem): string {
  return `<section class="card"><h3>Chức năng bắt buộc</h3><ul class="kb-chips">${k.features.map((f) => `<li class="chip line">${esc(f)}</li>`).join('')}</ul></section>
<div class="kb-two"><section class="card"><h3>Vai trò thường gặp</h3>${k.roles.map((r) => `<div class="kv"><b>${esc(r.name)}</b><span class="muted">${esc(r.does)}</span></div>`).join('') || '<p class="muted small">Chưa có vai trò.</p>'}</section>
<section class="card"><h3>Yêu cầu phi chức năng mặc định</h3>${k.nfr.map((n) => `<div class="kv"><span>${esc(n.label)}</span><b>${esc(n.value)}</b></div>`).join('') || '<p class="muted small">Chưa có yêu cầu.</p>'}</section></div>`;
}

/** Loại "Của tôi": sửa tại chỗ (tên, chức năng, vai trò, yêu cầu phi chức năng), bấm Lưu để kiểm cấu trúc và ghi. */
function editable(k: KnowledgeSystem): string {
  const features = k.features
    .map((f, i) => `<li class="chip line">${esc(f)}<button type="button" class="ic xs" data-del="features" data-i="${i}" aria-label="Bỏ chức năng ${esc(f)}">×</button></li>`)
    .join('');
  const roles = k.roles
    .map((r, i) => `<div class="kb-row"><input data-field="roles.${i}.name" value="${esc(r.name)}" maxlength="40" aria-label="Tên vai trò ${i + 1}"><input data-field="roles.${i}.does" value="${esc(r.does)}" maxlength="120" aria-label="Việc của vai trò ${i + 1}"><button type="button" class="ic sm" data-del="roles" data-i="${i}" aria-label="Bỏ vai trò ${esc(r.name)}">${icon('trash')}</button></div>`)
    .join('');
  const nfr = k.nfr
    .map((n, i) => `<div class="kb-row"><input data-field="nfr.${i}.label" value="${esc(n.label)}" maxlength="80" aria-label="Tên yêu cầu ${i + 1}"><input data-field="nfr.${i}.value" value="${esc(n.value)}" maxlength="60" aria-label="Giá trị yêu cầu ${i + 1}"><button type="button" class="ic sm" data-del="nfr" data-i="${i}" aria-label="Bỏ yêu cầu ${esc(n.label)}">${icon('trash')}</button></div>`)
    .join('');
  return `<section class="card"><h3>Chức năng bắt buộc</h3><ul class="kb-chips">${features}</ul>
<form class="kb-add" data-add="features"><label><span class="sr-only">Chức năng bắt buộc mới</span><input name="value" maxlength="80" placeholder="Thêm chức năng, ví dụ: Hẹn giờ lấy"></label><button type="submit" class="sm">${icon('plus')}Thêm</button></form></section>
<div class="kb-two"><section class="card"><h3>Vai trò thường gặp</h3>${roles}<button type="button" class="sm" data-add-row="roles">${icon('plus')}Thêm vai trò</button></section>
<section class="card"><h3>Yêu cầu phi chức năng mặc định</h3>${nfr}<button type="button" class="sm" data-add-row="nfr">${icon('plus')}Thêm yêu cầu</button></section></div>`;
}

export function renderKnowledge(v: KbViewState): string {
  const all = [...v.builtIn, ...v.mine];
  const sel = all.find((k) => k.id === v.selected) ?? v.builtIn[0] ?? null;
  const isMine = !!sel && v.mine.some((k) => k.id === sel.id);
  const k = isMine && v.draft && v.draft.id === sel!.id ? v.draft : sel;
  const left = `<div class="kb-list"><h3 class="small muted">Có sẵn</h3><ul>${v.builtIn.map((x) => item(x, x.id === sel?.id)).join('')}</ul>
<h3 class="small muted">Của tôi</h3>${v.mine.length ? `<ul>${v.mine.map((x) => item(x, x.id === sel?.id)).join('')}</ul>` : '<p class="small muted">Chưa có. Bấm Sao chép ở một loại có sẵn, hoặc Thêm loại hệ thống.</p>'}</div>`;
  const head = !k
    ? ''
    : `<div class="kb-head">${isMine ? `<label class="kb-name"><span class="sr-only">Tên loại hệ thống</span><input data-field="name" value="${esc(k.name)}" maxlength="60"></label>` : `<h2>${esc(k.name)}</h2>`}
${k.copiedFrom ? `<span class="chip soft optional">sao chép từ ${esc(k.copiedFrom)}</span>` : ''}${isMine ? '' : '<span class="chip soft optional">Có sẵn · chỉ đọc</span>'}
<span class="acts"><button type="button" class="sm" data-kb="copy">${icon('copy')}Sao chép</button>${isMine ? `<button type="button" class="sm" data-kb="remove">${icon('trash')}Xóa</button><button type="button" class="cta sm" data-kb="save"${v.dirty ? '' : ' disabled title="Chưa có thay đổi"'}>${icon('check')}Lưu</button>` : ''}</span></div>`;
  return `<section class="kb">
<div class="hd"><div><h1>Bộ tri thức</h1><p class="sub">Chức năng bắt buộc, vai trò và yêu cầu phi chức năng mặc định theo loại hệ thống. Spec Agent dùng để không bỏ sót chức năng.</p></div>
<div class="acts"><button type="button" data-kb="import">${icon('down')}Nhập</button><button type="button" data-kb="export"${v.mine.length ? '' : ' disabled title="Chưa có loại của tôi để xuất"'}>${icon('cloud')}Xuất</button><button type="button" class="cta" data-kb="add">${icon('plus')}Thêm loại hệ thống</button></div></div>
${v.error ? `<p class="error" role="alert">${esc(v.error)}</p>` : ''}
<div class="kb-cols">${left}<div>${head}${k ? (isMine ? editable(k) : readOnly(k)) : ''}
<p class="small muted">Lưu trên máy, dùng được cho mọi dự án sau. Cấu trúc được kiểm trước khi lưu. Dự án đã tạo giữ bản chép của riêng nó.</p></div></div>
</section>`;
}

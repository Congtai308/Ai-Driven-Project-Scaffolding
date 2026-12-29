// Màn M10 (Bộ tri thức) theo mockup docs/mockups/extension/M10.png. Chỉ import kiểu để webview không phải gộp zod.
import type { KnowledgeSystem } from '@aipco/contracts';
import { icon } from './art.js';
import { box, kband } from './frame.js';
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

/** Biểu tượng theo tên loại hệ thống (chọn trong bộ icon có sẵn). */
function kbIcon(k: KnowledgeSystem): string {
  const n = k.name.toLowerCase();
  if (/đồ uống|cà phê|quán/.test(n)) return 'zap';
  if (/bán|cửa hàng|shop/.test(n)) return 'coin';
  if (/lịch|khám|hẹn/.test(n)) return 'clock';
  if (/nội bộ|nhân sự/.test(n)) return 'users';
  if (/học|khóa/.test(n)) return 'files';
  if (/tin|nội dung|bài viết/.test(n)) return 'file';
  return 'box';
}

/** Thẻ một loại hệ thống trong thư viện (bản 4). */
const tile = (k: KnowledgeSystem, on: boolean, mine: boolean, i: number) =>
  `<button type="button" class="kti${on ? ' on' : ''}" data-select="${esc(k.id)}" aria-current="${on}"><span class="ico c${i % 6}">${icon(kbIcon(k))}</span><span class="own${mine ? ' me' : ''}">${mine ? 'Của tôi' : 'Có sẵn'}</span><b>${esc(k.name)}</b><span class="cn"><span><em>${k.features.length}</em> CN</span><span><em>${k.roles.length}</em> vai trò</span><span><em>${k.nfr.length}</em> NFR</span></span></button>`;

const ACCOUNT_RE = /đăng ký|đăng nhập|mật khẩu|phân quyền|nhật ký/i;
const ADMIN_RE = /quản lý|doanh thu|thống kê|báo cáo|duyệt|xác nhận|nhân viên|báo pha|ca làm|tồn kho|hết món|lên lịch đăng|chấm điểm|bán chạy/i;
/** Nhóm chức năng (bản 4) theo từ khóa: Người dùng, Quản trị, Tài khoản. Không đổi cấu trúc file bộ tri thức. */
export function featureGroups(features: string[]): [string, string[]][] {
  const acc = features.filter((f) => ACCOUNT_RE.test(f));
  const admin = features.filter((f) => !ACCOUNT_RE.test(f) && ADMIN_RE.test(f));
  const user = features.filter((f) => !acc.includes(f) && !admin.includes(f));
  return ([['Người dùng', user], ['Quản trị', admin], ['Tài khoản', acc]] as [string, string[]][]).filter(([, xs]) => xs.length);
}


/** Chức năng bắt buộc: lưới có số thứ tự; loại của tôi có nút bỏ từng chức năng. */
function featureGrid(k: KnowledgeSystem, mine: boolean): string {
  return `<ol class="kb-feats">${k.features
    .map((f, i) => `<li><span class="n num">${String(i + 1).padStart(2, '0')}</span><span class="f">${esc(f)}</span>${mine ? `<button type="button" class="ic xs" data-del="features" data-i="${i}" aria-label="Bỏ chức năng ${esc(f)}">×</button>` : ''}</li>`)
    .join('')}</ol>`;
}

function readOnly(k: KnowledgeSystem): string {
  const groups = featureGroups(k.features).map(([g, xs]) => `<div class="kgrp"><h4>${g} <span>${xs.length}</span></h4><div class="chips">${xs.map((f) => `<span class="chip line">${esc(f)}</span>`).join('')}</div></div>`).join('');
  const roleTiles = k.roles.length ? `<div class="roles">${k.roles.map((r, i) => `<div class="role"><span class="rv c${i % 6}">${esc(r.name.charAt(0).toUpperCase())}</span><span><b>${esc(r.name)}</b><span class="small muted block">${esc(r.does)}</span></span></div>`).join('')}</div>` : '<p class="muted small">Chưa có vai trò.</p>';
  const nfrTiles = k.nfr.length ? `<div class="nfrs">${k.nfr.map((n) => `<div class="nfrt"><b>${esc(n.value)}</b><span class="small muted">${esc(n.label)}</span></div>`).join('')}</div>` : '<p class="muted small">Chưa có yêu cầu.</p>';
  return `${box('Chức năng bắt buộc', 'check', `<div class="kgrps">${groups}</div>`, { right: `<span class="small muted">Spec Agent luôn đưa vào đề xuất</span>` })}
<div class="grid-2">${box('Vai trò thường gặp', 'users', roleTiles)}${box('Yêu cầu phi chức năng mặc định', 'shield', nfrTiles)}</div>`;
}


/** Loại "Của tôi": sửa tại chỗ (tên, chức năng, vai trò, yêu cầu phi chức năng), bấm Lưu để kiểm cấu trúc và ghi. */
function editable(k: KnowledgeSystem): string {
  const roles = k.roles
    .map((r, i) => `<div class="kb-row"><input data-field="roles.${i}.name" value="${esc(r.name)}" maxlength="40" aria-label="Tên vai trò ${i + 1}"><input data-field="roles.${i}.does" value="${esc(r.does)}" maxlength="120" aria-label="Việc của vai trò ${i + 1}"><button type="button" class="ic sm" data-del="roles" data-i="${i}" aria-label="Bỏ vai trò ${esc(r.name)}">${icon('trash')}</button></div>`)
    .join('');
  const nfr = k.nfr
    .map((n, i) => `<div class="kb-row"><input data-field="nfr.${i}.label" value="${esc(n.label)}" maxlength="80" aria-label="Tên yêu cầu ${i + 1}"><input data-field="nfr.${i}.value" value="${esc(n.value)}" maxlength="60" aria-label="Giá trị yêu cầu ${i + 1}"><button type="button" class="ic sm" data-del="nfr" data-i="${i}" aria-label="Bỏ yêu cầu ${esc(n.label)}">${icon('trash')}</button></div>`)
    .join('');
  return `${box('Chức năng bắt buộc', 'check', `${featureGrid(k, true)}
<form class="kb-add" data-add="features"><label><span class="sr-only">Chức năng bắt buộc mới</span><input name="value" maxlength="80" placeholder="Thêm chức năng, ví dụ: Hẹn giờ lấy"></label><button type="submit" class="sm">${icon('plus')}Thêm</button></form>`, { right: `<span class="small muted">${k.features.length} / 60</span>` })}
<div class="grid-2">${box('Vai trò thường gặp', 'users', `<div class="kb-row head small muted"><span>Vai trò</span><span>Làm gì</span><span></span></div>${roles}<button type="button" class="sm" data-add-row="roles">${icon('plus')}Thêm vai trò</button>`, { right: `<span class="small muted">${k.roles.length} / 12</span>` })}
${box('Yêu cầu phi chức năng mặc định', 'shield', `<div class="kb-row head small muted"><span>Yêu cầu</span><span>Mặc định</span><span></span></div>${nfr}<button type="button" class="sm" data-add-row="nfr">${icon('plus')}Thêm yêu cầu</button>`, { right: `<span class="small muted">${k.nfr.length} / 20</span>` })}</div>`;
}

export function renderKnowledge(v: KbViewState): string {
  const all = [...v.builtIn, ...v.mine];
  const sel = all.find((k) => k.id === v.selected) ?? v.builtIn[0] ?? null;
  const isMine = !!sel && v.mine.some((k) => k.id === sel.id);
  const k = isMine && v.draft && v.draft.id === sel!.id ? v.draft : sel;
  const srs = box('Prompt viết SRS', 'file', `<p class="small">Dán vào Claude hoặc ChatGPT, điền ý tưởng, AI viết ra file SRS đúng chuẩn để đưa vào AIPSO.</p><div class="acts"><button type="button" class="cta sm" data-kb="srsCopy">${icon('copy')}Chép prompt</button><button type="button" class="sm" data-kb="srsOpen">${icon('file')}Mở xem</button></div>`);
  const how = box('Spec Agent dùng thế nào', 'help', '<p class="small">Chọn loại hệ thống ở Dự án mới (đầu vào "Bộ tri thức"). Spec Agent đưa chức năng bắt buộc vào đề xuất, dùng vai trò và yêu cầu phi chức năng làm mặc định khi đề không nói. Dự án đã tạo giữ bản chép riêng.</p>');
  const head = !k
    ? ''
    : `<section class="box kb-head-box"><div class="kb-head">${isMine ? `<label class="kb-name"><span class="sr-only">Tên loại hệ thống</span><input data-field="name" value="${esc(k.name)}" maxlength="60"></label>` : `<h2>${esc(k.name)}</h2>`}
${k.copiedFrom ? `<span class="chip">sao chép từ ${esc(k.copiedFrom)}</span>` : ''}${isMine ? '<span class="chip blue">Của tôi · sửa được</span>' : `<span class="chip lock-c">${icon('lock')}Có sẵn · chỉ đọc</span>`}
<span class="acts"><button type="button" class="cta sm" data-kb="use">${icon('plus')}Dùng cho dự án mới</button><button type="button" class="sm" data-kb="copy">${icon('copy')}Sao chép</button>${isMine ? `<button type="button" class="sm danger" data-kb="remove">${icon('trash')}Xóa</button><button type="button" class="cta sm" data-kb="save"${v.dirty ? '' : ' disabled title="Chưa có thay đổi"'}>${icon('check')}Lưu</button>` : ''}</span></div>
${kband([['Chức năng bắt buộc', String(k.features.length)], ['Vai trò', String(k.roles.length)], ['Yêu cầu phi chức năng', String(k.nfr.length)]])}</section>`;
  return `<section class="kb">
<div class="hd"><div><h1>Bộ tri thức</h1></div>
<div class="acts"><button type="button" data-kb="import">${icon('down')}Nhập</button><button type="button" data-kb="export"${v.mine.length ? '' : ' disabled title="Chưa có loại của tôi để xuất"'}>${icon('upload')}Xuất</button><button type="button" class="cta" data-kb="add">${icon('plus')}Thêm loại hệ thống</button></div></div>
${v.error ? `<p class="error" role="alert">${esc(v.error)}</p>` : ''}
<div class="kt">${v.builtIn.map((x, i) => tile(x, x.id === sel?.id, false, i)).join('')}${v.mine.map((x, i) => tile(x, x.id === sel?.id, true, i + v.builtIn.length)).join('')}<button type="button" class="kti add" data-kb="add">${icon('plus')}<b>Thêm loại hệ thống</b><span class="small muted">trống hoặc sao chép từ loại có sẵn</span></button></div>
${v.mine.length ? '' : '<p class="small muted kb-empty">Chưa có. Bấm Sao chép ở một loại có sẵn, hoặc Thêm loại hệ thống.</p>'}
<div class="stackv kb-detail">${head}${k ? (isMine ? editable(k) : readOnly(k)) : ''}
${srs}${how}
<p class="small muted">Lưu trên máy (globalStorage), dùng được cho mọi dự án sau. Cấu trúc được kiểm trước khi lưu.</p></div>
</section>`;
}

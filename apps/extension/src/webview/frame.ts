// Khung v2 (mockup docs/mockups/extension/mockup-v2.html): mọi thành phần nằm trong .box có đầu thẻ (icon + tiêu đề + phần phải)
// và đường kẻ; dải KPI trong một .box. Chỉ dựng chuỗi HTML, nội dung người dùng phải esc() trước khi đưa vào.
import { icon } from './art.js';
import { PX_FOR, px } from './pixel-icons.js';

export interface BoxOpts {
  /** Phần bên phải đầu thẻ (chip, nút, liên kết). */
  right?: string;
  /** Lớp thêm cho .box (vd. accent cho việc chính). */
  cls?: string;
  /** Lớp thêm cho thân thẻ (flush: bỏ đệm cho bảng sát viền). */
  body?: string;
  /** Nội dung ngay dưới thân thẻ, có đường kẻ trên (ghi chú cuối thẻ). */
  foot?: string;
  /** Mức tiêu đề (mặc định h2). */
  level?: 2 | 3;
}

/** Icon đầu thẻ: icon pixel art cùng nghĩa (giao diện R3), không có thì icon nét. */
const headIcon = (ic: string) => (PX_FOR[ic] ? px(PX_FOR[ic], 24) : icon(ic));

/** Thẻ có khung: đầu thẻ icon + tiêu đề (h2, cho trình đọc màn hình) + phần phải, thân thẻ. */
export function box(title: string, ic: string, body: string, o: BoxOpts = {}): string {
  const h = `h${o.level ?? 2}`;
  return `<section class="box${o.cls ? ` ${o.cls}` : ''}"><div class="bh">${ic ? headIcon(ic) : ''}<${h}>${title}</${h}>${o.right ? `<span class="r">${o.right}</span>` : ''}</div><div class="bb${o.body ? ` ${o.body}` : ''}">${body}</div>${o.foot ? `<div class="bfoot">${o.foot}</div>` : ''}</section>`;
}

/** Dải KPI: [nhãn, giá trị, dòng phụ?]. Giá trị đã định dạng sẵn. */
export function kband(items: [string, string, string?][]): string {
  return `<dl class="kband" data-n="${items.length}">${items.map(([l, v, s]) => `<div class="kb-i"><dt>${l}</dt><dd class="v num">${v}</dd>${s ? `<dd class="s">${s}</dd>` : ''}</div>`).join('')}</dl>`;
}

/** Nhóm nút chọn một (segmented control) có aria-pressed. */
export function seg(name: string, opts: [string, string][], on: string, attrs = ''): string {
  return `<span class="seg2" role="group" aria-label="${name}">${opts.map(([v, l]) => `<button type="button" ${attrs} data-value="${v}" aria-pressed="${v === on}"${v === on ? ' class="on"' : ''}>${l}</button>`).join('')}</span>`;
}

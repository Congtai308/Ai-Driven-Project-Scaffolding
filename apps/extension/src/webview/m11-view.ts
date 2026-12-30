// Màn M11 (Duyệt giao diện, FR-69) theo mockup docs/mockups/extension/M11.png. Chỉ import kiểu để webview không phải gộp zod.
import type { PageCheck, ProjectView } from '@aipco/contracts';
import { esc } from './team-view.js';

type Ui = NonNullable<ProjectView['ui']>;
/** Mã trang Bộ nhận diện của Agent UX/UI (GUIDE_ID ở core; webview không nạp core). */
export const GUIDE_ID = 'bo-nhan-dien';

/** Ô màu bằng SVG fill (CSP của webview cấm style=). */
const swatches = (colors: Record<string, string>) =>
  ['ground', 'text', 'accent', 'surface', 'border']
    .map((k) => colors[k])
    .filter((c): c is string => !!c && /^#[0-9a-f]{3,8}$/i.test(c))
    .slice(0, 4)
    .map((c) => `<svg class="swatch" width="28" height="18" viewBox="0 0 28 18" aria-hidden="true"><rect width="28" height="18" rx="3" fill="${c}" stroke="#d4d2ce"/></svg>`)
    .join('');

/**
 * Thẻ các hướng. "Xem" chỉ đổi ảnh ngay trong webview (không chạy Agent); "Chọn hướng này" mới ghi lựa chọn và chạy tiếp.
 * chosen = lựa chọn mới nhất của người dùng (ui-choice.json), rơi về hướng đã vẽ trong ui.json.
 */
function directionCards(ui: Ui, chosen: string | null, viewing: string): string {
  return ui.directions
    .map((d) => {
      const on = d.id === viewing;
      const hasPage = ui.pages.some((p) => p.direction === d.id);
      return `<li class="dir${on ? ' on' : ''}" data-dir="${esc(d.id)}"><div class="dir-head"><b>${esc(d.name)}</b>${d.id === ui.recommended ? ' <span class="chip ok">Đề xuất</span>' : ''}${d.id === chosen ? ' <span class="chip">Đã chọn</span>' : ''}${on ? ' <span class="chip optional">Đang xem</span>' : ''}</div>
<div class="swatches">${swatches(d.tokens.colors)}</div><p class="muted">${esc(d.idea)}</p>
<div class="actions">${on || !hasPage ? '' : `<button type="button" data-preview="${esc(d.id)}">Xem</button>`}${chosen === d.id ? '' : `<button type="button" data-action="ui.choose" data-direction="${esc(d.id)}">Chọn hướng này</button>`}</div></li>`;
    })
    .join('');
}

const COLOR_NAMES: [string, string][] = [['ground', 'Nền'], ['surface', 'Mặt thẻ'], ['text', 'Chữ'], ['muted', 'Chữ phụ'], ['accent', 'Thương hiệu'], ['accentInk', 'Chữ trên thương hiệu'], ['highlight', 'Nhấn']];

/** Giao diện theo SRS (S2-134): đổi màu tại chỗ, áp cho mockup và web build, không vẽ lại. */
function colorBox(v: ProjectView): string {
  const c = v.uiSrsColors;
  if (!c) return '';
  if (v.done4) return '<section class="card"><h3>Màu giao diện (theo SRS)</h3><p class="small muted">Web đã build: muốn đổi màu thì gửi yêu cầu ở ô bên cạnh.</p></section>';
  const inputs = COLOR_NAMES.map(([k, name]) => `<label>${name}<input type="color" name="srs-${k}" value="${esc(c.current[k] ?? '#000000')}"></label>`).join('');
  return `<section class="card"><h3>Màu giao diện (theo SRS)</h3><p class="small muted">Đổi màu rồi bấm Áp màu: mockup và web build đổi theo, không vẽ lại, không tốn token.</p>
<form class="m11-colors" data-form="ui.colors">${inputs}<button type="submit">Áp màu</button><button type="button" data-action="ui.colors.reset">Về màu trong SRS</button></form></section>`;
}

function selfCheck(c: PageCheck | undefined, score?: number, notes = ''): string {
  // Điểm chấm một lần trước lượt sửa; đã sửa theo góp ý và được giữ thì không còn là điểm của bản đang xem.
  const fixed = score !== undefined && score < 7 && notes.includes('Thẩm mỹ (') && !notes.includes('giữ bản trước');
  if (!c) return '';
  const row = (label: string, ok: boolean | null, extra = '', detail = '') => `<tr><th scope="row">${label}${detail}</th><td><span class="chip ${ok === false ? 'missing' : 'ok'}">${ok === false ? 'Chưa đạt' : 'Đạt'}</span>${extra}</td></tr>`;
  const list = (xs: string[]) => (xs.length ? `<ul class="muted">${xs.slice(0, 6).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '');
  return `<section class="card"><h3>Agent tự kiểm</h3><table class="criteria"><tbody>
${row('Tương phản và đo inspect (WCAG 2.2 AA, tràn ngang, 390–1440 px)', !c.fails.length, '', list(c.fails))}
${row('Nút chính trong màn đầu', c.primaryAboveFold !== false)}
${row('Số liệu khớp, không lỗi console', !c.consoleErrors.length, '', list(c.consoleErrors))}
${score === undefined ? '' : row(fixed ? 'Thẩm mỹ (đã sửa theo góp ý; điểm là của bản trước khi sửa)' : 'Thẩm mỹ (art director chấm trên ảnh)', fixed || score >= 7, ` <b>${score}/10</b>`)}
</tbody></table><p class="muted">Mục "Chưa đạt" chỉ là góp ý, không chặn duyệt giao diện.</p>${c.warns.length ? `<details><summary>${c.warns.length} cảnh báo</summary>${list(c.warns)}</details>` : ''}</section>`;
}

/** M11: ảnh trang đang chọn (1440 + 390), tab các trang, 3 hướng phong cách, tự kiểm, ô yêu cầu sửa, Duyệt giao diện. */
/** Yêu cầu vừa gửi giống đổi nghiệp vụ, chờ người dùng chọn mở phiếu hay chỉ sửa giao diện. */
export type M11Confirm = { text: string; term: string };

/** Hộp hỏi lại thay cho ô yêu cầu sửa (không dùng hộp thoại của trình duyệt, CSP). */
function confirmBox(c: M11Confirm): string {
  return `<div class="m11-confirm card" role="alertdialog" aria-labelledby="m11-confirm-h">
<h3 id="m11-confirm-h">Yêu cầu này đổi nghiệp vụ?</h3>
<p>"${esc(c.text)}" nhắc tới <b>${esc(c.term)}</b> của đề. Agent UX/UI chỉ sửa được mockup; muốn khung project (CSDL, API, trang) đổi theo thì phải sửa tại nguồn.</p>
<p class="muted">Mở phiếu: Spec và Mô hình nghiệp vụ cập nhật requirement, dữ liệu theo yêu cầu (khác tài liệu yêu cầu gốc), rồi Thiết kế, UX/UI, Dựng khung làm lại theo. Bạn duyệt lại ở M3 và M11.</p>
<div class="actions"><button type="button" class="primary" data-action="ui.request.business">Mở phiếu đổi nghiệp vụ</button><button type="button" data-action="ui.request.ui">Chỉ sửa giao diện</button><button type="button" data-action="ui.request.cancel">Hủy</button></div>
</div>`;
}

/** Trang của thiết kế chưa có mockup (C3): bấm "Vẽ thêm" thì Agent UX/UI chỉ vẽ trang đó, trang đã vẽ dùng lại. */
function morePages(v: ProjectView): string {
  const list = v.uiMorePages ?? [];
  // Web đã build: vẽ thêm sẽ đổi giao diện đã duyệt và kéo theo dựng lại khung; sửa giao diện lúc này là yêu cầu bổ sung.
  if (!list.length || v.done4) return '';
  return `<section class="card m11-more"><h3>Trang chưa vẽ (${list.length})</h3><p class="small muted">Dự án tạo trước bản vẽ đủ trang chỉ có sẵn các trang đại diện; trang khác Build làm theo bộ màu đã duyệt. Muốn chốt mắt trang nào thì bấm Vẽ thêm.</p><ul>${list
    .map((p) => `<li><span>${esc(p.name)} <code>${esc(p.route)}</code></span> <button type="button" class="sm" data-action="ui.addPage" data-route="${esc(p.route)}">Vẽ thêm</button></li>`)
    .join('')}</ul></section>`;
}

export function renderM11(v: ProjectView | null, tab: string | null, preview: string | null = null, confirm: M11Confirm | null = null): string {
  const ui = v?.ui;
  if (!v || !ui) return '<p class="card muted">Agent UX/UI chưa vẽ giao diện. Bấm Chạy tiếp ở màn Đội Agent; giao diện được vẽ sau khi phân tích yêu cầu qua cổng G1.</p>';
  const known = (id: string | null | undefined) => (id && ui.directions.some((d) => d.id === id) ? id : null);
  // Lựa chọn mới nhất của người dùng; khác hướng đã vẽ (ui.chosen) thì Agent UX/UI đang hoặc sẽ vẽ lại theo hướng đó.
  const chosen = known(v.uiChoice) ?? ui.chosen;
  const redrawing = !!chosen && chosen !== ui.chosen;
  const dirId = known(preview) ?? chosen ?? ui.recommended;
  const pages = ui.pages.filter((p) => p.direction === dirId);
  // Bộ nhận diện là tab đầu (S2-80) nhưng mặc định mở trang thật đầu tiên.
  const cur = pages.find((p) => p.id === tab) ?? pages.find((p) => p.id !== GUIDE_ID) ?? pages[0];
  const shot = (w: number) => {
    const path = cur?.check.shots.find((s) => s.w === w)?.path;
    const src = path ? v.uiShots?.[path] : undefined;
    if (src) return `<img src="${esc(src)}" alt="Trang ${esc(cur!.id)} ở ${w} px">`;
    // Có ảnh mà view chưa mang (tải theo nhu cầu, S2-80): webview thấy data-need-shot thì xin extension.
    return path ? `<p class="muted" data-need-shot="${esc(path)}">Đang tải ảnh ${w} px…</p>` : `<p class="muted">Chưa có ảnh ${w} px</p>`;
  };
  const status = redrawing
    ? '<span class="chip warn">Đang vẽ theo hướng đã chọn</span>'
    : v.uiApproved ? '<span class="chip ok">Đã duyệt</span>' : ui.chosen ? '<span class="chip warn">Chờ bạn duyệt</span>' : '<span class="chip warn">Chờ bạn chọn hướng</span>';
  const chosenName = ui.directions.find((d) => d.id === chosen)?.name ?? chosen;
  const redrawNote = redrawing ? `<p class="note" role="status">Agent UX/UI vẽ các trang theo hướng ${esc(chosenName ?? '')}. Xong thì màn này tự cập nhật để bạn duyệt; trong lúc chờ vẫn xem thử được các hướng.</p>` : '';
  const tabBtn = (p: (typeof pages)[number]) => `<button type="button" class="tab${p === cur ? ' on' : ''}" data-tab="${esc(p.id)}" aria-pressed="${p === cur}">${esc(p.name || p.id)}</button>`;
  // Nhiều trang (S2-82): nhóm theo khu để dễ duyệt; dữ liệu cũ không có kind thì một hàng như trước.
  const grouped = pages.some((p) => p.kind);
  const group = (label: string, xs: typeof pages) => (xs.length ? `<div class="tab-group" role="group" aria-label="${label}"><span class="tg-l">${label} · ${xs.length}</span>${xs.map(tabBtn).join('')}</div>` : '');
  const tabs = grouped
    ? [pages.filter((p) => p.id === GUIDE_ID).map(tabBtn).join(''), group('Trang web', pages.filter((p) => p.kind === 'page')), group('Quản trị', pages.filter((p) => p.kind === 'app'))].join('')
    : pages.map(tabBtn).join('');
  // R3 (duyệt 12/12/2026): giao diện chiếm phần lớn màn (máy tính + điện thoại xem trọn), phong cách ở dưới, rồi yêu cầu sửa và tự kiểm.
  return `<div class="m11 r3">
<div class="m11-head"><h2>${esc(v.name)} · Duyệt giao diện ${status}</h2>
<div class="actions"><button type="button" data-action="ui.openBrowser">Mở bằng trình duyệt</button>${!chosen && !redrawing && ui.directions.length === 1 ? `<button type="button" class="primary" data-action="ui.choose" data-direction="${esc(ui.directions[0]!.id)}">Chọn và vẽ đủ trang</button>` : ''}${ui.chosen && !redrawing && !v.uiApproved ? '<button type="button" class="primary" data-action="ui.approve">Duyệt giao diện</button>' : ''}</div></div>
${redrawNote}
<div class="tabs" role="group" aria-label="Các trang">${tabs}</div>
<div class="m11-shots stage11"><div class="desk">${shot(1440)}</div><div class="phone">${shot(390)}</div></div>
<p class="muted small">Máy tính 1440 px và điện thoại 390 px. Dữ liệu mẫu theo mô hình nghiệp vụ của đề.</p>
<section class="m11-dirs"><h3>${ui.directions.length} hướng phong cách</h3><ul class="dirs">${directionCards(ui, chosen, dirId)}</ul></section>
<div class="m11-grid2"><div class="m11-main">
<div class="note">${esc(ui.reason)}</div>
${colorBox(v)}
${confirm ? confirmBox(confirm) : v.done4
    // Web đã build: sửa giao diện là một yêu cầu bổ sung (chỉ vẽ lại khối liên quan và build lại phần đó, S2-77).
    ? `<form class="m11-request" data-form="change.submit" data-page="${esc(cur?.name ?? '')}"><label>Sửa giao diện trang ${esc(cur?.name ?? '')} (gửi thành yêu cầu bổ sung)<textarea name="ui-request" rows="3" minlength="3" maxlength="2000" placeholder="Ví dụ: nút Đặt món to hơn, khối tin nổi bật thành 3 cột"></textarea></label><button type="submit">Gửi yêu cầu</button></form>`
    : '<form class="m11-request" data-form="ui.request"><label>Yêu cầu sửa giao diện<textarea name="ui-request" rows="3" minlength="3" maxlength="2000" placeholder="Ví dụ: nút đặt món màu xanh, menu dạng danh sách"></textarea></label><button type="submit">Gửi</button></form>'}
</div>
<aside class="m11-side">${selfCheck(cur?.check, cur?.score, cur?.notes)}${morePages(v)}</aside></div></div>`;
}

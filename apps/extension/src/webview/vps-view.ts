/** Đưa web lên máy chủ thật (S2-151): ba bước cho người không rành kỹ thuật, thư mục và hai file AIPSO soạn, một nút. */
import { icon } from './art.js';
import { esc } from './team-view.js';

const ART = [
  '<rect x="34" y="12" width="92" height="26" rx="6" fill="#1d2a5a"/><rect x="34" y="43" width="92" height="26" rx="6" fill="#26367a"/><rect x="34" y="74" width="92" height="26" rx="6" fill="#1d2a5a"/><g fill="#5fe08a"><circle cx="48" cy="25" r="4"/><circle cx="48" cy="56" r="4"/><circle cx="48" cy="87" r="4"/></g><g stroke="#8fa0d8" stroke-width="4" stroke-linecap="round"><path d="M70 25h42M70 56h42M70 87h42"/></g>',
  '<rect x="12" y="14" width="136" height="84" rx="9" fill="#fff" stroke="#d9cdc0" stroke-width="2"/><path d="M12 38h136" stroke="#d9cdc0" stroke-width="2"/><rect x="40" y="20" width="98" height="13" rx="6" fill="#ffe2b0"/><text x="47" y="30" font-size="10" font-weight="700" fill="#7a3d00">tenmien.vn</text><g fill="#d9cdc0"><circle cx="22" cy="26" r="3"/><circle cx="31" cy="26" r="3"/></g><circle cx="80" cy="68" r="19" fill="none" stroke="#d9480f" stroke-width="3"/><path d="M61 68h38M80 49c11 12 11 26 0 38M80 49c-11 12-11 26 0 38" fill="none" stroke="#d9480f" stroke-width="2"/>',
  '<path d="M52 8h40l20 20v74H52z" fill="#fff" stroke="#d9cdc0" stroke-width="2"/><path d="M92 8v20h20" fill="none" stroke="#d9cdc0" stroke-width="2"/><rect x="40" y="48" width="70" height="26" rx="6" fill="#d9480f"/><text x="75" y="66" font-size="14" font-weight="800" fill="#fff" text-anchor="middle">DEPLOY</text><path d="M104 70l28 20-13 2 8 13-8 4-7-14-9 9z" fill="#1d1612" stroke="#fff" stroke-width="2"/>',
];
const STEPS = [
  ['1. Thuê VPS', 'VPS 5–12 USD/tháng', 'Chọn loại <b>Ubuntu, 2 GB</b>. Nhà cung cấp gửi bạn <b>địa chỉ IP</b> và <b>mật khẩu</b>.'],
  ['2. Mua tên miền', 'khoảng 450.000đ/năm', 'Trong trang tên miền, dán địa chỉ IP vào ô <b>bản ghi A</b>.'],
  ['3. Bấm nút Deploy', 'chờ 10 phút', 'Bấm nút <b>Deploy lên VPS</b> ở dưới, gõ IP, tên miền, mật khẩu rồi chờ.'],
];

export function renderVps(dir: string, busy: boolean): string {
  const sep = dir.includes('\\') ? '\\' : '/';
  const file = (target: string, name: string, what: string) => `<li><div><b>${name}</b><span class="small muted">${what}</span></div><button type="button" data-action="vps.open" data-target="${target}">Mở file</button></li>`;
  return `<details class="vps-how"><summary>Đưa lên máy chủ thật: cần gì, file nằm ở đâu</summary>
<div class="vps-steps">${STEPS.map(([t, price, more], i) => `<details class="vps-step" name="vps"><summary><svg viewBox="0 0 160 110" aria-hidden="true">${ART[i]}</svg><b>${t}</b><span class="small muted">${price}</span></summary><p>${more}</p></details>`).join('')}</div>
<div class="vps-files"><b>File AIPSO soạn sẵn cho bạn</b><p class="small muted">Thư mục: <code>${esc(`${dir}${sep}dua-len-mang${sep}`)}</code> <button type="button" data-action="vps.open" data-target="folder">${icon('folder')}Mở thư mục</button></p>
<ul>${file('env', 'cau-hinh.env', 'file lưu cấu hình: IP, tên miền, mật khẩu cơ sở dữ liệu đã tạo sẵn')}${file('script', 'cai-dat.sh', 'AIPSO tự chép lên máy chủ để cài, tự bật ổ khóa HTTPS')}</ul>
<div class="vps-go"><button type="button" class="dp-vps" data-action="build.deployVps"${busy ? ' disabled title="Đội Agent đang chạy, chờ xong"' : ''}>${icon('cloud')}Deploy lên VPS</button><span class="small muted">Một cửa sổ đen mở ra hỏi IP, tên miền, mật khẩu máy chủ (hỏi mật khẩu 2 lần). Gõ xong thì chờ khoảng 10 phút.</span></div></div>
<p class="small muted">Web có sẵn tài khoản mẫu: đổi mật khẩu trước khi cho người khác dùng.</p>
<details><summary>Không vào được web?</summary><p class="small">Chờ 30 phút rồi bấm Deploy lên VPS lần nữa. Vẫn lỗi thì chụp màn hình gửi người hỗ trợ.</p></details></details><!--/vps-->`;
}

// Màn Trợ giúp (M13, S2-160): cài đặt 5 bước cho người mới, rồi cách dùng, phím tắt và lỗi thường gặp. Nội dung tĩnh.
import { icon } from './art.js';
import { px } from './pixel-icons.js';

const k = (t: string) => `<b class="hp-k">${t}</b>`;
const go = (screen: string, ic: string, label: string, cls = '') => `<button type="button"${cls ? ` class="${cls}"` : ''} data-screen="${screen}">${icon(ic)}${label}</button>`;
const step = (n: number, title: string, body: string) => `<li class="box hp-step"><span class="hp-n" aria-hidden="true">${n}</span><div><h2>${title}</h2>${body}</div></li>`;
const ol = (items: string[]) => `<ol>${items.map((t) => `<li>${t}</li>`).join('')}</ol>`;
const rows = (items: [string, string][]) => `<ul class="sc-auto">${items.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul>`;
const fold = (title: string, body: string) => `<details class="sc-fold"><summary>${title}</summary>${body}</details>`;

export function renderHelp(): string {
  // [hình, giá trị nổi bật, giải thích]
  const need: [string, string, string][] = [['monitor', 'Windows 10 / 11', 'máy 64-bit'], ['folder', '5 GB trống', 'chỗ trên ổ đĩa'], ['gear', 'RAM 16 GB', 'để chạy mượt nhất'], ['rocket', 'Có Internet', 'để AI làm việc'], ['bulb', 'Claude', 'gói trả phí hoặc API key']];
  const tools: [string, string][] = [['Node.js 22', 'chạy web'], ['Git', 'lưu các phiên bản'], ['Claude Code', 'AI viết web']];
  return `<section class="hp"><div class="hd"><div><h1>Trợ giúp</h1><p class="sub">Cài một lần, theo thứ tự. Không cần biết lập trình.</p></div></div>
<ul class="hp-need">${need.map(([ic, a, b]) => `<li>${px(ic, 34)}<div><b>${a}</b><span>${b}</span></div></li>`).join('')}</ul>
<ol class="hp-steps">
${step(1, 'Cài AIPSO vào VS Code (hoặc Antigravity)', ol([`Bấm biểu tượng ${k('Extensions')} ở cột bên trái.`, `Bấm ${k('…')} ở góc trên, chọn ${k('Install from VSIX…')}`, `Chọn file ${k('aipso.vsix')} bạn được gửi.`]))}
${step(2, 'Cài 3 công cụ', `<p>Mở Kiểm tra môi trường, cái nào thiếu thì bấm ${k('Cài giúp tôi')}. Cửa sổ lệnh hiện ra, hỏi đồng ý thì gõ ${k('Y')}.</p><ul class="hp-tools">${tools.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul><p class="hp-tip">Cài xong hãy đóng hết cửa sổ VS Code rồi mở lại.</p><p>${go('M9', 'shield', 'Mở Kiểm tra môi trường', 'cta')}</p>`)}
${step(3, 'Cài Docker Desktop', `${ol([`Tải ở ${k('docker.com')} rồi mở file vừa tải, bấm đồng ý các bước.`, 'Khởi động lại máy nếu được yêu cầu.', 'Mở Docker Desktop, đợi nó báo đang chạy.'])}<p class="hp-tip">Mỗi lần AIPSO dựng hoặc làm web, Docker Desktop phải đang mở.</p>`)}
${step(4, 'Đăng nhập Claude', `<p>Ở màn Kiểm tra môi trường bấm ${k('Đăng nhập Claude')}, trình duyệt mở ra, đăng nhập rồi quay lại. Nếu dùng API key thì bấm ${k('Ctrl Shift P')} và chạy ${k('AIPSO: Đặt API key')}.</p>`)}
${step(5, 'Bấm "Kiểm tra lại"', `<p>Ở màn Kiểm tra môi trường, thấy đạt hết là xong. Giờ bạn làm web đầu tiên được rồi.</p><p>${go('M1', 'plus', 'Dự án mới', 'cta')}</p>`)}
</ol>
<h2 class="hp-after">Sau khi cài</h2>
${fold('Làm web đầu tiên', rows([['1. Đưa yêu cầu', 'Bấm Dự án mới, chọn tài liệu mô tả web bạn muốn, rồi bấm Đề xuất chức năng.'], ['2. Xem và duyệt', 'Đọc danh sách chức năng và bản vẽ giao diện, thấy đúng thì duyệt.'], ['3. Làm đủ chức năng', 'Khi khung web chạy được, bấm Build đủ chức năng ở trang dự án.'], ['4. Nhận web', 'Bấm Chạy thử để xem, Deploy để đưa cho người khác dùng.']]))}
${fold('Phím tắt', rows([['Ctrl Shift P, gõ AIPSO', 'Mở mọi lệnh của AIPSO.'], ['Ctrl Enter', 'Ở màn Dự án mới: Đề xuất chức năng.'], ['Enter hoặc dấu phẩy', 'Ở ô Skill: thêm skill vừa gõ.'], ['Phím cách', 'Ở màn Đội Agent đang chạy: tạm dừng.']]))}
${fold('Gặp lỗi thì làm gì', rows([['Máy chưa sẵn sàng', 'Mở Kiểm tra môi trường, cài cái còn thiếu, mở Docker Desktop rồi bấm Chạy tiếp.'], ['Hết hạn mức Claude', 'Đợi tới giờ mở lại rồi bấm Chạy tiếp. Phần đã xong không làm lại.'], ['Báo cổng đang bị chiếm', 'Tắt web hoặc database của dự án khác đang chạy, rồi bấm Chạy tiếp.'], ['Đội Agent báo lỗi đỏ', 'Đọc dòng giải thích và bấm Sửa lỗi ngay tại đó.']]))}
</section>`;
}

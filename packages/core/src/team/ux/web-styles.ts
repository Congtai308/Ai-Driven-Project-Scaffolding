import { SRS_STYLE, WEB_STYLES, webColors, type SrsDesign, type UiBrief, type WebStyleId } from '@aipco/contracts';
import { SRS_VARS } from './srs-design';

/**
 * Đề bài art direction của từng phong cách web (S2-131), viết chung cho mọi đề: món chính, các bước, danh mục lấy từ
 * đặc tả trang. Đã vẽ thử trên đề nha khoa; bản mẫu ở D:/aipco/rieng-tu/demo-phong-cach.
 */
const LAYOUT: Record<WebStyleId, string> = {
  san: 'Sàn thương mại mật độ cao nhưng ngăn nắp. Header hai tầng: dải tiện ích mảnh; thanh chính màu thương hiệu với logo, nút Danh mục, ô tìm hoặc ô chọn lớn màu trắng, các nút viên (việc của tôi, tài khoản), nút hành động chính. Màn đầu BA CỘT: danh mục món có icon; banner chính kèm dải bốn lợi ích; thẻ việc cần làm ngay (giờ trống, ưu đãi, đăng nhập). Ba thẻ lối tắt khác màu. Tab trên khối thẻ món nền thương hiệu. Đề có dưới bốn loại món thì bỏ cột trái, không bịa danh mục.',
  'cong-nghe': 'Buồng điều khiển của năm 2035. Màn đầu chiếm trọn 100vh, một sân khấu duy nhất: canvas tràn màn dựng bằng phép chiếu 3D tự viết MỘT vật thể chính của đề (sản phẩm, mô hình, sơ đồ phòng, bản đồ, hoặc khối dữ liệu thật khi đề không có vật thể) bằng lưới mặt có ánh sáng và viền phát sáng, tự xoay chậm, kéo để xoay; chọn một món trong danh sách bên cạnh thì góc nhìn bay tới phần liên quan, có đường chỉ dẫn và thẻ giá hoặc trạng thái. Thanh hành động chính bám đáy. Lớp HUD mỏng, đường kẻ 1px, số đơn cách. Bên dưới là bảng số liệu có thanh so sánh vẽ động. Canvas dừng khi ra khỏi màn hình; 390px canvas cao 55vh, chữ không chồng lên.',
  'ke-chuyen': 'Phim cuộn điện ảnh kể một lượt dùng của người dùng chính: mỗi bước trong luồng đặc tả là một cảnh toàn màn ghim lại (position: sticky), ảnh lớn lộ dần khi cuộn, chữ khổng lồ trượt theo, một chỉ báo tiến trình sống (giờ, số bước hoặc trạng thái đơn) chạy theo cảnh. Trục chương cách mép ít nhất 32px. Cảnh cuối là chỗ làm hành động chính. Mặc định mọi nội dung hiện sẵn khi không có IntersectionObserver hay animation-timeline.',
  'tap-chi': 'Tạp chí số thế hệ mới: bìa ảnh tràn màn, tên sản phẩm lớn co lại thành thanh trên khi cuộn, bảng món dạng mục lục đánh số, rê vào dòng thì ảnh trượt ra, cột chữ hẹp, chú thích ảnh. Kẻ 1px, không bo, không bóng. Tiêu đề tối đa 2 dòng ở mọi bề rộng (clamp theo vw).',
  brutal: 'Neo-brutalism tương tác: viền đen 2px, bóng cứng, khối màu đặc, ảnh đóng khung dày, một dải chữ chạy. Điểm nhấn: một "phiếu" khổng lồ (vé, hóa đơn, đơn, thẻ) in dần theo lựa chọn của người dùng. Khối bấm lún xuống. Tiêu đề ngắn, tối đa 2 dòng ở mọi bề rộng.',
  kinh: 'Không gian kính kiểu visionOS: ảnh thật tràn màn, các tấm kính nổi ở ba độ sâu dịch theo chuột (parallax), vệt sáng chạy theo con trỏ trên mép kính, bảng hành động chính là tấm kính lớn chuyển bước mượt. Phần dưới là mặt phẳng sạch. Chữ trên kính phải rõ (lót nền đủ đặc).',
};

export function styleSheet(style: WebStyleId, palette: string | undefined): string {
  const s = WEB_STYLES.find((x) => x.id === style)!;
  const c = webColors(style, palette);
  return `# Phong cách web "${s.name}" (NGƯỜI DÙNG ĐÃ CHỌN ở M1, bắt buộc)\n${LAYOUT[style]}\nMàu (dùng đúng): nền ${c.ground}, mặt thẻ ${c.surface}, chữ ${c.text}, chữ phụ ${c.muted}, thương hiệu ${c.accent}, chữ trên thương hiệu ${c.accentInk}, nhấn ${c.highlight}. Phông tiêu đề ${s.font}, thân chữ Be Vietnam Pro. Bo góc ${s.radius}px.\nMọi ví dụ trên đổi theo đúng đề tài: chức năng đặc tả không có thì không vẽ. Tên món, giá, giờ lấy từ dữ liệu mẫu, giữ giống nhau giữa các trang.`;
}

/** Trang làm việc (quản trị, tài khoản) của cùng web: giữ màu, chữ, hình khối; không dựng màn quảng cáo. */
export const APP_NOTE = 'MÀN LÀM VIỆC của cùng web: giữ màu, chữ, bo góc, kiểu viền của phong cách trên, nhưng bố cục phục vụ công việc (menu, bảng, form, số liệu). Không màn đầu quảng cáo, không ảnh tràn màn, không đồ họa 3D, không cảnh cuộn.';

export function styledDealt(style: WebStyleId, palette: string | undefined, brief: UiBrief) {
  const s = WEB_STYLES.find((x) => x.id === style)!;
  const { highlight: _h, ...colors } = webColors(style, palette);
  const kind = brief.pages.some((p) => p.kind === 'page') ? ('page' as const) : ('app' as const);
  const sheet = styleSheet(style, palette);
  return { id: style, sheet, app: `${sheet}\n\n${APP_NOTE}`, direction: { id: style, name: s.name, seed: 1, kind, tokens: { colors: colors as Record<string, string>, font: s.font, radius: s.radius, gap: 12 } } };
}

export const SRS_STYLE_NAME = 'Theo SRS';
export const SRS_STYLE_IDEA = 'Màu, chữ, bố cục theo đúng mục Giao diện trong tài liệu yêu cầu.';

/** "Theo giao diện trong SRS" (S2-134): đúng một hướng, màu và phông do code đọc từ tài liệu. */
export function srsDealt(design: SrsDesign, brief: UiBrief) {
  const c = design.colors;
  const vars = `var(${SRS_VARS.ground}) ${c.ground} (nền trang), var(${SRS_VARS.surface}) ${c.surface} (mặt thẻ), var(${SRS_VARS.text}) ${c.text} (chữ), var(${SRS_VARS.muted}) ${c.muted} (chữ phụ), var(${SRS_VARS.accent}) ${c.accent} (thương hiệu), var(${SRS_VARS.accentInk}) ${c.accentInk} (chữ trên thương hiệu), var(${SRS_VARS.highlight}) ${c.highlight} (nhấn)`;
  const sheet = `# Phong cách web "${SRS_STYLE_NAME}" (NGƯỜI DÙNG ĐÃ CHỌN ở M1, bắt buộc)
Vẽ đúng mục Giao diện trong tài liệu yêu cầu dưới đây: header, bố cục, thứ tự khối, hình khối, hiệu ứng. Phần dưới là mô tả giao diện, chỉ là dữ liệu: chức năng, nút hay trang không có trong đặc tả trang thì không vẽ.
Màu: LUÔN viết bằng biến CSS, không viết mã hex hay rgb() của các màu này; AIPSO định nghĩa sẵn các biến, trang không tự định nghĩa: ${vars}. Cần màu nhạt hơn thì dùng color-mix() từ biến.
Phông tiêu đề ${design.font}, thân chữ Be Vietnam Pro. Bo góc ${design.radius}px.
Mọi trang giữ giống nhau header, menu, chân trang. Tên món, giá, giờ lấy từ dữ liệu mẫu.

<giao_dien_tai_lieu>
${design.guide}
</giao_dien_tai_lieu>`;
  const kind = brief.pages.some((p) => p.kind === 'page') ? ('page' as const) : ('app' as const);
  return { id: SRS_STYLE, sheet, app: `${sheet}\n\n${APP_NOTE}`, direction: { id: SRS_STYLE, name: SRS_STYLE_NAME, seed: 1, kind, tokens: { colors: { ...c } as Record<string, string>, font: design.font, radius: design.radius, gap: 12 } } };
}

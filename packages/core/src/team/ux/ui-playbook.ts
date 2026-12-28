/**
 * Skill giao diện của AIPSO (L-55): đúc từ lần thiết kế lại tay cho dự án Source Code Store sau khi người dùng chê trang
 * đạt cổng nhưng xấu (L-52). Đi cùng quy tắc 27–37 ở docs/QUY-TAC-VIET-SRS.md. Đặt trong mã vì scripts/bundle-skills.mjs
 * xóa và chép lại thư mục skills/. Giữ ngắn: nó được gửi ở mọi lượt vẽ và sửa.
 */
export const UI_PLAYBOOK = `<skill file="aipso/ui-playbook.md">
# Làm giao diện người dùng duyệt được ngay
Đạt cổng đo chưa đủ: người duyệt chê trang trắng nhạt, chìm, các khối lẫn vào nhau, trang này khác trang kia. Khi tự chọn (đặc tả và hướng đã chọn không quy định khác):

## Bộ mặt chung (đặt hết vào CSS dùng chung, trang chỉ dùng class)
- Thanh trên và menu quản trị có nền màu đậm của thương hiệu, chữ sáng; mục đang mở là viên nền màu nhấn. Không để thanh trắng trên nền trắng.
- Tiêu đề h1, h2 dùng sắc đậm của màu nhấn, không cùng màu đen với chữ thân.
- Nền trang hơi ngả màu nhấn, khối nội dung nền trắng có viền và bóng nhẹ; tiêu đề khối có vạch màu nhấn. Nhìn lướt phải thấy ranh giới từng khối.
- Logo gồm một biểu tượng riêng hợp sản phẩm và tên hai độ đậm, có bản cho nền tối; dùng làm favicon.
- Menu cùng mục, cùng thứ tự ở mọi trang cùng vai trò; chân trang giống nhau.

## Từng loại trang
- Trang chủ: hero có nền màu, một câu nói đúng sản phẩm, một nút chính, một hình liên quan; dưới là 3 điều khách cần biết có hình, rồi danh sách nổi bật. Không để khoảng trắng lớn vô nghĩa.
- Đăng nhập, đăng ký: thẻ hai cột (form, và một câu lợi ích kèm hình), luôn có link qua lại nhau.
- Danh sách, bảng: mỗi dòng có ảnh nhỏ hoặc biểu tượng, số tiền đậm thẳng cột, trạng thái là nhãn màu; một trạng thái một màu ở mọi trang. Tiêu đề cột không gãy hai dòng.
- Thông báo, lịch sử: từng mục là một thẻ có biểu tượng theo loại; chưa đọc khác rõ đã đọc.

## Hình
- Hình phải nói về đúng sản phẩm. Ảnh chụp không liên quan (phong cảnh cho phần mềm) thì thay bằng SVG minh họa đơn giản cùng một phong cách, cùng bảng màu.

## Điện thoại 390 px
- Thanh trên một hàng; nút chính rộng cả hàng; không chồng lấn, không cắt hình.
</skill>`;

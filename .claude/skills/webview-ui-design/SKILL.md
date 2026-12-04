---
name: webview-ui-design
description: Áp dụng khi thiết kế hoặc sửa màn hình webview của extension AIPSO (apps/extension/src/webview: M0–M11, sidebar, style.css). Giao diện theo mockup đã duyệt, theo theme editor, dùng được bằng bàn phím, có chụp ảnh kiểm tra.
---

# Giao diện webview của extension

## Thiết kế
- [ ] Bám mockup đã duyệt ở `docs/mockups/extension/` (M0.png…M11.png); việc chính của màn hình nổi bật nhất.
- [ ] Màu theo theme editor (`--vscode-*`, sáng / tối / tương phản cao); màu thương hiệu chỉ lấy từ `:root` trong `style.css`. Không mã màu rời rạc.
- [ ] Đủ trạng thái: chưa có dữ liệu, đang chạy (tiến độ thật), chờ người dùng, lỗi, xong.
- [ ] Mọi nút có hành vi thật hoặc disabled kèm lý do; chuỗi người dùng nhập luôn qua `esc()`.
- [ ] CSP của webview: không script/style inline ngoài nonce, không tải tài nguyên ngoài mạng.

## Truy cập
- [ ] Nút là `<button type="button">`, control có nhãn, nhóm lựa chọn có `aria-pressed` hoặc radio; thông báo tiến độ dùng `role="status"`.
- [ ] Làm được mọi thao tác bằng bàn phím, focus thấy rõ; trạng thái không chỉ bằng màu.

## Chụp ảnh kiểm tra (sau thay đổi đáng kể)
1. Dựng file HTML xem trước trong thư mục scratchpad: gọi hàm render của màn hình (vd. `renderResult`) với dữ liệu mẫu, nhúng `style.css`, gán giá trị mẫu cho biến `--vscode-*` (một bộ sáng, một bộ tối).
2. Chụp bằng Playwright ở độ rộng sidebar 300px, editor 800px và 1280px; kiểm không tràn ngang (`scrollWidth ≤ innerWidth`).
3. Mở từng ảnh, so với mockup, sửa rồi chụp lại. Không báo xong khi chưa xem ảnh.
4. Không có dữ liệu thật hay API key trong ảnh.

Theo `CLAUDE.md` toàn cục: dùng `ui-ux-pro-max` (chỉ script tìm kiếm local) và `frontend-design` khi thiết kế lại; giữ token và mockup đã duyệt nếu không được yêu cầu thiết kế lại.

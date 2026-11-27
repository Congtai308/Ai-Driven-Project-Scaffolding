---
name: ui-implementation-and-screenshot-review
description: BẮT BUỘC sau mọi thay đổi UI đáng kể của apps/web. Chạy app thật, chụp 3 viewport bằng Playwright, mở ảnh kiểm tra, sửa, chụp lại.
---

> Spec liên quan: `spec/05-ui-quality-and-testing.md`, `docs/SCREENSHOT_POLICY.md`
# UI screenshot review

## Quy trình
1. Chạy app thật ở mock: `npm run build:packages` rồi `npm run dev` (hoặc `npm run start`). Ghi lệnh đã dùng.
2. Mở bằng Playwright (đã xác minh chạy được).
3. Chụp mobile 390×844, tablet 768×1024, desktop 1440×900; full-page; `reducedMotion: 'reduce'`.
4. Lưu theo `docs/SCREENSHOT_POLICY.md`.
5. MỞ TỪNG ẢNH và xem thực tế.
6. Kiểm: căn lề, khoảng cách, chữ, cắt chữ, tràn ngang (`scrollWidth ≤ innerWidth`), bảng, modal, nút toggle đang chọn, focus, các trạng thái loading/rỗng/lỗi.
7. So với baseline nếu có; chưa có → nêu tiêu chí đạt trước, review rồi mới đề xuất baseline.
8. Sửa → chụp lại → kiểm lại.
9. Báo cáo: đường dẫn ảnh, viewport, lỗi tìm thấy / đã sửa / còn lại; ghi lỗi vào nhật ký trong `docs/SCREENSHOT_POLICY.md`.

## Cấm
- Không tuyên bố đã review nếu chưa mở ảnh.
- Không tự cập nhật baseline để che lỗi.
- Không để API key hay dữ liệu thật trong ảnh.

## Khi bị chặn
Playwright chưa cài trong repo → hỏi người dùng trước khi thêm dependency; tạm dùng Playwright toàn cục hoặc trình duyệt tự động hóa nếu có. Không chạy được → `BLOCKED: <nguyên nhân>` + lệnh cài (vd. `npx playwright install chromium`). Không coi task UI là xong.

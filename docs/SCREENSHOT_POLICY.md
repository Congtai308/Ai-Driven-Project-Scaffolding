# Screenshot policy

> Trạng thái (2026-11-24): chưa có script chụp trong repo; đã chụp bằng Playwright mượn từ thư mục build của gói (không thêm dependency vào AIPSO).

- Viewport: mobile **390×844**, tablet **768×1024**, desktop **1440×900**. Full-page. Context `reducedMotion: 'reduce'`.
- Mỗi ảnh kiểm tra tự động **không tràn ngang** (`scrollWidth ≤ innerWidth`).
- Lưu: `artifacts/screenshots/<yyyy-mm-dd>/<trang>/<trạng-thái>-<viewport>.png` (thêm `artifacts/` vào `.gitignore` nếu không muốn lưu ảnh vào repo).
- Baseline đã duyệt: `artifacts/screenshots/baseline/` — chỉ tạo sau khi người dùng duyệt thiết kế. Không tự cập nhật baseline để che lỗi.
- Chỉ dữ liệu mock (`LLM_PROVIDER=mock`), không API key, không dữ liệu thật trong ảnh.

## Trang và trạng thái cần chụp
| Trang | Route | Trạng thái |
|---|---|---|
| Danh sách dự án | `/` | có dữ liệu, rỗng |
| Dự án mới | `/new` | trống, đã điền mẫu, lỗi validate, stack chưa có (S2–S6) |
| Trang dự án | `/projects/:id` | đang phân tích, chờ trả lời câu hỏi, đang sinh (tiến độ), READY (xem file), FAILED |
| Dashboard | `/dashboard` | có dữ liệu, rỗng |
| 404 | `/xyz` | normal |

## Nhật ký lỗi tìm thấy qua review
| Ngày | Trang | Lỗi | Trạng thái |
|---|---|---|---|
| 24/11/2026 | /projects/:id | Tràn ngang mobile 533>390px do bảng Trace Agent (có từ trước) | Đã sửa: bảng cuộn ngang trong thẻ |
| 24/11/2026 | /projects/:id | Thẻ Build nằm dưới 41 yêu cầu, phải cuộn xa | Đã sửa: đưa lên trên thẻ yêu cầu |
| 24/11/2026 | /projects/:id | Mobile: nhãn bước bẻ giữa chữ ("Chuẩn / bị"), spinner méo | Đã sửa: flex-wrap + nowrap, spinner không co |
| 24/11/2026 | /projects/:id | 2 nút chính cùng lúc (Mở web + Build lại); badge "Hoàn tất" bẻ dòng | Đã sửa: Build lại thành nút phụ khi web đang chạy; rút gọn tiêu đề |
| 24/11/2026 | /projects/:id | Nghiệm thu 0/0 hiện như đạt | Đã sửa: coi là "không chạy được" + cảnh báo |

Ảnh: `artifacts/screenshots/2026-11-24/project/` (running-*, done-*, *-card-*).

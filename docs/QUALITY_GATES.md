# Quality gates

> Trạng thái: **phản ánh code** (2026-12-05, nhánh `feat/S2-10-agent-tuy-chon`). Bước bỏ qua = `NOT RUN`, không phải PASS. Không tắt/sửa test để xanh.

| # | Gate | Lệnh | Local (2026-12-05) | CI |
|---|---|---|---|---|
| 1 | Install bằng lockfile | `npm ci` | NOT RUN – editor đang chạy `npm run dev:ext` (esbuild watch giữ file trong node_modules), chạy `npm ci` lúc này dễ lỗi khóa file trên Windows | Job `kiem-tra`, `windows` chạy khi mở PR |
| 2 | Format | — | Chưa có công cụ (chỉ `.editorconfig`) | — |
| 3 | Lint + ranh giới package | `npm run lint` | PASS – thoát 0 | Có |
| 4 | Typecheck | `npm run typecheck` | PASS – thoát 0 | Có |
| 5 | Unit + độ phủ | `npm run test:coverage` | PASS – 65 file, 495/495 test; độ phủ 91,96% câu lệnh / 78,92% nhánh / 90,93% hàm / 95,46% dòng (gồm test chụp thật bằng Edge, bỏ qua khi máy không có trình duyệt) | Có |
| 6 | Gói mẫu + validator | `npm run golden` | PASS – Validator 0 lỗi, 0 cảnh báo | Có |
| 7 | Build package | `npm run build:packages` | PASS – thoát 0 | Có |
| 7b | Đóng gói extension | `npm run package:ext` | PASS – `dist/aipso.vsix` 121 file, 2,29 MB; có `skills/` (55 file theo manifest, mã băm khớp), không có `assets.mjs` hay `.py` | Có |
| 7c | Gọi AI thật qua bộ chạy | fork `apps/extension/dist/runner.cjs`, lệnh `probe` chế độ gói Claude | PASS – Haiku 5.5 trả "OK", 3,6 giây, 666 token vào / 4 ra; model không tồn tại → lỗi "Gói Claude không dùng được model này", không làm lại | Không (cần đăng nhập Claude) |
| 7d | Đội Agent thật từ đề tài tới khung | fork `dist/runner.cjs`, lệnh `start` (demo: false), gói Claude, đề "Quán cà phê Mộc", Agent tự quyết | PASS ở S2-05 (lượt 4: G1 96,9, G2a, G2, G3 Validator 0 lỗi, khung 103 file). S2-08 gọi thật Phản biện 1 lô (bộ mẫu 2 requirement, Haiku 5.5, gói Claude, có cài sẵn mâu thuẫn 50 món / BR-01 20 món): lần 1 `critic-review.v1` trần 8.000 token → bị cắt (15.687 vào / 9.729 ra, 48 giây; token ra gồm cả phần suy nghĩ) → bỏ trần riêng, dùng mặc định 32.000; lần 2 chạy thông: JSON đúng schema, mã đều có thật, chủ sở hữu đúng, 2 phiếu, nhưng ~17 lỗ hổng cho 2 requirement, có phiếu critical đòi trường mật khẩu băm (khung tự lo), bỏ sót mâu thuẫn đã cài → sửa thành `critic-review.v2` (so con số trước, bỏ phần khung tự lo, tối đa 10/lô). **v2 chưa gọi thật lại**; `critic-stress.v1` chưa gọi thật. 05/12 chạy thật đề SRS Cà Phê Mộc (Có điểm duyệt): Phản biện mở phiếu mỗi vòng, đội Agent sửa 6 vòng (21 phiếu, ~650k token), dừng `tickets`, Chạy tiếp lại mở 2 vòng mới; câu hỏi Spec trái SRS (size ngừng bán, khách có tài khoản); M11 không tới được. Đã sửa (prompt v3, vòng phiếu tính qua các lần chạy, duyệt lại chỉ phiếu critical, UX chờ kiểm sức chịu kiến trúc, tự mở M11): **NOT RUN với AI thật**, mới kiểm bằng test giả. S2-10 (Agent tick thêm, `critic-review.v4` chỉ lỗi nặng 1 vòng, tự chạy tiếp khi hết hạn mức, mất mạng dừng sạch): NOT RUN với AI thật, kiểm bằng test giả và đồng hồ giả. G3 phần chạy install/lint/build trên khung: NOT RUN (chưa có) | Không (cần đăng nhập Claude) |
| 8 | Migration lên DB trống | `npm run db:up && npm run db:migrate` | NOT RUN – S2-03 không đụng DB (AIPSO extension không dùng Postgres) | — |
| 9 | Screenshot | xem `SCREENSHOT_POLICY.md` | PASS một phần – S2-10: M1 khối Đội Agent (4 chip luôn chạy, 3 ô tick; lần chụp đầu tên dính mô tả, đã sửa) và M3 hẹn tự chạy tiếp (giờ + nút Hủy) ở 1280 px và iframe 390 px, không tràn ngang; 05/12 bản sửa vòng lặp phiếu: M3 lúc dừng vì phiếu (dòng báo mới) ở 1280 px và iframe 390 px, chữ xuống dòng gọn, bảng Agent cuộn ngang như trước; S2-09: M11 (ảnh mockup thật, 2 hướng, tự kiểm) ở 1280 và 390 px: bố cục khớp mockup M11, 390 px xếp dọc không tràn; S2-08: M4 thẻ Chất lượng requirement (lỗ hổng AI kèm chip loại · mức) và Kiến trúc (chip kết luận sức chịu cho từng chức năng lộ trình) ở 1280 và 390 px, chữ xuống dòng, không tràn ngang; M2, M3 (điểm duyệt), M4 (S2-05), M0, M1, M7 (S2-04) và M9, M3 dựng từ `renderAi`/`renderTeam` với dữ liệu mẫu, chụp bằng Chrome headless ở 1280 px và trong iframe 390 px: vừa khung, bảng cuộn ngang trong khối riêng. Chưa chụp trong editor thật; 768 px NOT RUN | — |
| 10 | Gói đầu ra build được | giải nén gói mẫu → `npm install && npm run lint && npm run typecheck && npm run build && npm test` | NOT RUN – S2-08 không đổi stack pack hay renderer | — |
| 11 | Dependency audit | `npm audit --omit=dev --audit-level=high` | PASS – 0 lỗ hổng | — |
| 12 | Quét bí mật trước khi đẩy | `node scripts/secret-scan.mjs .` | PASS – sạch (05/12, trước khi đẩy nhánh `feat/S2-10-agent-tuy-chon`) | — |

## Còn thiếu
- Prettier (`format:check`).
- Playwright chụp webview extension.

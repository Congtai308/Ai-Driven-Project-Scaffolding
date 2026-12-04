# Quality gates

> Trạng thái: **phản ánh code** (2026-12-04, nhánh `feat/S2-05-poc-luong-that`). Bước bỏ qua = `NOT RUN`, không phải PASS. Không tắt/sửa test để xanh.

| # | Gate | Lệnh | Local (2026-12-04) | CI |
|---|---|---|---|---|
| 1 | Install bằng lockfile | `npm ci` | NOT RUN – editor đang chạy `npm run dev:ext` (esbuild watch giữ file trong node_modules), chạy `npm ci` lúc này dễ lỗi khóa file trên Windows | Job `kiem-tra`, `windows` chạy khi mở PR |
| 2 | Format | — | Chưa có công cụ (chỉ `.editorconfig`) | — |
| 3 | Lint + ranh giới package | `npm run lint` | PASS – thoát 0 | Có |
| 4 | Typecheck | `npm run typecheck` | PASS – thoát 0 | Có |
| 5 | Unit + độ phủ | `npm run test:coverage` | PASS – 63 file, 395/395 test; độ phủ 76,68% câu lệnh / 68,51% nhánh / 73,59% hàm / 78,77% dòng | Có |
| 6 | Gói mẫu + validator | `npm run golden` | PASS – Validator 0 lỗi, 0 cảnh báo | Có |
| 7 | Build package | `npm run build:packages` | PASS – thoát 0 | Có |
| 7b | Đóng gói extension | `npm run package:ext` | PASS – `dist/aipso.vsix` 64 file, 668,65 KB (có `dist/runner.cjs`, đủ 53 file `dist/stack-packs`) | Có |
| 7c | Gọi AI thật qua bộ chạy | fork `apps/extension/dist/runner.cjs`, lệnh `probe` chế độ gói Claude | PASS – Haiku 5.5 trả "OK", 3,6 giây, 666 token vào / 4 ra; model không tồn tại → lỗi "Gói Claude không dùng được model này", không làm lại | Không (cần đăng nhập Claude) |
| 7d | Đội Agent thật từ đề tài tới khung | fork `dist/runner.cjs`, lệnh `start` (demo: false), gói Claude, đề "Quán cà phê Mộc", Agent tự quyết | PASS ở lượt 4 – G1 96,9, G2a, G2, G3 Validator 0 lỗi; khung 103 file ghi vào thư mục dự án. G3 phần chạy install/lint/build trên khung: NOT RUN (chưa có trong POC) | Không (cần đăng nhập Claude) |
| 8 | Migration lên DB trống | `npm run db:up && npm run db:migrate` | NOT RUN – S2-03 không đụng DB (AIPSO extension không dùng Postgres) | — |
| 9 | Screenshot | xem `SCREENSHOT_POLICY.md` | PASS một phần – M2, M3 (điểm duyệt), M4 (S2-05), M0, M1, M7 (S2-04) và M9, M3 dựng từ `renderAi`/`renderTeam` với dữ liệu mẫu, chụp bằng Chrome headless ở 1280 px và trong iframe 390 px: vừa khung, bảng cuộn ngang trong khối riêng. Chưa chụp trong editor thật; 768 px NOT RUN | — |
| 10 | Gói đầu ra build được | giải nén gói mẫu → `npm install && npm run lint && npm run typecheck && npm run build && npm test` | NOT RUN – S2-03 không đổi stack pack hay renderer | — |
| 11 | Dependency audit | `npm audit --omit=dev --audit-level=high` | PASS – 0 lỗ hổng | — |
| 12 | Quét bí mật trước khi đẩy | `node scripts/secret-scan.mjs .` | Chạy ngay trước khi push | — |

## Còn thiếu
- Prettier (`format:check`).
- Playwright chụp webview extension.

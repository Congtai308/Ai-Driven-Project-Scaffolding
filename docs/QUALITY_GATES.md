# Quality gates

> Trạng thái: **phản ánh code** (2026-12-12, nhánh `feat/S2-49-m3-giong-ban-ve`, M1 R3 + thanh bên + M3 Dòng chảy). Bước bỏ qua = `NOT RUN`, không phải PASS. Không tắt/sửa test để xanh.

| # | Gate | Lệnh | Local (2026-12-12) | CI |
|---|---|---|---|---|
| 1 | Install bằng lockfile | `npm ci` | NOT RUN – không đổi package nào; để CI chạy | Job `kiem-tra`, `windows` chạy khi mở PR |
| 2 | Format | — | Chưa có công cụ (chỉ `.editorconfig`) | — |
| 3 | Lint + ranh giới package | `npm run lint` | PASS – thoát 0 | Có |
| 4 | Typecheck | `npm run typecheck` | PASS – thoát 0 | Có |
| 5 | Unit + độ phủ | `npm run test:coverage` | PASS – 108 file, 892/892 test; độ phủ 91,04% câu lệnh / 79,48% nhánh / 90,18% hàm / 94,21% dòng (riêng extension 49 file, 387/387) | Có |
| 6 | Gói mẫu + validator | `npm run golden` | PASS – Validator 0 lỗi, 0 cảnh báo | Có |
| 7 | Build package | `npm run build:packages` | PASS – thoát 0 | Có |
| 7b | Đóng gói extension | `npm run package:ext` | PASS – `dist/aipso.vsix` 234 file, 3,02 MB | Có |
| 7c | Gọi Claude Code thật với đối số mới | `claude -p --append-system-prompt …`, `--allowedTools "Bash(npm run:*),Bash(tail:*)"` | NOT RUN lần này – không đổi cách gọi Claude Code | tail -n 5` chạy được, không bị từ chối quyền | Không (cần đăng nhập Claude) |
| 7d | Build thật sau tối ưu | M4 "Build đủ chức năng" | NOT RUN lần này – thay đổi chỉ ở giao diện | Không |
| 7e | Gói ngữ cảnh từ khung thật | sinh từ khung Cà Phê Mộc 06/12 (chỉ đọc) | NOT RUN lần này – không đổi gói ngữ cảnh | — |
| 8 | Migration lên DB trống | `npm run db:up && npm run db:migrate` | NOT RUN – AIPSO extension không dùng Postgres | — |
| 9 | Screenshot | xem `SCREENSHOT_POLICY.md` | PASS một phần – M1 sáng/tối, M3 đang phân tích và đang build (1440 px, tối) chụp từ webview build lúc 11:12 khớp code; chưa chụp 390/800 px và M5, M6 | — |
| 10 | Gói đầu ra build được | giải nén gói mẫu → `npm install && npm run lint && npm run typecheck && npm run build && npm test` | NOT RUN – không đổi gói đầu ra | — |
| 11 | Dependency audit | `npm audit --omit=dev --audit-level=high` | NOT RUN lần này – không đổi package | — |
| 12 | Quét bí mật trước khi đẩy | `node scripts/secret-scan.mjs .` | PASS – sạch | — |

## Còn thiếu
- Prettier (`format:check`).
- Build thật lại một đề để đo token sau tối ưu (7d).
- Test cho `saveSetting` (M12) và chạy thử M12 trong VS Code thật.

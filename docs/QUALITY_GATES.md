# Quality gates

> Trạng thái: **phản ánh code** (2026-12-17, nhánh `perf/S2-73-cho-duyet-van-chay`, chờ duyệt vẫn chạy việc độc lập + G3 bỏ qua cài lại + UX chỉ vẽ hướng đề xuất khi tự dùng). Bước bỏ qua = `NOT RUN`, không phải PASS. Không tắt/sửa test để xanh.

| # | Gate | Lệnh | Local (2026-12-17) | CI |
|---|---|---|---|---|
| 1 | Install bằng lockfile | `npm ci` | NOT RUN – không đổi package nào; để CI chạy | Job `kiem-tra`, `windows` chạy khi mở PR |
| 2 | Format | — | Chưa có công cụ (chỉ `.editorconfig`) | — |
| 3 | Lint + ranh giới package | `npm run lint` | PASS – thoát 0 | Có |
| 4 | Typecheck | `npm run typecheck` | PASS – thoát 0 | Có |
| 5 | Unit + độ phủ | `npm run test:coverage` | PASS – 112 file, 963/963 test; độ phủ 91,33% câu lệnh / 80,26% nhánh | Có |
| 6 | Gói mẫu + validator | `npm run golden` | PASS – 313 file, Validator 0 lỗi, 0 cảnh báo | Có |
| 7 | Build package | `npm run build:packages` | PASS – thoát 0 | Có |
| 7b | Đóng gói extension | `npm run package:ext` | PASS – `dist/aipso.vsix` 234 file, 3,2 MB | Có |
| 7c | Gọi Claude Code thật với đối số mới | `claude -p --append-system-prompt …`, `--allowedTools "Bash(npm run:*),Bash(tail:*)"` | NOT RUN lần này – không đổi cách gọi Claude Code | tail -n 5` chạy được, không bị từ chối quyền | Không (cần đăng nhập Claude) |
| 7d | Build thật sau tối ưu | M4 "Build đủ chức năng" | NOT RUN lần này – chưa chạy thật đội Agent sau thay đổi (cần AI + Docker); đo cài thư viện riêng: cờ mới không tăng tốc rõ (43–62 giây cả hai cách) | Không |
| 7e | Gói ngữ cảnh từ khung thật | sinh từ khung Cà Phê Mộc 06/12 (chỉ đọc) | NOT RUN lần này – không đổi gói ngữ cảnh | — |
| 8 | Migration lên DB trống | `npm run db:up && npm run db:migrate` | NOT RUN – AIPSO extension không dùng Postgres | — |
| 9 | Screenshot | xem `SCREENSHOT_POLICY.md` | NOT RUN – không đổi webview (chỉ thêm thông báo VS Code "Mở M11" và ghi chú "Chờ bạn duyệt" của việc ở M3) | — |
| 10 | Gói đầu ra build được | giải nén gói mẫu → `npm install && npm run lint && npm run typecheck && npm run build && npm test` | NOT RUN – không đổi gói đầu ra | — |
| 11 | Dependency audit | `npm audit --omit=dev --audit-level=high` | PASS – `npm audit --omit=dev --audit-level=high`: 0 lỗ hổng | — |
| 12 | Quét bí mật trước khi đẩy | `node scripts/secret-scan.mjs .` | PASS – sạch | — |

## Còn thiếu
- Chạy thật một đề ở chế độ Có điểm duyệt để đo thời gian chờ giảm nhờ việc độc lập chạy trong lúc chờ duyệt (S2-73).
- Prettier (`format:check`).
- Build thật lại một đề để đo token sau tối ưu (7d).
- Test cho `saveSetting` (M12) và chạy thử M12 trong VS Code thật.

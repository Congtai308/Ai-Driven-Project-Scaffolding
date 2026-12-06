# Quality gates

> Trạng thái: **phản ánh code** (2026-12-07, nhánh `feat/S2-18-giao-dien-thanh-ben-github`, giao diện theo mockup v2). Bước bỏ qua = `NOT RUN`, không phải PASS. Không tắt/sửa test để xanh.

| # | Gate | Lệnh | Local (2026-12-07) | CI |
|---|---|---|---|---|
| 1 | Install bằng lockfile | `npm ci` | NOT RUN – không đổi package nào; cài lại toàn bộ node_modules tốn thời gian và dung lượng ổ đĩa, nên để CI chạy | Job `kiem-tra`, `windows` chạy khi mở PR |
| 2 | Format | — | Chưa có công cụ (chỉ `.editorconfig`) | — |
| 3 | Lint + ranh giới package | `npm run lint` | PASS – thoát 0 (chạy lại sau lần sửa CSS cuối) | Có |
| 4 | Typecheck | `npm run typecheck` | PASS – thoát 0 | Có |
| 5 | Unit + độ phủ | `npm run test:coverage` | PASS – 100 file, 762/762 test; độ phủ 91,61% câu lệnh / 80,09% nhánh (đợt 5: M0 dạng thẻ; đợt 3: avatar ảnh, căn cột M12; đợt 2: Story, Dashboard, Bộ tri thức, Kiểm tra môi trường). Lần chạy đầu đợt 2: 1 test `push.test.ts` (git thật) quá 5 giây khi cả bộ chạy song song, chạy riêng 1,4 giây, 3/3 lần đạt; đã nâng thời gian chờ của file đó lên 20 giây, không sửa nội dung test | Có |
| 6 | Gói mẫu + validator | `npm run golden` | PASS – Validator 0 lỗi, 0 cảnh báo | Có |
| 7 | Build package | `npm run build:packages` | PASS – thoát 0 | Có |
| 7b | Đóng gói extension | `npm run package:ext` | PASS – `dist/aipso.vsix` 135 file, 2,51 MB (có 13 ảnh `media/agents/*.png`) | Có |
| 7c | Gọi AI thật qua bộ chạy | fork `apps/extension/dist/runner.cjs`, lệnh `probe` | NOT RUN lần này – S2-18 không đổi bộ chạy hay cầu nối AI (lần gần nhất PASS ở S2-03) | Không (cần đăng nhập Claude) |
| 7d | Đội Agent thật từ đề tài tới khung | fork `dist/runner.cjs`, lệnh `start` | NOT RUN lần này – S2-18 chỉ đổi giao diện, GitHub và Settings | Không |
| 7e | Màn Cài đặt M12 ghi Settings trong VS Code thật | mở extension (F5), đổi model, gói nhanh, worker ở M12, xem `settings.json` | NOT RUN – mới có test router (thông điệp `settings.set` đi đúng hàm); hàm ghi Settings `saveSetting` nằm trong `activate()`, chưa có test và chưa chạy tay | — |
| 8 | Migration lên DB trống | `npm run db:up && npm run db:migrate` | NOT RUN – AIPSO extension không dùng Postgres, S2-18 không đụng DB | — |
| 9 | Screenshot | xem `SCREENSHOT_POLICY.md` | PASS – Playwright (Chromium), hàm render thật + `style.css`, dữ liệu mẫu, bộ biến theme sáng và tối: thanh bên 300 px; M12 (tab AI, tab Build), M3 (đang chạy, chưa chạy), M4, M5 (đã đẩy, chưa đẩy), M6, M7, M8, M9 (thiếu, đủ), M10 (có sẵn, của tôi), M0 (thẻ, bảng) ở 390, 800, 1280 px; 98 ảnh, không ảnh nào tràn ngang. Đã mở xem từng màn và sửa 7 lỗi rồi chụp lại (chi tiết ở `PROCESS.md`). Còn lại: khối "Khung project chạy được" ở M4 để trống trên và dưới dải số liệu, vì khối cao bằng khối Build bên cạnh | — |
| 10 | Gói đầu ra build được | giải nén gói mẫu → `npm install && npm run lint && npm run typecheck && npm run build && npm test` | NOT RUN – S2-18 không đổi stack pack hay renderer | — |
| 11 | Dependency audit | `npm audit --omit=dev --audit-level=high` | PASS – 0 lỗ hổng | — |
| 12 | Quét bí mật trước khi đẩy | `node scripts/secret-scan.mjs .` | PASS – sạch, thoát 0 (07/12, chưa đẩy) | — |

## Còn thiếu
- Prettier (`format:check`).
- Test cho `saveSetting` (M12) và chạy thử M12 trong VS Code thật.
- Chụp webview thật trong editor (hiện chụp bằng HTML xem trước gọi đúng hàm render).

# Quality gates

> Danh mục mọi loại test và tiêu chí đạt của từng loại: [`KIEM-THU-VA-TIEU-CHI.md`](KIEM-THU-VA-TIEU-CHI.md). File này chỉ ghi kết quả chạy từng lần.

> Trạng thái: **phản ánh code** (2026-12-17, nhánh `feat/S2-75-yeu-cau-bo-sung`, Yêu cầu bổ sung sau khi xong 4 bước). Bước bỏ qua = `NOT RUN`, không phải PASS. Không tắt/sửa test để xanh.

| # | Gate | Lệnh | Local (2026-12-17) | CI |
|---|---|---|---|---|
| 1 | Install bằng lockfile | `npm ci` | NOT RUN – không đổi package nào; để CI chạy | Job `kiem-tra`, `windows` chạy khi mở PR |
| 2 | Format | — | Chưa có công cụ (chỉ `.editorconfig`) | — |
| 3 | Lint + ranh giới package | `npm run lint` | PASS – thoát 0 | Có |
| 4 | Typecheck | `npm run typecheck` | PASS – thoát 0 | Có |
| 5 | Unit + độ phủ | `npm run test:coverage` | PASS – 129 file, 1052/1052 test ở lần chạy cuối; độ phủ 90,87% câu lệnh. Lần chạy trước có 1–2 test hỏng vì vượt 5 giây khi máy bận (mỗi lần một test khác: `team.test` L-07, `git.test`, `child.test` keepRuns); chạy riêng đều qua | Có |
| 6 | Gói mẫu + validator | `npm run golden` | PASS – Validator 0 lỗi, 0 cảnh báo (golden không đổi khi chưa có CR) | Có |
| 7 | Build package | `npm run build:packages` | PASS – thoát 0 | Có |
| 7b | Đóng gói extension | `npm run package:ext` | PASS – `dist/aipso.vsix` 234 file, 3,22 MB | Có |
| 7c | Gọi Claude Code thật với đối số mới | `claude -p --append-system-prompt …`, `--allowedTools "Bash(npm run:*),Bash(tail:*)"` | NOT RUN lần này – không đổi cách gọi Claude Code | tail -n 5` chạy được, không bị từ chối quyền | Không (cần đăng nhập Claude) |
| 7d | Build thật sau tối ưu | M4 "Build đủ chức năng" / Yêu cầu bổ sung | NOT RUN – chưa chạy thật một yêu cầu bổ sung (cần AI, Docker và người dùng đồng ý tốn token) | Không |
| 7e | Gói ngữ cảnh từ khung thật | sinh từ khung Cà Phê Mộc 06/12 (chỉ đọc) | NOT RUN lần này – không đổi gói ngữ cảnh | — |
| 8 | Migration lên DB trống | `npm run db:up && npm run db:migrate` | NOT RUN – AIPSO extension không dùng Postgres | — |
| 9 | Screenshot | xem `SCREENSHOT_POLICY.md` | PASS (một phần) – chụp HTML dựng từ hàm vẽ thật + style.css bằng Chromium không giao diện: Đội Agent 1280 px, M2 chế độ CR 390 px; đã mở ảnh kiểm. NOT RUN: chụp trong VS Code thật | — |
| 10 | Gói đầu ra build được | giải nén gói mẫu → `npm install && npm run lint && npm run typecheck && npm run build && npm test` | NOT RUN – không đổi gói đầu ra | — |
| 11 | Dependency audit | `npm audit --omit=dev --audit-level=high` | PASS – `npm audit --omit=dev --audit-level=high`: 0 lỗ hổng | — |
| 12 | Quét bí mật trước khi đẩy | `node scripts/secret-scan.mjs .` | PASS – sạch | — |

## S2-93 PR 1 (20/12/2026)
- `AIPSO_TEST_TMP=D:/aipso-test-tmp npm run test:coverage` chạy 2 lần liền: cả 2 lần 149 file, 1206/1206 test đạt; độ phủ 91,28% câu lệnh, 80,05% nhánh, 89,89% hàm, 94,24% dòng.
- `npm run golden`: Validator 0 lỗi, 0 cảnh báo.
- Gói đầu ra (gate 10) với script mới: NOT RUN – ổ C đầy (0 byte) và npm bị ngắt mạng (`ECONNRESET`), không cài được thư viện vào `.golden/ecommerce`. `scripts/prisma-generate.mjs` kiểm bằng test chạy thật với Prisma giả (`prisma-generate.test.ts`).

## S2-97 (23/12/2026)
- Gate 3, 4, 7: `lint`, `typecheck`, `build:packages` thoát 0.
- Gate 5: `test:coverage` 157 file, 1267/1267 test; độ phủ 91,33% câu lệnh, 80,03% nhánh, 90,04% hàm, 94,3% dòng.
- Gate 6: `golden` 332 file, Validator 0 lỗi, 0 cảnh báo.
- Gate 7b: `package:ext` 252 file, 3,29 MB.
- Gate 10: gói mẫu `npm install`, `lint`, `typecheck`, `build`, `test` đều thoát 0 (2/2 test backend).
- Gate 11, 12: audit 0 lỗ hổng high/critical; secret-scan sạch.
- NOT RUN: gate 7d (chạy AI thật đề Phím Số), test nghiệm thu Playwright với `AIPSO_ACCEPTANCE` (L-44) trên web thật, gate 9 (không đổi giao diện), extension trong VS Code thật.

## Còn thiếu
- Chạy AI thật cho S2-98 (L-61 đến L-64): cổng giao diện, không vẽ lại trang, token một lần sửa ở M11.
- Chạy AI thật đề Phím Số (`examples/srs/SRS-PHIM-SO.md`) rồi đọc `npm run run:report` (S2-97).
- Chạy thật một yêu cầu bổ sung (S2-75) trên bản sao dự án đã build, đo token và thời gian so với chạy lại cả bài.
- Test vượt 5 giây khi chạy cả bộ kèm độ phủ trên máy bận: cân nhắc tăng `testTimeout`.
- Chạy thật một đề ở chế độ Có điểm duyệt để đo thời gian chờ giảm nhờ việc độc lập chạy trong lúc chờ duyệt (S2-73).
- Prettier (`format:check`).
- Build thật lại một đề để đo token sau tối ưu (7d).
- Test cho `saveSetting` (M12) và chạy thử M12 trong VS Code thật.
- Chạy migrate thật với chỉ mục ghép mặc định (S2-143); mới kiểm bằng `prisma validate`.
- Khung sinh ra: npm audit còn 2 lỗ hổng high từ `prisma` → `mysql2` (có trước S2-144), cần nâng bản Prisma khi có bản vá; xem màn lỗi chung trên trình duyệt.
- Deploy (S2-145): chạy thật link công khai Cloudflare, mở từ máy khác trong mạng, bấm nút trong VS Code thật.
- Nhiều web cùng lúc (S2-145): bấm "Mở website" hai dự án trong VS Code thật, rồi "Xuất SRS nộp" cho web ở cổng 3001.
- M4 (S2-145): xem dải chuyển dự án trong VS Code thật sau khi cài vsix mới.
- Deploy online (S2-146): cài vsix mới, bấm nút trong VS Code, mở link bằng điện thoại dùng 4G.
- M4 (S2-147): trong VS Code thật bấm Deploy, Deploy online, Sao chép, Mở, Hủy, Dừng; xem cả theme sáng.
- Tổng quan (S2-148): trong VS Code thật bấm ảnh thu nhỏ, Đưa vào yêu cầu, gỡ nhãn, gõ dở rồi Deploy xem chữ còn không.
- Bàn giao (S2-150): trong VS Code thật bấm Chạy kiểm thử, Tạo và mở ba tài liệu, thanh Bước tiếp theo; làm theo hướng dẫn deploy trên một VPS thật.
- Giao diện S2-151: trong VS Code thật bấm "Sửa lỗi này" (một lỗi, xem lỗi khác không tự sửa), thanh báo lỗi (Sửa lỗi, Dừng), Deploy lên VPS trên một máy chủ Ubuntu thật, Tạo và mở hướng dẫn sử dụng.

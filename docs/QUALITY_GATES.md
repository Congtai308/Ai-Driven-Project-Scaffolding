# Quality gates

> Trạng thái: **phản ánh code** (2026-11-23). Bước bỏ qua = `NOT RUN`, không phải PASS. Không tắt/sửa test để xanh.

| # | Gate | Lệnh | Local (2026-11-23) | CI |
|---|---|---|---|---|
| 1 | Install bằng lockfile | `npm ci` | NOT RUN | Chưa có CI |
| 2 | Format | — | Chưa có công cụ (chỉ `.editorconfig`) | — |
| 3 | Lint + ranh giới package | — | Chưa có công cụ | — |
| 4 | Typecheck | `npm run typecheck` | **BLOCKED** — NVM chặn `node.exe` (`NVM4301`, chữ ký không hợp lệ). Sửa: `nvm install 22.23.5 --force` | — |
| 5 | Unit + golden | `npm test` | **BLOCKED** (như trên) | — |
| 6 | Gói mẫu + validator | `npm run golden` | **BLOCKED** (như trên). README ghi lần trước: 66 file · 57 test · 15 task · 0 lỗi — chưa xác minh lại | — |
| 7 | Build | `npm run build` | **BLOCKED** (như trên) | — |
| 8 | Migration lên DB trống | `npm run db:up && npm run db:migrate` | NOT RUN | — |
| 9 | Screenshot 3 viewport | xem `SCREENSHOT_POLICY.md` | NOT RUN — Playwright chưa cài trong repo | — |
| 10 | Gói đầu ra build được | giải nén gói mẫu → `npm install && npm run lint && npm run typecheck && npm run build && npm test` | NOT RUN | — |
| 11 | Dependency audit | `npm audit --omit=dev --audit-level=high` | NOT RUN | — |

## Đề xuất bổ sung (chưa làm, cần người dùng đồng ý vì thêm dependency)
- ESLint + kiểm tra ranh giới package (`docs/MODULE_BOUNDARIES.md`).
- Prettier (`format:check`).
- Playwright cho `apps/web` (screenshot + E2E luồng `/new` → phân tích → sinh gói ở chế độ mock).
- CI GitHub Actions chạy gate 1–7 khi repo có git remote.

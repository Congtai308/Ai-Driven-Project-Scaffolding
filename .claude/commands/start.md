---
description: Bắt đầu phiên làm việc — đọc quy tắc, audit repo, chạy baseline
---
Đọc theo thứ tự: `CLAUDE.md`, `PROCESS.md`, `spec/README.md`, toàn bộ `spec/`, `docs/MODULE_BOUNDARIES.md`, `docs/QUALITY_GATES.md`.

Audit theo `spec/00-mission-and-working-rules.md` (mục Audit). Chạy baseline: `npm run build:packages`, `npm run typecheck`, `npm test`, `npm run golden`. Ghi kết quả thật (`PASS | FAIL | BLOCKED | NOT RUN`) vào `docs/QUALITY_GATES.md` và `PROCESS.md`.
Không sửa code ở bước này. Kết thúc bằng: tóm tắt trạng thái, lỗi có sẵn, việc tiếp theo trong `PROCESS.md`.

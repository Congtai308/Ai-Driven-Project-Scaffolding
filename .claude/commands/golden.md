---
description: Sinh lại gói mẫu (mock), chạy validator và so với lần trước
---
Đọc `.claude/skills/generation-integrity/SKILL.md`.
1. `npm run build:packages` → `npm test` → `npm run golden`.
2. Đọc `.golden/ecommerce.report.json` (gói ở `.golden/ecommerce/`, ZIP ở `.golden/ecommerce.zip`): số file, số test nghiệm thu, số task, lỗi/cảnh báo validator.
3. So với số liệu trong README (mục "Kiểm chứng"); chênh lệch → giải thích do thay đổi nào. Không sửa golden test để che lỗi.
4. $ARGUMENTS chứa "build" → giải nén gói mẫu ra thư mục tạm, chạy `npm install && npm run lint && npm run typecheck && npm run build && npm test`, ghi kết quả.
5. Cập nhật `docs/QUALITY_GATES.md` (gate 5, 6, 10).

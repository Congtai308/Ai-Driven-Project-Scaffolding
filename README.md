# AIPCO – AI Project Context Orchestrator (Giai đoạn 1)

Người dùng nhập **tên đề tài + chức năng + chọn stack (khóa 1 lần)** → các Agent phân tích, hỏi lại điểm quan trọng → AIPCO sinh **gói ngữ cảnh hoàn chỉnh** (docs, rules, skills, bộ test nghiệm thu, `PROMPT.md`) → mở bằng Claude Code, chạy **1 prompt** là xây xong web.

## Chạy nhanh (chế độ mẫu, không cần API key)

Yêu cầu: Node 22 (`.nvmrc`), Docker.

```bash
cp .env.example .env            # LLM_PROVIDER=mock (Windows: copy .env.example .env)
npm run setup                   # npm ci → build → Docker (Postgres :5433, Redis :6379) → migrate
npm run start                   # API :4100 · worker · web :5173
```

Mở http://localhost:5173 → **Dự án mới** → *Điền mẫu web bán hàng* → *Phân tích yêu cầu* → trả lời câu hỏi, tick xác nhận khóa stack → *Khóa stack & sinh gói* → xem file / **Tải ZIP**.

Phát triển: `npm run dev` (API watch, worker tsx watch, Vite dev server).

### Dùng mô hình thật
Trong `.env`:
```
LLM_PROVIDER=anthropic        # hoặc openai
LLM_MODEL=<model id chính xác>
ANTHROPIC_API_KEY=...         # hoặc OPENAI_API_KEY
LLM_TOKEN_BUDGET=800000
```
Kết quả LLM được cache trong bảng `llm_cache` (khóa = model + phiên bản prompt + input).

### CLI (không cần DB/Redis)
```bash
npm run golden                                             # mock → .golden/ecommerce + .zip + report
node packages/core/dist/cli.js generate --input my.json --provider anthropic --model <id> --out out/my --zip
```

## Cấu trúc

```
apps/
  api/        NestJS 11 – project, khóa stack, run, SSE tiến độ, xem file, tải ZIP
  worker/     BullMQ – chạy Agent → Blueprint → sinh gói
  web/        React 19 + Vite + Tailwind 4 – form, câu hỏi làm rõ, tiến độ, xem gói
packages/
  blueprint/  ★ zod schema Blueprint trung lập + danh mục stack S1–S6 + fixture web bán hàng
  contracts/  zod contract web ↔ api (thông báo validate tiếng Việt)
  llm/        Adapter Anthropic / OpenAI / mock · cache · ngân sách token · structured output
  core/       Agent · DAG executor · Stack Composer · Renderer · Test Compiler · Prompt Assembler · Validator · Packager · CLI
  db/         Drizzle schema + migration (projects, blueprint_versions, runs, agent_steps, run_events, llm_cache)
stack-packs/
  core/ fe-react/ be-nestjs/ db-postgres-prisma/   Layer Pack (rules, skills, phiên bản, forbidden-patterns, quyền lệnh)
  combos/react-nestjs-postgres/                    Tổ hợp S1 (lệnh chuẩn, port, env, STRUCTURE)
```

## Luồng xử lý
```
Form ─► POST /api/projects ─► job analyze ─► Requirement Agent ─► câu hỏi làm rõ
     ─► POST /confirm (khóa stack, R-LOCK) ─► job generate:
          Database Agent → API&Frontend Agent → Test Agent (DAG, tự sửa ≤ 2 vòng)
          → Blueprint vN (bất biến) → Renderer + Test Compiler + Prompt Assembler (không LLM, tất định)
          → Validator (tham chiếu/anchor, phủ yêu cầu, từ mơ hồ, forbidden-patterns, secret)
          → runs/<runId>/<slug>/ + <slug>.zip
```

## Gói sinh ra chạy nhanh thế nào
- **Code khung tất định (scaffold S1):** AIPCO sinh sẵn `package.json` đúng phiên bản, cấu hình Vite/Nest/ESLint/Prisma, `schema.prisma` từ entity, `seed-data.ts`, `main.ts` (prefix, CORS, ValidationPipe, filter lỗi), router đủ route + trang rỗng. Đã kiểm: `npm install` → lint → typecheck → build → test pass; `GET /api/health` trả ok.
- **2 làn song song:** sau T01–T03, agent chính gọi subagent `backend-dev` và `frontend-dev` (`.claude/agents/`) chạy cùng lúc; làn FE code theo hợp đồng `docs/API.md`, e2e chạy ở task Tích hợp.
- **Mẫu web bán hàng 41 chức năng + khung admin có nhân viên (STAFF):** 41 yêu cầu · 23 bảng · 87 endpoint · 36 trang · 208 test nghiệm thu · 39 task.
- **Luồng LLM thật chịu được đề lớn:** API/UI tách 2 lượt; Test Agent chạy song song theo lô 4 yêu cầu + lô SEC; Anthropic dùng streaming; đầu ra bị cắt thì dừng ngay. Thử: `node packages/core/dist/cli.js generate --input examples/cafe-20.json --provider anthropic --model <model-id> --out runs/cafe --zip`.

## Dashboard chỉ số (`/dashboard`)
- **Chặng 1 – AIPCO sinh gói:** số lần sinh, thời gian, token vào/ra theo lần và theo Agent, tỉ lệ cache, số lần thử lại, validator, chi phí ước tính (`LLM_PRICES`).
- **Chặng 2 – Claude Code build:** gói sinh ra có hook ghi mốc thời gian; `npm run aipco:report -- --checks --upload http://localhost:4100` gửi về: thời gian tổng / làm việc thực, token (vào, ra, cache đọc/ghi, theo agent chính + từng subagent, theo model), số lần gọi công cụ, task xong, nghiệm thu pass/fail (id test fail), số lần người phải nhắn thêm / agent hỏi lại, lint/typecheck/build/test, số commit và dòng code, phút/task, phút và token trên mỗi chức năng.
- Trang dự án có nút tải `.aipco/build-report.json` lên nếu không dùng `--upload`.
- Đơn giá để ước tính chi phí: `.env` → `LLM_PRICES={"claude-sonnet":{"input":3,"output":15,"cacheRead":0.3,"cacheWrite":3.75}}` (USD / 1 triệu token, khớp theo tiền tố model).

## Gói sinh ra cài thế nào (R-ENV-6…9)
Mỗi gói có sẵn 3 cách cài cho người dùng cuối:
1. **Một lệnh**: `powershell -ExecutionPolicy Bypass -File scripts/setup.ps1` (Windows) · `bash scripts/setup.sh` (macOS/Linux) – tự cài Node đúng bản, Git, Claude Code native (+PATH), thư viện, Chromium cho Playwright, bật DB, chạy doctor.
2. **Dev Container**: VS Code → *Reopen in Container* (chỉ cần Docker).
3. **Thủ công**: `npm run doctor -- --fix` – tự sửa phần an toàn, in đúng lệnh theo hệ điều hành cho phần còn lại.

## Kiểm chứng
```bash
npm run typecheck && npm test      # unit + golden test (tất định, checksum .lock, validator)
npm run golden                     # gói mẫu: 66 file · 57 test nghiệm thu · 15 task · 0 lỗi validator
```

## Giới hạn Giai đoạn 1
- Chỉ stack **S1** (React · NestJS · Prisma · PostgreSQL) có Layer Pack; S2–S6 hiện trong danh mục nhưng bị khóa.
- Phiên bản thư viện của S1 chọn theo R-VER-1 nhưng **chưa kiểm chứng bằng reference app** (`verified: false` trong `stack-packs/combos/react-nestjs-postgres/pack.json`).
- Chế độ mock luôn trả gói "web bán hàng" bất kể input – dùng để demo/kiểm thử luồng.
- Chưa có: chạy nhiều Coding Agent benchmark (runner Docker), Question Simulation, dashboard so sánh – thuộc Giai đoạn 2–3.

## Ghi chú kỹ thuật
- DB nội bộ của AIPCO dùng **Drizzle** thay cho Prisma: môi trường build không tải được engine của Prisma nên chọn ORM thuần TS để kiểm chứng được. Stack sinh cho người dùng (S1) vẫn là Prisma 7.
- Phiên bản: npm workspaces, single version policy, `--save-exact`; TypeScript 5.9 (tsup chưa tương thích TS 6).

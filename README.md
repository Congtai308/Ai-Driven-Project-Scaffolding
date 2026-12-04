# AIPSO – AI-driven Project Scaffolding Orchestrator

Extension VS Code / Antigravity (Windows 10/11). Người dùng nhập đề tài và chức năng, hoặc đưa tài liệu yêu cầu → đội Agent phân tích yêu cầu, chọn kiến trúc, thiết kế module → AIPSO dựng **khung project chạy được** ngay trong thư mục dự án. Bước build đủ chức năng chỉ chạy khi người dùng bấm "Build đủ chức năng".

Đặc tả: `docs/SRS-AIPSO.docx` · thiết kế extension: `docs/superpowers/specs/2026-11-27-aipso-extension-design.md` · kiến trúc mã: `docs/architecture/EXTENSION-ARCHITECTURE.md` · cách từng Agent hoạt động: `docs/agents/`.

## Chạy từ mã nguồn

Yêu cầu: Node 22 (`.nvmrc`).

```bash
npm ci
npm run package:ext        # build packages + đóng gói apps/extension/dist/aipso.vsix
npm run dev:ext            # build extension để chạy thử bằng F5 trong VS Code
npm test                   # test mọi workspace
```

Cài `.vsix`: VS Code → Extensions → `...` → *Install from VSIX...*.

### CLI sinh gói mẫu (không cần AI)
```bash
npm run build:packages
npm run golden             # mock → .golden/ecommerce + .zip + báo cáo Validator
node packages/core/dist/cli.js generate --input examples/cafe-20.json --provider claude-code --out out/cafe --zip
```
Biến môi trường của CLI: `.env.example`.

## Cấu trúc

```
apps/
  extension/  Extension VS Code/Antigravity (esbuild 1 file CJS): sidebar, tab chính, store .aipso/, kiểm tra môi trường, runner chạy đội Agent
packages/
  blueprint/  zod schema Blueprint trung lập + danh mục stack + fixture web bán hàng
  contracts/  kiểu dữ liệu dùng chung (thông điệp webview, artifact .aipso/, cài đặt)
  llm/        Adapter Claude Code / Anthropic / OpenAI / mock · cache · ngân sách token · structured output
  core/       Đội Agent (team/) · Renderer · Scaffold · Test Compiler · Prompt Assembler · Validator · Packager · CLI
stack-packs/
  core/ fe-react/ be-nestjs/ db-postgres-prisma/   Layer Pack (rules, skills, phiên bản, forbidden-patterns, quyền lệnh)
  combos/react-nestjs-postgres/                    Tổ hợp S1 (lệnh chuẩn, port, env, STRUCTURE)
```

## Khung project sinh ra
- **Code khung tất định (S1 React · NestJS · Prisma · PostgreSQL):** `package.json` đúng phiên bản, cấu hình Vite/Nest/ESLint/Prisma, `schema.prisma` từ entity, `seed-data.ts`, `main.ts` (prefix, CORS, ValidationPipe, filter lỗi), router đủ route + trang rỗng.
- **Cài môi trường:** `scripts/setup.ps1` (Windows) · Dev Container · `npm run doctor -- --fix`.
- **Build đủ chức năng:** 2 làn subagent song song (`backend-dev`, `frontend-dev`) theo `PROMPT.md` và `docs/TASKS.md`.

## Kiểm chứng
```bash
npm run lint && npm run build:packages && npm run typecheck && npm run test:coverage && npm run golden
```

## Ghi chú kỹ thuật
- Bản web nhiều người dùng (API NestJS, worker BullMQ, web React, DB Drizzle) đã bỏ từ 04/12/2026 khi AIPSO chuyển sang extension; mã cũ còn trong lịch sử git.
- Phiên bản: npm workspaces, single version policy, `--save-exact`; TypeScript 5.9 (tsup chưa tương thích TS 6).

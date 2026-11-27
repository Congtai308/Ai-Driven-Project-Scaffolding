# API

> Trạng thái: **phản ánh code** (2026-11-23). Prefix `/api`. Schema: `packages/contracts/src/index.ts`. Lỗi: `{ statusCode, message, errors? }`.

| Method | Path | Body / query | Trả về | Ghi chú |
|---|---|---|---|---|
| GET | `/health` | — | `{ status: 'ok' }` | |
| GET | `/stacks` | — | `StackDto[]` | Danh mục S1–S6, `available` = có Layer Pack |
| GET | `/projects` | — | `ProjectListItemDto[]` | |
| POST | `/projects` | `CreateProjectBody` (= `ProjectInput`) | `ProjectDto` | Tạo project + đẩy job `analyze` |
| GET | `/projects/:id` | — | `ProjectDto` | id sai → 404 |
| POST | `/projects/:id/confirm` | `ConfirmProjectBody` | `ProjectDto` | Lưu câu trả lời + **khóa stack** (R-LOCK-1) + job `generate` |
| GET | `/runs/:id` | — | `RunDto` | |
| GET | `/runs/:id/steps` | — | `AgentStepDto[]` | Trace từng bước Agent |
| SSE | `/runs/:id/events` | header `Last-Event-ID` hoặc `?after=` | `RunEventDto` | Heartbeat 15s (R-API-2) |
| GET | `/runs/:id/files` | — | `FileEntryDto[]` | |
| GET | `/runs/:id/file` | `?path=` | `{ path, content }` | Chặn path traversal |
| GET | `/runs/:id/download` | — | ZIP (stream) | |
| GET | `/metrics/summary` | — | `MetricsSummaryDto` | Dashboard |
| POST | `/projects/:id/build-reports` | `BuildReportBody` | `BuildReportDto` | Gói sinh ra gửi báo cáo build |
| GET | `/projects/:id/build-reports` | — | `BuildReportDto[]` | |

Thêm/đổi endpoint → cập nhật bảng này trong cùng thay đổi.

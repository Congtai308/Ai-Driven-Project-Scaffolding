# Agent sửa khung (`fix`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Sửa file khung, file cấu hình khi chưa qua G3.

## Chạy bằng

Claude Code

## Đọc

`g3`, `scaffold`

## Ghi (chỉ Agent này được ghi)

`scaffold-fix`

## Luồng xử lý

1. Đọc log lỗi của install, lint, typecheck, build, test, health.
2. Claude Code sửa file khung và file cấu hình trong phạm vi quyền; không sửa hợp đồng chung, CONSTITUTION.md, tài liệu đặc tả.
3. Validator chạy lại toàn bộ kiểm tra.

## Cổng kiểm

- G3 đạt sau khi sửa.

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Lỗi do thiết kế thì gửi phiếu cho Design.

## Song song

1 phiên.

## Mục SRS

FR-57

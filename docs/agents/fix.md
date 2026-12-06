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
3. Không cài thêm gói, không đổi phiên bản thư viện, không sửa schema.prisma, docs/, acceptance/, PROMPT.md.
4. Agent tổng kiểm diff bằng code: chạm file cấm hoặc đổi phiên bản thư viện thì hoàn tác cả vòng.
5. File sửa phân loại theo nguồn: mẫu stack pack gắn nhãn [lỗi mẫu AIPSO]; file sinh từ thiết kế thì mở phiếu cho Design.
6. Lưu bản vá theo bản khung (.aipso/design/g3-fixes/), lần sau áp lại trước khi gọi AI.
7. Validator chạy lại từ lint.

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

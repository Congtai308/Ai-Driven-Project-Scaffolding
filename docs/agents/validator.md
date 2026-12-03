# Validator (`validator`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Kiểm tĩnh, chạy thử khung, chấm checklist best practice, kiểm truy vết.

## Chạy bằng

Code (không dùng LLM)

## Đọc

`scaffold`, `spec`

## Ghi (chỉ Agent này được ghi)

`g3`

## Luồng xử lý

1. Chạy install, lint, typecheck, build, test, health trên khung.
2. Chấm checklist 10 nhóm thành phần web app.
3. Kiểm ma trận truy vết: không requirement nào bị bỏ sót; kiểm file được bảo vệ không bị sửa.
4. Kiểm bằng code quy tắc phụ thuộc của mẫu kiến trúc đã chọn.
5. Ghi báo cáo G3.

## Cổng kiểm

- G3: checklist không còn mục bắt buộc trượt, truy vết đủ.

## Khi trượt

- Chưa đạt thì gửi log lỗi cho Agent sửa khung.

## Phiếu

- Lỗi do thiết kế (sai hợp đồng chung) thì Agent tổng gửi phiếu cho Design thay vì sửa khung.

## Song song

Chạy bằng code.

## Mục SRS

FR-13, FR-53, FR-67

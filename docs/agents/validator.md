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

1. Kiểm tĩnh khi dựng khung (tham chiếu, từ mơ hồ, cú pháp cấm, truy vết).
2. Việc g3 chạy thật trên khung: kiểm Docker và cổng 4000 (chưa sẵn sàng thì dừng, báo người dùng), rồi npm ci/install, lint, typecheck, build, test, bật DB, chạy backend, chờ /api/health báo db ok (tối đa 60 giây), tắt cả cây tiến trình.
3. Áp lại bản vá đã lưu của đúng bản khung trước khi gọi Agent sửa khung.
4. Chấm checklist 10 nhóm thành phần web app.
5. Kiểm ma trận truy vết: không requirement nào bị bỏ sót; kiểm file được bảo vệ không bị sửa.
6. Kiểm bằng code quy tắc phụ thuộc của mẫu kiến trúc đã chọn.
7. Ghi báo cáo G3.

## Cổng kiểm

- G3: checklist không còn mục bắt buộc trượt, truy vết đủ.

## Khi trượt

- Chưa đạt thì gửi log lỗi cho Agent sửa khung (tối đa 2 vòng, chạy lại từ lint); vẫn lỗi: "Có điểm duyệt" dừng hỏi, "Agent tự quyết" leo thang theo FR-43.

## Phiếu

- Lỗi do thiết kế (sai hợp đồng chung) thì Agent tổng gửi phiếu cho Design thay vì sửa khung.

## Song song

Chạy bằng code; G3 chạy thật là một việc tự chứa vòng kiểm → sửa → kiểm lại (đồ thị không vòng).

## Mục SRS

FR-13, FR-53, FR-67

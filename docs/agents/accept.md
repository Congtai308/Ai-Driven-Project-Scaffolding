# Tiêu chí chấp nhận (`accept`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Kịch bản Given/When/Then luồng thuận, lỗi, biên; luồng màn hình theo vai trò. Agent tick thêm ở M1 (mặc định bật); tắt thì tiêu chí "kiểm chứng được" của G1 không áp dụng.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`spec`, `domain`

## Ghi (chỉ Agent này được ghi)

`acceptance`

## Luồng xử lý

1. Đọc requirements và mô hình nghiệp vụ.
2. Viết cho mỗi requirement ít nhất một kịch bản luồng thuận, một trường hợp lỗi, một trường hợp biên.
3. Vẽ luồng màn hình theo vai trò dạng khung chữ.

## Cổng kiểm

- Requirement nào cũng đủ ba loại kịch bản.

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Thấy lỗi trong dữ liệu của Agent khác thì gửi phiếu cho Agent sở hữu, không tự vá (sửa tại nguồn).

## Song song

Theo module.

## Mục SRS

FR-50

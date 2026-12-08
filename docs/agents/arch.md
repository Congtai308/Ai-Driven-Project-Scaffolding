# Agent Kiến trúc (Design Core) (`arch`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Chọn mẫu kiến trúc theo quy mô, người sử dụng, tính chất nghiệp vụ; chốt hợp đồng chung, chia module, xếp kiểu bài toán; ghi ADR.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`spec`, `domain`, `acceptance`, `review`

## Ghi (chỉ Agent này được ghi)

`architecture`

## Luồng xử lý

1. Thu thập dữ kiện quy mô, người sử dụng, tính chất nghiệp vụ từ kết quả phân tích đã qua G1.
2. Code chấm điểm các mẫu kiến trúc theo thuộc tính chất lượng trong yêu cầu phi chức năng; Agent chọn mẫu tối ưu (chế độ Có điểm duyệt: trình 2–3 mẫu kèm điểm).
3. Chốt Core Contract (vai trò, enum, entity và quan hệ, quy ước API, đăng nhập) và tính contractHash.
4. Chia module (vùng sở hữu, dependsOn) và xếp kiểu bài toán cho từng module.
5. Ghi ADR cho quyết định kiến trúc.

## Cổng kiểm

- G2a: hợp đồng chung đủ và nhất quán, mẫu kiến trúc có ADR, đã tính contractHash.

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Nhận phiếu khi lỗi nằm ở hợp đồng chung: sửa một lần, tăng contractHash, các module bị ảnh hưởng chạy lại.
- Thấy lỗi trong dữ liệu của Agent khác thì gửi phiếu cho Agent sở hữu, không tự vá (sửa tại nguồn).

## Song song

1 lời gọi; song song với Agent UX/UI.

## Mục SRS

FR-07, FR-63, FR-64, FR-65

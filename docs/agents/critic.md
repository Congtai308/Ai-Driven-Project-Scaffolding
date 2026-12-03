# Phản biện (`critic`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Tìm lỗ hổng requirement, kiểm sức chịu kiến trúc; điểm chất lượng ISO/IEC/IEEE 29148 do code chấm.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`spec`, `domain`, `acceptance`, `architecture`

## Ghi (chỉ Agent này được ghi)

`review`

## Luồng xử lý

1. Code chấm điểm chất lượng requirement: đơn nghĩa, đơn nhất, kiểm chứng được, truy vết được, đầy đủ.
2. Đọc theo bảng tiêu chí (mâu thuẫn, thiếu, khả thi, dễ hiểu) bằng prompt riêng, có thể dùng model khác Agent viết.
3. Ghi phiếu cho từng lỗ hổng, chỉ rõ Agent sở hữu phần cần sửa.
4. Sau khi Agent sở hữu sửa, chạy thêm một vòng (tối đa 2 vòng).
5. Trước G2: thử xếp chức năng trong lộ trình tương lai vào kiến trúc, báo chỗ phải sửa phần lõi.

## Cổng kiểm

- G1: điểm chất lượng đạt ngưỡng, không còn phiếu nghiêm trọng, không còn chỗ cần làm rõ.
- Trước G2: kiến trúc chịu được lộ trình.

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Gửi phiếu cho Agent sở hữu phần lỗi; không tự sửa.

## Song song

1 lời gọi mỗi vòng.

## Mục SRS

FR-51, FR-52, FR-55, FR-62

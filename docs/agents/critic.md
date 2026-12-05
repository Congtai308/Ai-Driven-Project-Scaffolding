# Phản biện (`critic`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Tìm lỗ hổng requirement, kiểm sức chịu kiến trúc; điểm chất lượng ISO/IEC/IEEE 29148 do code chấm.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`spec`, `domain`, `acceptance`, `architecture`

## Ghi (chỉ Agent này được ghi)

`review`, `archReview`

## Luồng xử lý

1. Code chấm điểm chất lượng requirement: đơn nghĩa, đơn nhất, kiểm chứng được, truy vết được, đầy đủ.
2. AI đọc theo bảng tiêu chí (mâu thuẫn, thiếu, khả thi, dễ hiểu) bằng prompt riêng và model riêng (Settings), chia lô 15 requirement chạy song song; bỏ lỗ hổng trỏ tới mã không có.
3. Gộp lỗ hổng theo Agent sở hữu (Spec, Mô hình nghiệp vụ, Tiêu chí chấp nhận) thành phiếu: critical, hoặc điểm dưới ngưỡng, là phiếu nghiêm trọng; major là phiếu thường; minor chỉ ghi lại.
4. Sau khi Agent sở hữu sửa, chạy thêm một vòng (tối đa 2 vòng); lượt duyệt lại chỉ gửi phiếu cho lỗ hổng critical, major chỉ ghi lại để đội Agent hội tụ.
5. Có tài liệu yêu cầu: đối chiếu với phần trích có dẫn nguồn; trái tài liệu là mâu thuẫn critical, phần thêm ngoài tài liệu gây mâu thuẫn thì đề xuất bỏ, không đòi chi tiết tài liệu không yêu cầu.
6. Trước thiết kế module (G2): AI thử xếp từng chức năng lộ trình vào kiến trúc (vừa, mở rộng, phải sửa lõi); chỗ phải sửa lõi ở entity, vai trò, trạng thái thì gửi phiếu cho Mô hình nghiệp vụ, chỗ ở ranh giới module thì ghi vào design/arch-review.json.

## Cổng kiểm

- G1: điểm chất lượng (code chấm) đạt ngưỡng; còn phiếu nghiêm trọng sau 2 vòng thì Agent tổng tạm dừng cho người dùng quyết (Có điểm duyệt; bấm Chạy tiếp là chấp nhận) hoặc ghi nhận rồi đi tiếp (Agent tự quyết).
- Trước G2: kiến trúc chịu được lộ trình.

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Gửi phiếu cho Agent sở hữu phần lỗi; không tự sửa.

## Song song

Mỗi vòng: 1 lời gọi cho mỗi lô 15 requirement, các lô song song; kiểm sức chịu kiến trúc 1 lời gọi (không gọi khi không có lộ trình).

## Mục SRS

FR-51, FR-52, FR-55, FR-62

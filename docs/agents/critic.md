# Phản biện (`critic`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Agent tick thêm ở M1 (mặc định bật): AI tìm lỗi nặng của requirement, kiểm sức chịu kiến trúc với lộ trình. Điểm chất lượng ISO/IEC/IEEE 29148 (G1) do code chấm ở việc riêng, luôn chạy.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`spec`, `domain`, `review`, `acceptance`, `architecture`

## Ghi (chỉ Agent này được ghi)

`review`, `criticReview`, `archReview`

## Luồng xử lý

1. Việc G1 (code, luôn chạy, kể cả khi tắt Phản biện): chấm đơn nghĩa, đơn nhất, kiểm chứng được (khi bật Tiêu chí chấp nhận), truy vết được, đầy đủ; dưới ngưỡng thì mỗi Agent sở hữu một phiếu nghiêm trọng, 1 vòng. Chữ dùng đúng nghĩa (khoảng trắng, khoảng ngày) và tên nối hai danh từ không tính là lỗi.
2. AI chỉ tìm lỗi nặng theo bảng tiêu chí (mâu thuẫn, thiếu dữ liệu bắt buộc, khả thi, trái tài liệu) bằng prompt riêng và model riêng (Settings), chia lô 15 requirement chạy song song, tối đa 15 mục mỗi lô; bỏ lỗ hổng trỏ tới mã không có.
3. Chỉ lỗ hổng critical gửi phiếu cho Agent sở hữu (Spec, Mô hình nghiệp vụ, Tiêu chí chấp nhận), tối đa 2 vòng; major, minor chỉ ghi lại. Sau khi sửa chỉ kiểm lại phần vừa đổi và lỗi cũ. Hết vòng mà còn lỗ hổng thì M3 có nút "Sửa lỗ hổng" để người dùng cho sửa tiếp.
4. Có tài liệu yêu cầu: đối chiếu với phần trích có dẫn nguồn; trái tài liệu là mâu thuẫn critical, phần thêm ngoài tài liệu gây mâu thuẫn thì đề xuất bỏ, không đòi chi tiết tài liệu không yêu cầu.
5. Trước thiết kế module (G2): AI thử xếp từng chức năng lộ trình vào kiến trúc (vừa, mở rộng, phải sửa lõi); kết luận chỉ ghi vào design/arch-review.json và báo cáo khung, không gửi phiếu (tránh kéo cả phân tích chạy lại).

## Cổng kiểm

- G1: điểm chất lượng (code chấm) đạt ngưỡng; còn phiếu nghiêm trọng sau vòng sửa thì Agent tổng tạm dừng cho người dùng quyết (Có điểm duyệt; bấm Chạy tiếp là chấp nhận) hoặc ghi nhận rồi đi tiếp (Agent tự quyết).

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Gửi phiếu cho Agent sở hữu phần lỗi; không tự sửa.

## Song song

Mỗi vòng: 1 lời gọi cho mỗi lô 15 requirement, các lô song song; kiểm sức chịu kiến trúc 1 lời gọi (không gọi khi không có lộ trình).

## Mục SRS

FR-51, FR-52, FR-55, FR-62

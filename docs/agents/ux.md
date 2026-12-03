# Agent UX/UI (`ux`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Chọn hệ thiết kế, vẽ mockup các trang chính, tự chụp và sửa, trình 2–3 hướng phong cách cho người dùng duyệt.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`acceptance`, `spec`, `review`

## Ghi (chỉ Agent này được ghi)

`ui`

## Luồng xử lý

1. Sau G1, đọc luồng màn hình (Tiêu chí chấp nhận), loại hệ thống và phong cách (Spec).
2. Chọn hệ thiết kế từ gói skill đóng sẵn (không Python, không mạng).
3. Vẽ mockup HTML các trang chính với dữ liệu mẫu.
4. Tự chụp ở 390, 768, 1440 px; kiểm tương phản WCAG 2.2 AA, bàn phím, responsive, vùng bấm; sửa.
5. Trình 2–3 hướng phong cách ở M11 cho người dùng duyệt (trừ khi bật "Tự dùng giao diện đề xuất").

## Cổng kiểm

- Mockup đủ các trang chính, đạt kiểm tương phản và responsive; người dùng đã duyệt.

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Thấy lỗi trong dữ liệu của Agent khác thì gửi phiếu cho Agent sở hữu, không tự vá (sửa tại nguồn).

## Song song

Song song với Agent Kiến trúc.

## Mục SRS

FR-68, FR-69, FR-70

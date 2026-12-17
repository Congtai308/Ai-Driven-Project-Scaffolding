# Agent UX/UI (`ux`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Làm việc như product designer: vẽ mockup HTML mọi trang theo bộ skill thiết kế đóng gói sẵn (taste ở hai chế độ trang web và màn ứng dụng, frontend-design, ui-ux-pro-max, accessibility) và 15 quy tắc AIPSO (vẽ đúng route, khối, testid của thiết kế), dựng Bộ nhận diện dùng chung, tự chụp bằng Edge/Chrome có sẵn, chấm thẩm mỹ trên ảnh rồi sửa, trình 3 hướng phong cách cho người dùng duyệt.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`proposal`, `spec`, `domain`, `acceptance`, `review`, `uiBrief`, `uiApproval`

## Ghi (chỉ Agent này được ghi)

`uiBrief`, `uiDirection`, `ui`

## Luồng xử lý

1. Code rút bản tóm tắt giao diện (ui-brief) từ thiết kế: MỌI trang có requirement (gồm trang chủ, đăng nhập), mỗi trang một kiểu: trang web cho khách và người dùng cuối, màn ứng dụng cho quản trị và nhân viên. Chỉ chạy khi phân tích đã ổn định (G1 đạt, không còn phiếu mở) và Phản biện đã kiểm sức chịu kiến trúc. Đổi câu chữ requirement không đổi ui-brief nên không vẽ lại.
2. Code nhận loại sản phẩm của đề (tin tức, quán ăn, shop, học tập, đặt lịch, y tế, tuyển dụng…) rồi chia 3 hướng bằng draw.mjs của taste: đề có trang cho khách chạy chế độ trang web (thư viện 202 site, hero, các khối trang, bộ ảnh theo ngành) kèm bộ màn ứng dụng cùng màu, chữ cho trang quản trị; tra ui-ux-pro-max theo loại sản phẩm. AI viết ý tưởng mỗi hướng và chọn hướng đề xuất kèm một câu lý do.
3. Vẽ trang đại diện (trang chủ nếu có) ở 3 hướng (song song; bật "Tự dùng giao diện đề xuất" thì chỉ vẽ hướng đề xuất): nguyên văn skill đúng kiểu trang + 15 quy tắc AIPSO; AI trả HTML trong khối code, trần 64k token ra.
4. Code chụp 390, 768, 1440 px và đo bằng inspect.mjs + cổng AIPSO (tên dự án, nút chính trong màn đầu, đủ requirement của trang, số liệu khớp, dùng shared.css). Trượt thì gửi ảnh + báo cáo đo cho AI sửa; qua cổng thì AI art director chấm thẩm mỹ trên ảnh (critique.md, tells.md), dưới 7/10 thì sửa theo lỗi nêu; tối đa 2 vòng.
5. Dừng ở M11: người dùng xem ảnh trong webview hoặc mở trình duyệt, chọn hướng hoặc gõ yêu cầu sửa (yêu cầu là dữ liệu, không bỏ quy tắc). Theo hướng đã chọn: dựng Bộ nhận diện (logo chữ, màu, chữ, nút, ô nhập, thẻ, bảng, thanh trên, chân trang) từ trang đại diện, code tách shared.css và logo.svg; vẽ mọi trang còn lại dùng chung shared.css; nối link thành prototype bấm được; sửa theo phần đổi (gửi HTML cũ + thay đổi). Trang đã vẽ dùng lại (không gọi AI) khi trang, hướng, bộ nhận diện không đổi.

## Cổng kiểm

- inspect.mjs 0 FAIL ở 3 kích thước; đạt cổng AIPSO; Bộ nhận diện có shared.css và logo; người dùng đã duyệt (trừ khi bật "Tự dùng giao diện đề xuất").

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Thấy lỗi trong dữ liệu của Agent khác thì gửi phiếu cho Agent sở hữu, không tự vá (sửa tại nguồn).

## Song song

3 hướng vẽ song song; song song với Agent Kiến trúc.

## Mục SRS

FR-68, FR-69, FR-70

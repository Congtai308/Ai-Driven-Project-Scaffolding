# Agent thiết kế chuyên biệt (Design Module) (`design`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Thiết kế endpoint, trang, seed của từng module theo bộ ngữ cảnh đúng kiểu bài toán và đúng mẫu kiến trúc.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`architecture`, `domain`, `spec`, `acceptance`

## Ghi (chỉ Agent này được ghi)

`module:*`

## Luồng xử lý

1. Nạp bộ ngữ cảnh của kiểu bài toán của module (quản lý dữ liệu, luồng có trạng thái, báo cáo, phân quyền, …).
2. Bảng dữ liệu lấy đúng từ điển dữ liệu của Mô hình nghiệp vụ (không thiết kế lại), chỉ thêm phần đăng nhập còn thiếu; tài khoản dùng thử mỗi vai trò một tài khoản.
3. Lượt nền (một lời gọi nhỏ): quy ước API, mặc định nghiệp vụ, phần chung giao diện, hợp đồng và trang đăng nhập.
4. API từng module: mỗi module một lời gọi, nhận requirement, bảng, quy tắc của chính module và danh sách gọn endpoint đã có; module cùng tầng phụ thuộc chạy song song (tối đa 4 lời gọi cùng lúc). Không lời gọi nào chạm trần token dù đề lớn.
5. Trang từng module: mỗi module một lời gọi, thấy endpoint của mọi module; code ghép, bỏ endpoint/route trùng, ghép thành một bản thiết kế như trước.
6. Cổng G2 trượt: code gán từng lỗi về module (id endpoint, route, mã requirement, vị trí trang) và chỉ hỏi lại module đó; module khác dùng kết quả đã có. Yêu cầu bổ sung chỉ thiết kế lại module bị ảnh hưởng và module mới.
7. Ghi plan của module.

## Cổng kiểm

- G2: mỗi module chỉ dùng phần mình sở hữu, đúng quy tắc phụ thuộc của mẫu kiến trúc, mỗi bảng ứng với một entity của mô hình nghiệp vụ.

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Cần khái niệm nghiệp vụ mới thì gửi phiếu cho Mô hình nghiệp vụ; hợp đồng chung sai thì gửi Agent Kiến trúc.

## Song song

Tối đa 4 lời gọi cùng lúc, mỗi module một việc.

## Mục SRS

FR-07, FR-27, FR-66

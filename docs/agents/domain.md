# Mô hình nghiệp vụ (`domain`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Từ điển dữ liệu, vai trò và quyền, quy tắc nghiệp vụ, vòng đời trạng thái, mỗi phần tử có mã chuẩn.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`spec`

## Ghi (chỉ Agent này được ghi)

`domain`

## Luồng xử lý

1. Đọc chức năng đã duyệt và requirements.
2. Lập từ điển dữ liệu (entity, trường, kiểu nghiệp vụ, ràng buộc), ma trận vai trò và quyền, quy tắc nghiệp vụ, vòng đời trạng thái.
3. Gán mã chuẩn ROLE-, ENT-, BR-, ST- cho từng phần tử và tính glossaryHash.

## Cổng kiểm

- Mọi mã tham chiếu tồn tại, vai trò nào cũng có quyền, trạng thái nào cũng có đường đi.

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).

## Phiếu

- Nhận phiếu khi Design cần khái niệm nghiệp vụ mới (Design không tự thêm).
- Thấy lỗi trong dữ liệu của Agent khác thì gửi phiếu cho Agent sở hữu, không tự vá (sửa tại nguồn).

## Song song

Song song với Spec viết requirements.

## Mục SRS

FR-47

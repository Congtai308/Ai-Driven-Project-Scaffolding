# Nhật ký thay đổi

## Chưa phát hành
- Tự kiểm và cài bản thử nghiệm mới từ GitHub Releases, có kiểm checksum.
- Kiểm đăng nhập Claude hoặc API key ở màn Kiểm tra môi trường.
- Máy 16 GB báo 15,x GB vẫn đạt mục RAM.
- Agent tổng điều phối đội Agent ở tiến trình con; màn M3 hiển thị bước, cổng, việc, phiếu; lệnh "AIPSO: Chạy thử đội Agent (Agent giả)".
- Cầu nối AI cho đội Agent: gói Claude hoặc API key, model theo gói nhanh và Settings (kiểm theo bảng năng lực, model sai thì không chạy), cache kết quả, ghi token mỗi lời gọi; AI chưa dùng được thì tạm dừng và báo cần làm gì. Lệnh "AIPSO: Thử kết nối AI".
- M9 có khối "AI và model": nguồn AI, gói nhanh, model từng Agent kèm kết quả kiểm, nút "Thử kết nối AI" và kết quả lần thử gần nhất.
- M3 hiện token vào, ra và số lần trúng cache của từng việc, dòng tổng có tỉ lệ cache.
- M0 Tất cả dự án: lọc, tìm, tiến độ 4 bước, việc cần làm tiếp, mở thư mục; thư mục mất thì tìm lại, gỡ hoặc khôi phục từ bản sao.
- M1 Dự án mới: đề tài, thư mục, tài liệu yêu cầu hoặc bộ tri thức, model từng Agent, phong cách giao diện, cách chạy, ngân sách (để trống = không giới hạn); tạo `.aipso/`.
- M7 Usage & hạn mức: biểu đồ token theo ngày, theo model, Agent, dự án; hạn mức tháng, cảnh báo trên thanh trạng thái, hết hạn mức thì không cho chạy mới.
- Sao lưu `.aipso/` sau mỗi lần chạy vào globalStorage; mở thư mục mất `.aipso/` thì hỏi khôi phục.
- Tạm dừng thì bước đang dở ghi là "tạm dừng"; dự án chạy thử tự dọn các lần chạy cũ theo `aipso.backup.maxRuns`.

## 0.1.0
- Khung extension: lệnh, Settings, khung bên điều hướng, tab chính dùng chung, tab riêng M3/M8.
- Lớp lưu trữ `.aipso/` và kiểm tra môi trường.

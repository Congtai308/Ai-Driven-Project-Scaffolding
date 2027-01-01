# S2-150 Tài liệu bàn giao, kiểm thử, lỗi dễ hiểu, bước tiếp theo

Không phần nào gọi AI. Không đổi luồng 4 bước của đội Agent.

| # | Yêu cầu | Làm thế nào | Nằm ở đâu |
|---|---|---|---|
| 1 | Hướng dẫn sử dụng một file HTML | Dựng từ blueprint của web đã làm, theo vai trò, nút Trước/Sau, ảnh lấy từ mockup đã duyệt | `docs/HUONG-DAN-SU-DUNG.html` trong khung |
| 2 | Tiêu chí kiểm thử | Mỗi tiêu chí ghi: dựa vào đâu, ngưỡng đạt, kết quả | tab **Kiểm thử** và đầu báo cáo |
| 3 | Test report | Nút chạy lại lint, typecheck, build, test; nút xuất báo cáo | `docs/BAO-CAO-KIEM-THU.html` |
| 4 | Hướng dẫn deploy | Từng bước: thử trên máy, máy chủ, biến môi trường, CSDL, tên miền, chi phí, lỗi thường gặp | `docs/HUONG-DAN-DEPLOY.html` |
| 5 | Lỗi dễ hiểu | Đổi dòng lỗi thành: lỗi gì, ảnh hưởng gì, nút sửa; log gốc thu gọn | màn Đội Agent |
| 6 | Bước tiếp theo | Thanh một nút chính ở màn còn thiếu hoặc nút nằm cuối trang | Kết quả, Chức năng & hỏi lại, Duyệt giao diện |

Ba file HTML được commit riêng trong git của khung (`docs: …`) để lần build sau không coi là Agent sửa ngoài vùng.
Chạy kiểm thử và xuất tài liệu bị chặn khi đội Agent đang chạy.

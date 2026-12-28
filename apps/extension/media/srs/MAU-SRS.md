# Đặc tả yêu cầu phần mềm (SRS) – <Tên dự án>

> **Mẫu SRS chuẩn của AIPSO.** Điền đủ các mục dưới đây thì đội Agent ít phải hỏi lại, ít phải tự chọn mặc định, và web
> build ra đúng ý bạn hơn. Mục nào chưa biết thì ghi "Chưa chốt: …" ở mục 13, đừng bỏ trống mà không nói gì.
>
> **Viết sao cho AI hiểu đúng**
> - Dùng **con số** thay cho chữ mơ hồ: "tối đa 200 ký tự", "trang mở dưới 2 giây", "mỗi trang 20 bài".
>   Không dùng: *nhanh, dễ dùng, thân thiện, phù hợp, hợp lý, tối ưu, linh hoạt, đẹp, một số, khoảng, v.v., nếu cần, tùy chọn*.
> - Thông báo lỗi và thành công viết **nguyên văn** trong ngoặc kép: "Email đã được dùng".
> - Mỗi chức năng một mã **F01, F02…**, mỗi vai trò một mã **ROLE-…**, mỗi quy tắc một mã **BR-01…**.
> - Chỉ ghi những gì web cần làm. Việc để giai đoạn sau ghi ở mục 12 (Lộ trình), AIPSO sẽ chừa chỗ trong kiến trúc.
> - Lưu file dạng Markdown (.md), Word (.docx) hoặc PDF rồi chọn ở màn "Dự án mới" → "Tài liệu".

---

## 1. Giới thiệu

| Mục | Nội dung |
|---|---|
| Tên dự án | <Tên ngắn, ví dụ: Quán Cà Phê Mộc> |
| Loại hệ thống | <Bán hàng / Đặt lịch / Tin tức / Quản lý nội bộ / Học tập / …> |
| Mục tiêu | <Một câu: web giúp ai làm được việc gì> |
| Người dùng chính | <Ví dụ: khách mua mang đi, nhân viên quầy, chủ quán> |
| Quy mô | <Số người dùng cùng lúc, số bản ghi dự kiến, ví dụ: 200 người cùng lúc, 5.000 sản phẩm> |
| Ngoài phạm vi | <Những việc web KHÔNG làm, ví dụ: không thanh toán online, không ứng dụng di động> |

## 2. Vai trò và tài khoản (K1)

| Mã vai trò | Tên | Ai tạo tài khoản | Được làm gì (tóm tắt) |
|---|---|---|---|
| ROLE-GUEST | Khách chưa đăng nhập | Không có tài khoản | <Xem …> |
| ROLE-CUSTOMER | <Người dùng cuối> | <Tự đăng ký / Quản trị cấp> | <…> |
| ROLE-STAFF | <Nhân viên> | <Quản trị cấp> | <…> |
| ROLE-ADMIN | Quản trị | <Có sẵn khi cài (dữ liệu mẫu)> | <Toàn quyền> |

- Đăng nhập bằng: <email + mật khẩu>. Mật khẩu: <tối thiểu 8 ký tự, có chữ và số>.
- Hết phiên đăng nhập sau: <8 giờ>. Quên mật khẩu: <gửi link đặt lại qua email, link hết hạn sau 30 phút / không có>.
- Khóa tài khoản: <quản trị khóa được / sai mật khẩu 5 lần thì khóa 15 phút / không có>.

## 3. Danh sách chức năng

| Mã | Tên chức năng | Vai trò dùng | Mô tả ngắn | Ưu tiên (Must/Should/Could) |
|---|---|---|---|---|
| F01 | <Đăng ký tài khoản> | ROLE-GUEST | <…> | Must |
| F02 | <…> | <…> | <…> | Must |
| F03 | <…> | <…> | <…> | Should |

> Must: bắt buộc có ở bản đầu. Should: nên có. Could: có thì tốt. Không giới hạn số chức năng; từ 100 chức năng trở lên
> AIPSO cảnh báo thời gian chạy.

## 4. Đặc tả từng chức năng

Mỗi chức năng ở mục 3 một mục như mẫu dưới.

### F01 – <Tên chức năng>

- **Vai trò:** <ROLE-…>
- **Điều kiện trước:** <Ví dụ: chưa đăng nhập>
- **Luồng chính:**
  1. <Người dùng mở trang … >
  2. <Nhập … , bấm "…">
  3. <Hệ thống …>
- **Kết quả:** <Điều người dùng thấy được, ví dụ: chuyển về trang chủ, hiện "Đăng ký thành công">
- **Lỗi và thông báo (nguyên văn):**

  | Trường hợp | Thông báo |
  |---|---|
  | <Email đã có> | "<Email đã được dùng>" |
  | <Mật khẩu ngắn> | "<Mật khẩu tối thiểu 8 ký tự>" |

- **Ràng buộc (có số):** <Họ tên 2–50 ký tự; email đúng định dạng; …>
- **Danh sách (nếu chức năng hiện danh sách, K5):** tìm theo <…>; lọc theo <…>; sắp xếp <mới nhất trước>; mỗi trang <20> dòng.

## 5. Dữ liệu (K2)

Mỗi bảng một mục. Không cần ghi cột id, ngày tạo, ngày sửa (AIPSO tự thêm).

### Bảng <Tên bảng> (ví dụ: Sản phẩm)

| Trường | Kiểu (chữ / chữ dài / số nguyên / tiền / đúng-sai / ngày giờ / danh sách giá trị / tham chiếu) | Bắt buộc | Giới hạn | Ghi chú |
|---|---|---|---|---|
| <Tên> | chữ | Có | 2–100 ký tự | Không trùng |
| <Giá> | tiền | Có | 1.000–10.000.000 đ | Số nguyên, đơn vị đồng |
| <Trạng thái> | danh sách giá trị | Có | Đang bán, Ngừng bán | Mặc định: Đang bán |
| <Danh mục> | tham chiếu bảng Danh mục | Có | | |

**Dữ liệu mẫu để dùng thử:** <ví dụ: 3 danh mục, 12 sản phẩm, 1 tài khoản quản trị admin@demo.vn / Demo@123, 2 tài khoản khách>

## 6. Trạng thái và quy tắc nghiệp vụ (K3)

**Vòng đời trạng thái** (nếu có, ví dụ Đơn hàng):

| Từ | Sang | Ai làm | Khi nào |
|---|---|---|---|
| Chờ xác nhận | Đã xác nhận | ROLE-STAFF | <Bấm "Xác nhận"> |
| Chờ xác nhận | Đã hủy | ROLE-CUSTOMER | <Chỉ trong 15 phút sau khi đặt> |

**Quy tắc nghiệp vụ** (có số cụ thể):

| Mã | Quy tắc |
|---|---|
| BR-01 | <Mỗi đơn tối đa 20 món> |
| BR-02 | <Mã giảm giá chỉ dùng 1 lần mỗi tài khoản> |

> Quy tắc đụng nhiều chức năng ghi thêm "Áp cho: F05, F09" đủ mọi chức năng chịu ảnh hưởng, kèm nút hay màn nào bị ẩn hoặc khóa. Chức năng dựa vào chức năng khác ghi "Dựa vào: Fxx" ở mục 4.

## 7. Màn hình và điều hướng (K4)

| Trang | Đường dẫn gợi ý | Ai vào được | Có gì / sau khi xong đi đâu |
|---|---|---|---|
| Trang chủ | / | Mọi người | <…> |
| <Đăng nhập> | /login | ROLE-GUEST | <Xong thì về trang chủ> |
| <…> | <…> | <…> | <…> |

- Danh sách trống thì hiện: "<Chưa có … >" kèm nút <…>.
- Trang không tồn tại (404): "<Không tìm thấy trang>" kèm nút về trang chủ.
- Menu chính gồm: <…>.

## 8. Thông báo và phản hồi (K6)

- Thành công: <hiện thông báo góc màn hình 3 giây>.
- Báo khi có việc mới: <ví dụ: nhân viên thấy đơn mới trong 10 giây / email cho quản trị / không có>.
- Email gửi đi (nếu có): <đặt lại mật khẩu, xác nhận đơn, …>.

## 9. Quản trị và cấu hình (K7)

- Ai sửa dữ liệu nền (danh mục, bảng giá, …): <ROLE-ADMIN>.
- Cài đặt hệ thống quản trị chỉnh được: <tên cửa hàng, giờ mở cửa, phí giao hàng, …>.
- Nhật ký thao tác: <ghi ai sửa gì, lúc nào / không cần>.

## 10. Giao diện và trải nghiệm (K8)

- Phong cách: <tối giản / ấm cúng / doanh nghiệp / bán hàng>. Màu chủ đạo (nếu có): <#…>.
- Dùng tốt trên điện thoại (rộng 390 px) và máy tính (rộng 1440 px).
- Định dạng: tiền "35.000đ", ngày "17/12/2026", giờ 24h "14:30".
- Dùng được bằng bàn phím; chữ tương phản đủ đọc.

## 11. Yêu cầu phi chức năng (K9)

| Mã | Loại | Yêu cầu | Số đo |
|---|---|---|---|
| NFR-01 | Hiệu năng | Trang danh sách mở xong | dưới 2 giây với 1.000 bản ghi |
| NFR-02 | Quy mô | Số người dùng cùng lúc | 200 |
| NFR-03 | Bảo mật | Mật khẩu lưu dạng băm; giới hạn đăng nhập sai | 5 lần / 15 phút |
| NFR-04 | Sẵn sàng | <…> | <…> |

## 12. Vận hành và lộ trình (K10)

- Múi giờ: <Asia/Ho_Chi_Minh>. Sao lưu dữ liệu: <hằng ngày / không cần ở bản đầu>.
- **Chức năng để giai đoạn sau** (AIPSO chừa chỗ trong kiến trúc, chưa làm ở bản này):

  | Tên | Mô tả ngắn | Phụ thuộc chức năng |
  |---|---|---|
  | <Tích điểm thành viên> | <Cộng điểm theo đơn hàng> | <F06> |

## 13. Giả định và câu hỏi còn mở

- <Chưa chốt: có thanh toán online không? Mặc định: không.>
- <Giả định: khách chỉ đặt món tại một chi nhánh.>

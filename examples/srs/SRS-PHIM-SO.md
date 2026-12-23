# Đặc tả yêu cầu phần mềm (SRS) – Phím Số

## 1. Giới thiệu

| Mục | Nội dung |
|---|---|
| Tên dự án | Phím Số |
| Loại hệ thống | Bán hàng (sản phẩm số: key bản quyền, tool, mã nguồn, tài khoản dịch vụ, gói API) |
| Mục tiêu | Khách tự mua sản phẩm số, chuyển khoản, rồi nhận key hoặc link tải trong 10 giây sau khi hệ thống ghi nhận tiền; chủ cửa hàng quản lý kho key, đơn và doanh thu ở một nơi |
| Người dùng chính | Khách mua sản phẩm số; quản trị cửa hàng |
| Quy mô | 200 người dùng cùng lúc, 1.000 sản phẩm, 100.000 key, 50.000 đơn |
| Ngoài phạm vi | Nhà cung cấp bên thứ ba, ví nội bộ, tiếp thị liên kết, gia hạn tự động, gửi email, tải file lên máy chủ, ứng dụng di động, hóa đơn thuế |

Bản này có một người bán là chủ cửa hàng. Sản phẩm đăng bán phải có quyền phân phối hợp pháp (BR-20).

### 1.1. Ràng buộc kỹ thuật

- Web gồm frontend React, backend NestJS, Prisma, PostgreSQL, chạy bằng Docker. Không dùng Next.js.
- Không gọi dịch vụ ngoài khi chạy thử, trừ ảnh mã QR chuyển khoản. Không tải được ảnh QR thì trang thanh toán vẫn đủ thông tin chữ để chuyển khoản.
- Mã hóa, băm và chữ ký dùng thư viện crypto có sẵn của Node.js, không cài thêm gói.

## 2. Vai trò và tài khoản

| Mã vai trò | Tên | Ai tạo tài khoản | Được làm gì |
|---|---|---|---|
| ROLE-GUEST | Khách chưa đăng nhập | Không có tài khoản | Xem trang chủ, danh sách, chi tiết sản phẩm, đánh giá đã hiện; đăng ký; đăng nhập |
| ROLE-CUSTOMER | Khách hàng | Tự đăng ký | Mọi quyền xem của khách chưa đăng nhập; giỏ hàng, đặt hàng, thanh toán, nhận sản phẩm, đánh giá, gửi hỗ trợ. Chỉ thấy dữ liệu của chính mình |
| ROLE-ADMIN | Quản trị | Có sẵn khi cài (dữ liệu mẫu) | Toàn bộ khu quản trị. Không mua hàng bằng tài khoản quản trị |

- Hệ thống có đúng ba vai trò trên.
- Đăng nhập bằng email và mật khẩu.
- Quên mật khẩu: khách liên hệ cửa hàng, quản trị cấp mật khẩu tạm (FR-31). Bản này không gửi email.
- Tài khoản bị khóa không đăng nhập được. Phiên đang mở của tài khoản đó bị từ chối ở lần gọi API kế tiếp.

## 3. Danh sách chức năng

Mỗi mã FR là đúng một chức năng. Cột Module là nhóm nghiệp vụ.

| Mã | Tên chức năng | Module | Vai trò dùng | Ưu tiên |
|---|---|---|---|---|
| FR-01 | Đăng ký tài khoản | auth | ROLE-GUEST | Must |
| FR-02 | Đăng nhập | auth | ROLE-GUEST | Must |
| FR-03 | Đăng xuất | auth | ROLE-CUSTOMER, ROLE-ADMIN | Must |
| FR-04 | Cập nhật hồ sơ | auth | ROLE-CUSTOMER, ROLE-ADMIN | Must |
| FR-05 | Đổi mật khẩu | auth | ROLE-CUSTOMER, ROLE-ADMIN | Must |
| FR-06 | Xem trang chủ | catalog | ROLE-GUEST, ROLE-CUSTOMER | Must |
| FR-07 | Tìm sản phẩm | catalog | ROLE-GUEST, ROLE-CUSTOMER | Must |
| FR-08 | Xem chi tiết sản phẩm | catalog | ROLE-GUEST, ROLE-CUSTOMER | Must |
| FR-09 | Quản lý giỏ hàng | cart | ROLE-CUSTOMER | Must |
| FR-10 | Áp mã giảm giá | promotions | ROLE-CUSTOMER | Must |
| FR-11 | Đặt hàng | orders | ROLE-CUSTOMER | Must |
| FR-12 | Thanh toán đơn hàng | payments | ROLE-CUSTOMER | Must |
| FR-13 | Nhận webhook thanh toán | payments | ROLE-GUEST | Must |
| FR-14 | Giao sản phẩm tự động | delivery | ROLE-CUSTOMER | Must |
| FR-15 | Xem sản phẩm đã mua | delivery | ROLE-CUSTOMER | Must |
| FR-16 | Xem đơn hàng của tôi | orders | ROLE-CUSTOMER | Must |
| FR-17 | Hủy đơn chờ thanh toán | orders | ROLE-CUSTOMER | Must |
| FR-18 | Tự hủy đơn quá hạn | orders | ROLE-CUSTOMER | Must |
| FR-19 | Đánh giá sản phẩm | reviews | ROLE-CUSTOMER | Must |
| FR-20 | Gửi yêu cầu hỗ trợ | support | ROLE-CUSTOMER | Must |
| FR-21 | Xem thông báo | notifications | ROLE-CUSTOMER, ROLE-ADMIN | Must |
| FR-22 | Xem bảng điều khiển | reports | ROLE-ADMIN | Must |
| FR-23 | Quản lý danh mục | catalog | ROLE-ADMIN | Must |
| FR-24 | Quản lý sản phẩm | catalog | ROLE-ADMIN | Must |
| FR-25 | Quản lý gói bán | catalog | ROLE-ADMIN | Must |
| FR-26 | Nhập key vào kho | inventory | ROLE-ADMIN | Must |
| FR-27 | Quản lý kho key | inventory | ROLE-ADMIN | Must |
| FR-28 | Quản lý đơn hàng | orders | ROLE-ADMIN | Must |
| FR-29 | Xác nhận thanh toán thủ công | payments | ROLE-ADMIN | Must |
| FR-30 | Hoàn tiền đơn hàng | orders | ROLE-ADMIN | Must |
| FR-31 | Quản lý khách hàng | auth | ROLE-ADMIN | Must |
| FR-32 | Quản lý mã giảm giá | promotions | ROLE-ADMIN | Must |
| FR-33 | Kiểm duyệt đánh giá | reviews | ROLE-ADMIN | Must |
| FR-34 | Xử lý yêu cầu hỗ trợ | support | ROLE-ADMIN | Must |
| FR-35 | Đổi key lỗi | delivery | ROLE-ADMIN | Must |
| FR-36 | Đối soát giao dịch | payments | ROLE-ADMIN | Must |
| FR-37 | Xem báo cáo doanh thu | reports | ROLE-ADMIN | Must |
| FR-38 | Xem nhật ký quản trị | audit | ROLE-ADMIN | Must |
| FR-39 | Cấu hình cửa hàng | settings | ROLE-ADMIN | Must |

## 4. Đặc tả chức năng của khách

Quy ước chung cho mọi chức năng:

- Trường bắt buộc bỏ trống báo "Vui lòng nhập đủ thông tin bắt buộc" ngay dưới trường đó. Kiểm dữ liệu ở cả frontend và backend.
- Chưa đăng nhập mà mở trang cần đăng nhập: chuyển tới /login, đăng nhập xong quay lại trang đang mở.
- Sai vai trò: API trả mã 403, "Bạn không có quyền thực hiện thao tác này".
- Dữ liệu của người khác hoặc không tồn tại: API trả mã 404, "Không tìm thấy dữ liệu".
- Mỗi trang có đủ ba trạng thái: đang tải (khung xương), lỗi ("Có lỗi xảy ra, vui lòng thử lại" kèm nút "Thử lại"), có dữ liệu.

### FR-01 – Đăng ký tài khoản

- **Vai trò:** ROLE-GUEST
- **Luồng chính:**
  1. Khách mở /register, nhập họ tên, email, mật khẩu, nhập lại mật khẩu.
  2. Khách bấm "Đăng ký".
  3. Hệ thống tạo tài khoản ROLE-CUSTOMER trạng thái Hoạt động và đăng nhập luôn.
- **Kết quả:** chuyển về trang chủ, hiện "Đăng ký thành công".
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Email đã có | "Email đã được dùng" |
  | Email sai định dạng | "Email không đúng định dạng" |
  | Mật khẩu dưới 8 ký tự hoặc thiếu chữ, thiếu số | "Mật khẩu tối thiểu 8 ký tự, có chữ cái và chữ số" |
  | Nhập lại không khớp | "Mật khẩu nhập lại không khớp" |

- **Ràng buộc:** họ tên 2–50 ký tự; email tối đa 254 ký tự, lưu chữ thường; mật khẩu 8–64 ký tự, có ít nhất 1 chữ cái và 1 chữ số.

### FR-02 – Đăng nhập

- **Vai trò:** ROLE-GUEST
- **Luồng chính:**
  1. Người dùng mở /login, nhập email, mật khẩu, bấm "Đăng nhập".
  2. Hệ thống kiểm tài khoản và mở phiên.
- **Kết quả:** ROLE-CUSTOMER về trang trước đó hoặc trang chủ; ROLE-ADMIN vào /admin. Hiện "Đăng nhập thành công".
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Sai email hoặc mật khẩu | "Email hoặc mật khẩu không đúng" |
  | Tài khoản bị khóa | "Tài khoản đã bị khóa, vui lòng liên hệ cửa hàng" |
  | Vượt giới hạn số lần gọi (NFR-05) | "Bạn gửi quá nhiều yêu cầu, vui lòng thử lại sau" |

- **Ràng buộc:** tài khoản bị khóa chỉ nhận thông báo khóa khi nhập đúng mật khẩu.

### FR-03 – Đăng xuất

- **Vai trò:** ROLE-CUSTOMER, ROLE-ADMIN
- **Luồng chính:** bấm tên ở góc phải, chọn "Đăng xuất"; hệ thống hủy phiên.
- **Kết quả:** về trang chủ, hiện "Đã đăng xuất". Giỏ hàng của khách vẫn còn ở lần đăng nhập sau.

### FR-04 – Cập nhật hồ sơ

- **Vai trò:** ROLE-CUSTOMER, ROLE-ADMIN
- **Luồng chính:** mở /profile, sửa họ tên, số điện thoại, bấm "Lưu thay đổi". Email chỉ xem, không sửa.
- **Kết quả:** hiện "Đã cập nhật hồ sơ".
- **Lỗi và thông báo:** số điện thoại sai: "Số điện thoại không hợp lệ".
- **Ràng buộc:** họ tên 2–50 ký tự; số điện thoại không bắt buộc, nếu có thì đúng 10 chữ số và bắt đầu bằng 0.

### FR-05 – Đổi mật khẩu

- **Vai trò:** ROLE-CUSTOMER, ROLE-ADMIN
- **Luồng chính:** ở /profile, nhập mật khẩu hiện tại, mật khẩu mới, nhập lại, bấm "Đổi mật khẩu".
- **Kết quả:** hiện "Đã đổi mật khẩu". Các phiên khác của tài khoản bị hủy, phiên hiện tại giữ nguyên.
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Sai mật khẩu hiện tại | "Mật khẩu hiện tại không đúng" |
  | Mật khẩu mới trùng mật khẩu cũ | "Mật khẩu mới phải khác mật khẩu hiện tại" |
  | Mật khẩu mới không đạt | "Mật khẩu tối thiểu 8 ký tự, có chữ cái và chữ số" |

### FR-06 – Xem trang chủ

- **Vai trò:** ROLE-GUEST, ROLE-CUSTOMER
- **Luồng chính:** mở /. Trang có, theo thứ tự: khối giới thiệu kèm ô tìm kiếm; các danh mục đang hiện; 8 sản phẩm nổi bật; 8 sản phẩm bán chạy; 8 sản phẩm mới; ba cam kết (giao tự động sau khi nhận tiền, đổi key lỗi trong thời hạn bảo hành, hỗ trợ qua yêu cầu trên web).
- **Kết quả:** bấm danh mục mở danh sách đã lọc theo danh mục đó; bấm sản phẩm mở trang chi tiết.
- **Ràng buộc:** bán chạy xếp theo số lượng đã bán giảm dần, bằng nhau thì mã sản phẩm nhỏ trước. Chỉ hiện sản phẩm Đang bán. Khối không có sản phẩm thì ẩn cả khối.

### FR-07 – Tìm sản phẩm

- **Vai trò:** ROLE-GUEST, ROLE-CUSTOMER
- **Luồng chính:** mở /products, nhập từ khóa, chọn bộ lọc. Danh sách đổi ngay, bộ lọc nằm trên địa chỉ trang để chia sẻ được.
- **Danh sách:** tìm theo tên sản phẩm, mô tả ngắn, không phân biệt hoa thường; lọc theo danh mục, loại sản phẩm, giá từ – giá đến, còn hàng; sắp xếp mới nhất (mặc định), giá thấp đến cao, giá cao đến thấp, bán chạy; mỗi trang 12 sản phẩm.
- **Thẻ sản phẩm:** ảnh, tên, loại, giá thấp nhất của các gói dạng "Từ 99.000đ" (một gói thì "99.000đ"), điểm đánh giá trung bình, số đã bán, nhãn "Hết hàng" khi mọi gói hết hàng.
- **Kết quả rỗng:** "Không tìm thấy sản phẩm nào" kèm nút "Xóa bộ lọc".
- **Lỗi và thông báo:** giá từ lớn hơn giá đến: "Giá từ phải nhỏ hơn hoặc bằng giá đến".
- **Ràng buộc:** từ khóa tối đa 100 ký tự. Giá dùng để lọc và sắp xếp là giá thấp nhất của các gói Đang bán.

### FR-08 – Xem chi tiết sản phẩm

- **Vai trò:** ROLE-GUEST, ROLE-CUSTOMER
- **Luồng chính:** mở /products/:slug. Trang có ảnh, tên, loại, danh mục, mô tả ngắn, mô tả chi tiết, hướng dẫn sử dụng, danh sách gói bán (tên gói, giá, thời hạn bảo hành, số còn lại), đánh giá đã hiện, 4 sản phẩm cùng danh mục.
- **Kết quả:** chọn gói và số lượng, bấm "Thêm vào giỏ" (FR-09) hoặc "Mua ngay" (thêm vào giỏ rồi mở /cart). Khách chưa đăng nhập bấm hai nút này thì chuyển tới /login.
- **Lỗi và thông báo:** sản phẩm không có hoặc Ngừng bán: trang 404 "Không tìm thấy sản phẩm".
- **Ràng buộc:** gói giao bằng key hiện "Còn N", N là số key Sẵn sàng của gói; gói giao bằng link hiện "Luôn có sẵn". Gói hết hàng thì khóa nút mua và ghi "Hết hàng". Không bao giờ trả nội dung key hay link tải ở API công khai (BR-07).

### FR-09 – Quản lý giỏ hàng

- **Vai trò:** ROLE-CUSTOMER
- **Luồng chính:** mở /cart, xem các dòng (sản phẩm, gói, đơn giá, số lượng, thành tiền), đổi số lượng, xóa dòng, xem tạm tính.
- **Kết quả:** thêm hàng hiện "Đã thêm vào giỏ hàng"; xóa hiện "Đã xóa khỏi giỏ hàng". Số trên biểu tượng giỏ là tổng số lượng.
- **Giỏ trống:** "Giỏ hàng của bạn đang trống" kèm nút "Xem sản phẩm".
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Số lượng vượt số key còn lại | "Chỉ còn N sản phẩm trong kho" (N là số còn lại) |
  | Số lượng ngoài 1–10 | "Số lượng từ 1 đến 10" |
  | Giỏ đã có 20 dòng khác nhau | "Giỏ hàng tối đa 20 sản phẩm khác nhau" |
  | Gói ngừng bán | "Sản phẩm hiện không còn bán" |

- **Ràng buộc:** thêm lại gói đã có thì cộng số lượng vào dòng cũ. Gói giao bằng link chỉ mua số lượng 1. Giá trong giỏ luôn là giá hiện tại của gói. Giỏ hàng không giữ chỗ key.

### FR-10 – Áp mã giảm giá

- **Vai trò:** ROLE-CUSTOMER
- **Luồng chính:** ở /cart, nhập mã, bấm "Áp dụng". Hệ thống kiểm điều kiện và hiện số tiền giảm, tổng phải trả.
- **Kết quả:** hiện "Đã áp dụng mã giảm giá". Có nút "Bỏ mã".
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Mã không có hoặc đang tắt | "Mã giảm giá không tồn tại" |
  | Chưa tới ngày bắt đầu hoặc đã qua ngày kết thúc | "Mã giảm giá không trong thời gian áp dụng" |
  | Hết lượt dùng | "Mã giảm giá đã hết lượt sử dụng" |
  | Khách đã dùng mã | "Bạn đã dùng mã giảm giá này" |
  | Tạm tính chưa đủ | "Đơn hàng chưa đạt giá trị tối thiểu để dùng mã" |

- **Ràng buộc:** mỗi đơn một mã; không phân biệt hoa thường; cách tính theo BR-04. Mã được kiểm lại lúc đặt hàng.

### FR-11 – Đặt hàng

- **Vai trò:** ROLE-CUSTOMER
- **Luồng chính:**
  1. Ở /cart khách tích "Tôi đồng ý với điều khoản mua hàng" và bấm "Đặt hàng".
  2. Hệ thống kiểm lại giá, tình trạng bán, tồn kho, mã giảm giá.
  3. Trong một giao dịch dữ liệu: tạo đơn Chờ thanh toán, chép tên và giá vào dòng đơn, chuyển đủ số key từ Sẵn sàng sang Giữ chỗ, ghi lượt dùng mã, xóa giỏ hàng.
- **Kết quả:** chuyển tới /orders/:code/payment.
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Giỏ trống (gồm cả bấm đặt hàng lần thứ hai) | "Giỏ hàng của bạn đang trống" |
  | Không đủ key | "Sản phẩm <tên sản phẩm> không đủ số lượng trong kho" |
  | Chưa đồng ý điều khoản | "Vui lòng đồng ý với điều khoản mua hàng" |
  | Đang có 3 đơn Chờ thanh toán | "Bạn đang có 3 đơn chờ thanh toán, vui lòng thanh toán hoặc hủy trước" |

- **Ràng buộc:** mã đơn dạng PS + 8 ký tự chữ hoa và số, không trùng, ví dụ PS7K2M9QXA. Hai khách cùng đặt key cuối thì đúng một người thành công (BR-01). Lỗi ở bất kỳ bước nào thì không có gì thay đổi.

### FR-12 – Thanh toán đơn hàng

- **Vai trò:** ROLE-CUSTOMER
- **Luồng chính:**
  1. Trang /orders/:code/payment hiện ảnh QR chuyển khoản, tên ngân hàng, số tài khoản, chủ tài khoản, số tiền, nội dung chuyển khoản là mã đơn, đồng hồ đếm ngược tới hạn thanh toán, nút "Sao chép" cạnh số tài khoản, số tiền và nội dung.
  2. Khách chuyển khoản. Trang hỏi trạng thái đơn mỗi 5 giây.
  3. Đơn chuyển sang Hoàn thành thì trang tự mở /orders/:code và hiện "Thanh toán thành công".
- **Chế độ thử:** khi cấu hình Chế độ thử đang bật và máy chủ không chạy ở môi trường production, trang có nút "Giả lập đã chuyển khoản". Nút này tạo giao dịch nguồn Giả lập đúng số tiền và đi qua đúng luồng xử lý của FR-13.
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Đơn đã hủy hoặc quá hạn | "Đơn hàng đã hết hạn thanh toán" |
  | Gọi giả lập khi Chế độ thử tắt | "Chế độ thử đang tắt" |

- **Ràng buộc:** hạn thanh toán 15 phút từ lúc đặt. Ảnh QR lấy theo địa chỉ https://img.vietqr.io/image/<mã ngân hàng>-<số tài khoản>-compact2.png?amount=<số tiền>&addInfo=<mã đơn>. Ảnh lỗi thì hiện "Không tải được mã QR, vui lòng chuyển khoản theo thông tin bên dưới".

### FR-13 – Nhận webhook thanh toán

- **Vai trò:** ROLE-GUEST (dịch vụ ngân hàng gọi, không đăng nhập, xác thực bằng chữ ký)
- **Luồng chính:**
  1. Dịch vụ gọi POST /api/payments/webhook với JSON: transactionId, amount, content, paidAt; header X-Signature.
  2. Hệ thống tính HMAC-SHA256 dạng hex của chuỗi "transactionId|amount|content|paidAt" với khóa webhook trong cấu hình, so với X-Signature bằng phép so sánh thời gian cố định.
  3. Hệ thống lưu giao dịch, tìm mã đơn trong content (không phân biệt hoa thường).
  4. Đơn Chờ thanh toán, còn hạn và amount bằng tổng phải trả: giao dịch thành Đã khớp, giao sản phẩm (FR-14).
  5. Trường hợp khác: giao dịch thành Cần đối soát kèm lý do, đơn giữ nguyên, quản trị nhận thông báo.
- **Kết quả:** trả mã 200 và { "received": true }.
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Thiếu hoặc sai chữ ký | Mã 401, "Chữ ký không hợp lệ"; không lưu giao dịch |
  | Thiếu trường hoặc amount không phải số nguyên dương | Mã 400, "Dữ liệu giao dịch không hợp lệ" |

- **Ràng buộc:** transactionId không trùng. Gọi lại cùng transactionId trả 200 và không xử lý lần hai (BR-03). Lý do đối soát là một trong: "Không tìm thấy đơn", "Sai số tiền", "Đơn không còn chờ thanh toán".

### FR-14 – Giao sản phẩm tự động

- **Vai trò:** ROLE-CUSTOMER (người nhận; hệ thống tự làm khi đơn được thanh toán bằng webhook, giả lập hoặc xác nhận thủ công)
- **Luồng chính:** trong một giao dịch dữ liệu:
  1. Chuyển đơn từ Chờ thanh toán sang Hoàn thành, ghi thời điểm thanh toán.
  2. Gói giao bằng key: chuyển đúng các key đang Giữ chỗ của đơn sang Đã bán, tạo một bản ghi giao hàng cho mỗi key.
  3. Gói giao bằng link: tạo một bản ghi giao hàng chứa link tải hiện tại của gói.
  4. Cộng số đã bán của sản phẩm, tạo thông báo cho khách và cho quản trị.
- **Kết quả:** khách nhận thông báo "Đơn <mã đơn> đã giao, xem sản phẩm đã mua".
- **Ràng buộc:** hai lời gọi thanh toán đồng thời cho một đơn chỉ giao một lần. Lỗi giữa chừng thì toàn bộ được hoàn lại, đơn vẫn Chờ thanh toán.

### FR-15 – Xem sản phẩm đã mua

- **Vai trò:** ROLE-CUSTOMER
- **Luồng chính:** mở /library, thấy danh sách sản phẩm đã giao: tên, gói, mã đơn, ngày mua, hạn bảo hành. Nội dung key che dạng "••••••••". Bấm "Hiện" để xem, "Sao chép" để chép, "Tải về" với gói giao bằng link.
- **Danh sách:** tìm theo tên sản phẩm, mã đơn; lọc theo loại sản phẩm; mới nhất trước; mỗi trang 12 dòng.
- **Kết quả rỗng:** "Bạn chưa mua sản phẩm nào" kèm nút "Xem sản phẩm".
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Đơn đã hoàn tiền | "Sản phẩm đã bị thu hồi do đơn hoàn tiền" |
  | Vượt 20 lượt tải | "Bạn đã dùng hết 20 lượt tải của sản phẩm này" |

- **Ràng buộc:** API danh sách không trả nội dung key. Nội dung chỉ trả khi chủ đơn bấm "Hiện" hoặc "Sao chép" (API riêng); lần xem đầu tiên ghi thời điểm. Mỗi lần bấm "Tải về" tính 1 lượt.

### FR-16 – Xem đơn hàng của tôi

- **Vai trò:** ROLE-CUSTOMER
- **Luồng chính:** mở /orders, bấm một đơn để xem /orders/:code gồm dòng hàng, tạm tính, giảm giá, tổng, trạng thái, mốc thời gian đặt, thanh toán, hủy, hoàn tiền.
- **Danh sách:** tìm theo mã đơn; lọc theo trạng thái; mới nhất trước; mỗi trang 12 đơn.
- **Kết quả:** đơn Chờ thanh toán có nút "Thanh toán", "Hủy đơn"; đơn Hoàn thành có nút "Xem sản phẩm đã mua".
- **Kết quả rỗng:** "Bạn chưa có đơn hàng nào" kèm nút "Xem sản phẩm".

### FR-17 – Hủy đơn chờ thanh toán

- **Vai trò:** ROLE-CUSTOMER
- **Luồng chính:** bấm "Hủy đơn", xác nhận trong hộp thoại "Bạn chắc chắn muốn hủy đơn này?". Hệ thống chuyển đơn sang Đã hủy, trả key Giữ chỗ về Sẵn sàng, trả lại lượt dùng mã giảm giá.
- **Kết quả:** hiện "Đã hủy đơn hàng".
- **Lỗi và thông báo:** đơn không ở Chờ thanh toán: "Chỉ hủy được đơn chờ thanh toán".

### FR-18 – Tự hủy đơn quá hạn

- **Vai trò:** ROLE-CUSTOMER (chủ đơn; hệ thống tự làm)
- **Luồng chính:** backend kiểm mỗi 60 giây; đơn Chờ thanh toán quá 15 phút được xử lý như FR-17 với lý do "Quá hạn thanh toán". Mở đơn quá hạn mà chưa tới lượt kiểm thì xử lý ngay lúc đọc.
- **Kết quả:** khách nhận thông báo "Đơn <mã đơn> đã hủy do quá hạn thanh toán".
- **Ràng buộc:** tiền tới sau khi đơn đã hủy thì giao dịch là Cần đối soát, đơn không tự mở lại.

### FR-19 – Đánh giá sản phẩm

- **Vai trò:** ROLE-CUSTOMER
- **Luồng chính:** ở trang chi tiết sản phẩm đã mua, chọn 1–5 sao, viết nhận xét, bấm "Gửi đánh giá".
- **Kết quả:** đánh giá ở trạng thái Chờ duyệt, hiện "Cảm ơn bạn, đánh giá đang chờ duyệt".
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Chưa có đơn Hoàn thành chứa sản phẩm | "Bạn cần mua sản phẩm trước khi đánh giá" |
  | Đã đánh giá | "Bạn đã đánh giá sản phẩm này" |
  | Nhận xét ngắn hoặc dài quá | "Nhận xét từ 10 đến 500 ký tự" |

- **Ràng buộc:** mỗi khách một đánh giá cho một sản phẩm. Điểm trung bình tính trên đánh giá Đã duyệt, làm tròn một chữ số thập phân.

### FR-20 – Gửi yêu cầu hỗ trợ

- **Vai trò:** ROLE-CUSTOMER
- **Luồng chính:** mở /support, bấm "Tạo yêu cầu", nhập tiêu đề, loại, nội dung, chọn đơn liên quan (không bắt buộc), bấm "Gửi". Mở yêu cầu để đọc và trả lời trong cùng luồng tin nhắn.
- **Danh sách:** lọc theo trạng thái; cập nhật gần nhất trước; mỗi trang 12 yêu cầu.
- **Kết quả:** hiện "Đã gửi yêu cầu hỗ trợ"; quản trị nhận thông báo. Khách trả lời yêu cầu Đã trả lời thì yêu cầu về Chờ xử lý.
- **Kết quả rỗng:** "Bạn chưa có yêu cầu hỗ trợ nào".
- **Lỗi và thông báo:** trả lời yêu cầu Đã đóng: "Yêu cầu hỗ trợ đã đóng".
- **Ràng buộc:** tiêu đề 5–120 ký tự; nội dung 10–2.000 ký tự; loại là một trong: Key lỗi, Thanh toán, Tư vấn, Khác. Loại Key lỗi bắt buộc chọn đơn; thiếu thì báo "Vui lòng chọn đơn hàng có key lỗi".

### FR-21 – Xem thông báo

- **Vai trò:** ROLE-CUSTOMER, ROLE-ADMIN
- **Luồng chính:** biểu tượng chuông hiện số chưa đọc, cập nhật mỗi 30 giây. Mở /notifications xem danh sách, bấm một thông báo thì đánh dấu đã đọc và mở trang liên quan; có nút "Đánh dấu tất cả đã đọc".
- **Danh sách:** mới nhất trước; mỗi trang 12 thông báo.
- **Kết quả rỗng:** "Bạn chưa có thông báo nào".

## 5. Đặc tả chức năng quản trị

Mọi trang quản trị nằm dưới /admin, chỉ ROLE-ADMIN vào được. Mọi thao tác tạo, sửa, xóa, đổi trạng thái ở mục này ghi nhật ký (FR-38). Thao tác xóa, khóa, hoàn tiền có hộp thoại xác nhận.

### FR-22 – Xem bảng điều khiển

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin, thấy: doanh thu hôm nay, doanh thu tháng này, số đơn Hoàn thành tháng này, số khách mới tháng này; biểu đồ doanh thu 7 ngày gần nhất; 5 đơn mới nhất; các gói còn dưới 5 key; số giao dịch Cần đối soát, số yêu cầu hỗ trợ Chờ xử lý, số đánh giá Chờ duyệt.
- **Kết quả:** bấm từng số mở đúng trang quản lý đã lọc sẵn.
- **Ràng buộc:** cách tính doanh thu theo BR-16. Chế độ thử đang bật thì đầu trang có dải cảnh báo "Chế độ thử đang bật: khách có thể giả lập thanh toán".

### FR-23 – Quản lý danh mục

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/categories; thêm, sửa, ẩn, hiện, xóa danh mục (tên, đường dẫn, mô tả, thứ tự).
- **Kết quả:** hiện "Đã lưu danh mục" hoặc "Đã xóa danh mục".
- **Lỗi và thông báo:** trùng tên: "Tên danh mục đã tồn tại"; xóa danh mục còn sản phẩm: "Danh mục đang có sản phẩm, không thể xóa".
- **Ràng buộc:** danh mục ẩn không hiện ở trang khách, sản phẩm bên trong vẫn tìm thấy được.

### FR-24 – Quản lý sản phẩm

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/products; thêm, sửa, đổi trạng thái, đánh dấu nổi bật.
- **Danh sách:** tìm theo tên; lọc theo danh mục, loại, trạng thái; mới nhất trước; mỗi trang 12 dòng.
- **Kết quả:** hiện "Đã lưu sản phẩm".
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Trùng đường dẫn | "Đường dẫn sản phẩm đã tồn tại" |
  | Bật Đang bán khi chưa có gói Đang bán | "Sản phẩm cần ít nhất 1 gói đang bán" |
  | Chưa xác nhận quyền phân phối | "Vui lòng xác nhận quyền phân phối sản phẩm" |

- **Ràng buộc:** ảnh là địa chỉ ảnh bắt đầu bằng https:// hoặc /images/; bỏ trống thì dùng ảnh mặc định theo loại. Không có thao tác xóa sản phẩm; ngừng bán thay cho xóa để giữ lịch sử đơn. Nội dung mô tả hiển thị dạng chữ thường, không chạy mã HTML.

### FR-25 – Quản lý gói bán

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** trong trang sửa sản phẩm, thêm và sửa gói: tên gói, giá, cách giao, link tải (khi giao bằng link), số ngày bảo hành, trạng thái.
- **Kết quả:** hiện "Đã lưu gói bán".
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Trùng tên gói trong cùng sản phẩm | "Tên gói đã tồn tại trong sản phẩm" |
  | Giao bằng link mà thiếu link | "Vui lòng nhập link tải" |
  | Đổi cách giao khi gói đã có key hoặc đã có đơn | "Không thể đổi cách giao của gói đã có key hoặc đơn hàng" |
  | Giá ngoài mức cho phép | "Giá từ 1.000đ đến 100.000.000đ" |

- **Ràng buộc:** mỗi sản phẩm tối đa 6 gói. Đổi giá không ảnh hưởng đơn đã đặt.

### FR-26 – Nhập key vào kho

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:**
  1. Mở /admin/inventory, chọn gói giao bằng key, dán danh sách, mỗi dòng một key, bấm "Nhập kho".
  2. Hệ thống bỏ dòng trống, bỏ khoảng trắng hai đầu, bỏ dòng trùng trong danh sách và trùng với kho của mọi gói.
  3. Hệ thống mã hóa rồi lưu các key mới ở trạng thái Sẵn sàng.
- **Kết quả:** hiện "Đã nhập A key, bỏ qua B dòng trùng" (A, B là số thật).
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Không có dòng hợp lệ | "Danh sách key đang trống" |
  | Quá 1.000 dòng | "Mỗi lần nhập tối đa 1.000 key" |
  | Có dòng dài quá 500 ký tự | "Dòng N dài quá 500 ký tự" (N là số thứ tự dòng đầu tiên bị lỗi) |

- **Ràng buộc:** dòng key có thể là mã kích hoạt, "tài khoản|mật khẩu" hoặc khóa API. Phát hiện trùng bằng mã băm HMAC-SHA256 của nội dung, không giải mã kho.

### FR-27 – Quản lý kho key

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** ở /admin/inventory xem danh sách key: gói, 4 ký tự cuối, trạng thái, ngày nhập, mã đơn; bấm "Khóa" với key Sẵn sàng, "Mở khóa" với key Đã khóa, "Xem" để hiện nội dung một key.
- **Danh sách:** tìm theo mã đơn, 4 ký tự cuối; lọc theo sản phẩm, gói, trạng thái; mới nhất trước; mỗi trang 12 dòng. Đầu trang có tổng số key theo từng trạng thái.
- **Kết quả:** hiện "Đã khóa key", "Đã mở khóa key". Mỗi lần "Xem" ghi nhật ký, nhật ký không chứa nội dung key.
- **Lỗi và thông báo:** khóa key không ở Sẵn sàng: "Chỉ khóa được key đang sẵn sàng".

### FR-28 – Quản lý đơn hàng

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/orders, xem danh sách, bấm một đơn để xem khách, dòng hàng, giao dịch, key đã giao (4 ký tự cuối), mốc thời gian, ghi chú nội bộ; sửa ghi chú nội bộ.
- **Danh sách:** tìm theo mã đơn, email khách; lọc theo trạng thái, từ ngày, đến ngày; mới nhất trước; mỗi trang 12 đơn.
- **Kết quả:** lưu ghi chú hiện "Đã lưu ghi chú".
- **Ràng buộc:** ghi chú nội bộ tối đa 500 ký tự, khách không thấy. Quản trị không sửa dòng hàng và giá của đơn.

### FR-29 – Xác nhận thanh toán thủ công

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** ở chi tiết đơn Chờ thanh toán bấm "Xác nhận đã nhận tiền", nhập mã giao dịch ngân hàng, xác nhận. Hệ thống tạo giao dịch nguồn Thủ công trạng thái Đã khớp và giao sản phẩm (FR-14).
- **Kết quả:** hiện "Đã xác nhận thanh toán", đơn thành Hoàn thành.
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Đơn không ở Chờ thanh toán | "Chỉ xác nhận được đơn chờ thanh toán" |
  | Mã giao dịch đã có | "Mã giao dịch đã được ghi nhận" |

- **Ràng buộc:** mã giao dịch 4–64 ký tự.

### FR-30 – Hoàn tiền đơn hàng

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** ở chi tiết đơn Hoàn thành bấm "Hoàn tiền", nhập lý do, xác nhận đã chuyển khoản trả khách. Hệ thống chuyển đơn sang Đã hoàn tiền, thu hồi quyền xem key và tải link của đơn, báo khách.
- **Kết quả:** hiện "Đã ghi nhận hoàn tiền".
- **Lỗi và thông báo:** đơn không ở Hoàn thành: "Chỉ hoàn tiền được đơn đã hoàn thành".
- **Ràng buộc:** hoàn toàn bộ tổng đơn; lý do 5–300 ký tự. Key của đơn hoàn tiền giữ trạng thái Đã bán, không bán lại. Web chỉ ghi nhận, việc chuyển tiền làm ở ngân hàng. Lượt dùng mã giảm giá không trả lại.

### FR-31 – Quản lý khách hàng

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/customers, xem danh sách (họ tên, email, số điện thoại, ngày đăng ký, số đơn Hoàn thành, tổng chi tiêu, trạng thái), xem đơn của khách, "Khóa", "Mở khóa", "Cấp mật khẩu tạm".
- **Danh sách:** tìm theo họ tên, email; lọc theo trạng thái; mới nhất trước; mỗi trang 12 dòng.
- **Kết quả:** "Đã khóa tài khoản", "Đã mở khóa tài khoản". Mật khẩu tạm gồm 12 ký tự ngẫu nhiên có chữ cái và chữ số, hiện đúng một lần; mọi phiên cũ của khách bị hủy.
- **Ràng buộc:** không khóa được tài khoản quản trị: "Không thể khóa tài khoản quản trị".

### FR-32 – Quản lý mã giảm giá

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/coupons; thêm, sửa, bật, tắt mã: mã, kiểu giảm, giá trị, giảm tối đa, đơn tối thiểu, tổng lượt, ngày bắt đầu, ngày kết thúc.
- **Danh sách:** tìm theo mã; lọc theo đang bật; mới nhất trước; mỗi trang 12 dòng; mỗi dòng có số lượt đã dùng.
- **Kết quả:** hiện "Đã lưu mã giảm giá".
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Trùng mã | "Mã giảm giá đã tồn tại" |
  | Phần trăm ngoài 1–90 | "Phần trăm giảm từ 1 đến 90" |
  | Ngày kết thúc trước ngày bắt đầu | "Ngày kết thúc phải sau ngày bắt đầu" |

- **Ràng buộc:** mã 4–20 ký tự gồm chữ cái không dấu và chữ số, lưu chữ hoa. Mã đã có lượt dùng thì chỉ sửa được tổng lượt, ngày kết thúc, bật hoặc tắt.

### FR-33 – Kiểm duyệt đánh giá

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/reviews; bấm "Duyệt" hoặc "Ẩn"; viết phản hồi của cửa hàng.
- **Danh sách:** lọc theo trạng thái, số sao; mới nhất trước; mỗi trang 12 dòng.
- **Kết quả:** "Đã duyệt đánh giá", "Đã ẩn đánh giá", "Đã lưu phản hồi". Phản hồi hiện dưới đánh giá ở trang sản phẩm.
- **Ràng buộc:** phản hồi tối đa 500 ký tự. Quản trị không sửa số sao và nhận xét của khách.

### FR-34 – Xử lý yêu cầu hỗ trợ

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/support, mở yêu cầu, đọc luồng tin nhắn, xem đơn liên quan, trả lời hoặc bấm "Đóng yêu cầu".
- **Danh sách:** tìm theo tiêu đề, email khách; lọc theo trạng thái, loại; yêu cầu Chờ xử lý lâu nhất trước; mỗi trang 12 dòng.
- **Kết quả:** "Đã gửi trả lời" và khách nhận thông báo; "Đã đóng yêu cầu".
- **Lỗi và thông báo:** trả lời yêu cầu Đã đóng: "Yêu cầu hỗ trợ đã đóng".
- **Ràng buộc:** nội dung trả lời 1–2.000 ký tự.

### FR-35 – Đổi key lỗi

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** ở chi tiết đơn Hoàn thành, chọn một key đã giao, bấm "Đổi key", nhập lý do. Trong một giao dịch dữ liệu: key cũ sang Lỗi, một key Sẵn sàng cùng gói sang Đã bán và gắn vào đúng bản ghi giao hàng đó, số lần đổi tăng 1.
- **Kết quả:** hiện "Đã đổi key"; khách nhận thông báo "Key trong đơn <mã đơn> đã được đổi" và thấy key mới ở /library.
- **Lỗi và thông báo:**

  | Trường hợp | Thông báo |
  |---|---|
  | Kho hết key của gói | "Kho không còn key để đổi" |
  | Quá hạn bảo hành | "Key đã hết thời hạn bảo hành" |
  | Sản phẩm giao bằng link | "Chỉ đổi được sản phẩm giao bằng key" |

- **Ràng buộc:** lý do 5–300 ký tự; hạn bảo hành giữ theo ngày thanh toán ban đầu.

### FR-36 – Đối soát giao dịch

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/payments, xem giao dịch (mã, số tiền, nội dung, nguồn, trạng thái, lý do, đơn, thời điểm). Với giao dịch Cần đối soát, bấm "Đánh dấu đã xử lý" và nhập ghi chú (ví dụ đã hoàn tiền cho khách).
- **Danh sách:** tìm theo mã giao dịch, nội dung, mã đơn; lọc theo trạng thái, nguồn, từ ngày, đến ngày; mới nhất trước; mỗi trang 12 dòng.
- **Kết quả:** hiện "Đã xử lý giao dịch".
- **Lỗi và thông báo:** giao dịch không ở Cần đối soát: "Giao dịch không cần đối soát".
- **Ràng buộc:** ghi chú 5–300 ký tự. Không sửa, không xóa được giao dịch. Việc này không giao hàng; muốn giao thì khách đặt đơn mới và quản trị dùng FR-29.

### FR-37 – Xem báo cáo doanh thu

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/reports, chọn từ ngày, đến ngày (mặc định 30 ngày gần nhất), thấy tổng doanh thu, số đơn, giá trị đơn trung bình, tổng giảm giá; biểu đồ và bảng theo ngày; 10 sản phẩm doanh thu cao nhất. Bấm "Tải CSV" để tải bảng theo ngày.
- **Kết quả rỗng:** "Không có dữ liệu trong thời gian đã chọn".
- **Lỗi và thông báo:** từ ngày sau đến ngày: "Từ ngày phải trước hoặc bằng đến ngày"; quá 366 ngày: "Chỉ xem được tối đa 366 ngày".
- **Ràng buộc:** doanh thu theo BR-16; giá trị trung bình làm tròn xuống tới đồng; CSV mã hóa UTF-8 có BOM để mở đúng dấu trong Excel. Ngày không có đơn vẫn có dòng với doanh thu 0.

### FR-38 – Xem nhật ký quản trị

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/audit-logs, xem ai làm gì, trên đối tượng nào, lúc nào.
- **Danh sách:** lọc theo hành động, người làm, từ ngày, đến ngày; mới nhất trước; mỗi trang 12 dòng.
- **Kết quả rỗng:** "Chưa có nhật ký nào".
- **Ràng buộc:** nhật ký chỉ xem, không sửa, không xóa. Không ghi mật khẩu, nội dung key, link tải, khóa webhook.

### FR-39 – Cấu hình cửa hàng

- **Vai trò:** ROLE-ADMIN
- **Luồng chính:** mở /admin/settings, sửa: tên cửa hàng, số điện thoại hỗ trợ, email hỗ trợ, mã ngân hàng, tên ngân hàng, số tài khoản, chủ tài khoản, điều khoản mua hàng, Chế độ thử; xem và bấm "Tạo khóa webhook mới".
- **Kết quả:** hiện "Đã lưu cấu hình"; tạo khóa hiện "Đã tạo khóa webhook mới", khóa cũ hết hiệu lực ngay.
- **Ràng buộc:** tên cửa hàng 2–60 ký tự; số tài khoản 6–19 chữ số; mã ngân hàng 2–20 ký tự gồm chữ cái và chữ số. Đầu trang khách, chân trang và trang thanh toán lấy theo cấu hình này. API công khai chỉ trả tên cửa hàng, liên hệ, điều khoản.

## 6. Dữ liệu

AIPSO tự thêm khóa chính, ngày tạo, ngày sửa. Tên trường ghi bằng tiếng Anh dạng camelCase.

### Bảng Người dùng (ENT-USER)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| email | Email | chữ | Có | tối đa 254 ký tự, không trùng |
| passwordHash | Mật khẩu đã băm | chữ | Có | tối đa 100 ký tự |
| fullName | Họ tên | chữ | Có | 2–50 ký tự |
| phone | Số điện thoại | chữ | Không | đúng 10 ký tự |
| role | Vai trò | danh sách giá trị | Có | ROLE-CUSTOMER, ROLE-ADMIN |
| status | Trạng thái | danh sách giá trị | Có | Giá trị: Hoạt động, Bị khóa; mặc định Hoạt động |
| sessionVersion | Số phiên bản phiên, tăng 1 để hủy phiên cũ | số nguyên | Có | mặc định 0 |

### Bảng Danh mục (ENT-CATEGORY)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| name | Tên | chữ | Có | 2–60 ký tự, không trùng |
| slug | Đường dẫn | chữ | Có | tối đa 80 ký tự, không trùng |
| description | Mô tả | chữ | Không | tối đa 300 ký tự |
| sortOrder | Thứ tự | số nguyên | Có | 0–999; mặc định 0 |
| visible | Đang hiện | đúng-sai | Có | mặc định đúng |

### Bảng Sản phẩm (ENT-PRODUCT)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| category | Danh mục | tham chiếu ENT-CATEGORY | Có | |
| name | Tên | chữ | Có | 3–120 ký tự |
| slug | Đường dẫn | chữ | Có | tối đa 140 ký tự, không trùng |
| productType | Loại | danh sách giá trị | Có | Giá trị: Key bản quyền, Tool, Mã nguồn, Tài khoản, Gói API |
| shortDescription | Mô tả ngắn | chữ | Có | 10–200 ký tự |
| description | Mô tả chi tiết | chữ dài | Có | 20–10.000 ký tự |
| guide | Hướng dẫn sử dụng | chữ dài | Không | tối đa 10.000 ký tự |
| imageUrl | Ảnh | chữ | Không | tối đa 500 ký tự |
| status | Trạng thái | danh sách giá trị | Có | Giá trị: Bản nháp, Đang bán, Ngừng bán; mặc định Bản nháp |
| featured | Nổi bật | đúng-sai | Có | mặc định sai |
| rightsConfirmed | Đã xác nhận quyền phân phối | đúng-sai | Có | mặc định sai |
| soldCount | Số đã bán | số nguyên | Có | mặc định 0 |

### Bảng Gói bán (ENT-PLAN)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| product | Sản phẩm | tham chiếu ENT-PRODUCT | Có | cặp product, name không trùng |
| name | Tên gói | chữ | Có | 1–60 ký tự |
| price | Giá | tiền | Có | 1.000–100.000.000 đồng, số nguyên |
| deliveryMode | Cách giao | danh sách giá trị | Có | Giá trị: Key trong kho, Link tải |
| downloadUrl | Link tải | chữ | Không | tối đa 1.000 ký tự, bắt đầu bằng https:// hoặc /downloads/ |
| warrantyDays | Số ngày bảo hành | số nguyên | Có | 0–365; mặc định 7 |
| status | Trạng thái | danh sách giá trị | Có | Giá trị: Đang bán, Ngừng bán; mặc định Đang bán |

### Bảng Key trong kho (ENT-STOCK_KEY)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| plan | Gói bán | tham chiếu ENT-PLAN | Có | |
| encryptedContent | Nội dung đã mã hóa | chữ dài | Có | AES-256-GCM (BR-08) |
| contentHash | Mã băm nội dung | chữ | Có | đúng 64 ký tự, không trùng |
| lastFour | 4 ký tự cuối | chữ | Có | tối đa 4 ký tự |
| status | Trạng thái | danh sách giá trị | Có | Giá trị: Sẵn sàng, Giữ chỗ, Đã bán, Đã khóa, Lỗi; mặc định Sẵn sàng |
| orderItem | Dòng đơn đang giữ hoặc đã mua | tham chiếu ENT-ORDER_ITEM | Không | |
| soldAt | Thời điểm bán | ngày giờ | Không | |

### Bảng Dòng giỏ hàng (ENT-CART_ITEM)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| customer | Khách | tham chiếu ENT-USER | Có | cặp customer, plan không trùng |
| plan | Gói bán | tham chiếu ENT-PLAN | Có | |
| quantity | Số lượng | số nguyên | Có | 1–10 |

### Bảng Mã giảm giá (ENT-COUPON)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| code | Mã | chữ | Có | 4–20 ký tự, không trùng |
| discountType | Kiểu giảm | danh sách giá trị | Có | Giá trị: Phần trăm, Số tiền |
| discountValue | Giá trị | số nguyên | Có | 1–90 với Phần trăm; 1.000–10.000.000 với Số tiền |
| maxDiscount | Giảm tối đa | tiền | Không | chỉ dùng với Phần trăm |
| minOrder | Đơn tối thiểu | tiền | Có | mặc định 0 |
| totalUses | Tổng lượt | số nguyên | Có | 1–100.000 |
| usedCount | Đã dùng | số nguyên | Có | mặc định 0 |
| startsAt | Bắt đầu | ngày giờ | Có | |
| endsAt | Kết thúc | ngày giờ | Có | sau startsAt |
| active | Đang bật | đúng-sai | Có | mặc định đúng |

### Bảng Đơn hàng (ENT-ORDER)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| code | Mã đơn | chữ | Có | đúng 10 ký tự, không trùng |
| customer | Khách | tham chiếu ENT-USER | Có | |
| status | Trạng thái | danh sách giá trị | Có | Giá trị: Chờ thanh toán, Hoàn thành, Đã hủy, Đã hoàn tiền; mặc định Chờ thanh toán |
| subtotal | Tạm tính | tiền | Có | |
| discount | Tiền giảm | tiền | Có | mặc định 0 |
| total | Tổng phải trả | tiền | Có | từ 1.000 đồng |
| coupon | Mã giảm giá | tham chiếu ENT-COUPON | Không | |
| expiresAt | Hạn thanh toán | ngày giờ | Có | |
| paidAt | Thời điểm thanh toán | ngày giờ | Không | |
| cancelledAt | Thời điểm hủy | ngày giờ | Không | |
| refundedAt | Thời điểm hoàn tiền | ngày giờ | Không | |
| reason | Lý do hủy hoặc hoàn tiền | chữ | Không | tối đa 300 ký tự |
| internalNote | Ghi chú nội bộ | chữ | Không | tối đa 500 ký tự |

### Bảng Dòng đơn hàng (ENT-ORDER_ITEM)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| order | Đơn hàng | tham chiếu ENT-ORDER | Có | |
| plan | Gói bán | tham chiếu ENT-PLAN | Có | |
| productName | Tên sản phẩm lúc đặt | chữ | Có | tối đa 120 ký tự |
| planName | Tên gói lúc đặt | chữ | Có | tối đa 60 ký tự |
| unitPrice | Đơn giá lúc đặt | tiền | Có | |
| quantity | Số lượng | số nguyên | Có | 1–10 |

### Bảng Giao hàng (ENT-DELIVERY)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| orderItem | Dòng đơn | tham chiếu ENT-ORDER_ITEM | Có | |
| stockKey | Key đang giao | tham chiếu ENT-STOCK_KEY | Không | không trùng; có khi giao bằng key |
| downloadUrl | Link tải lúc giao | chữ | Không | tối đa 1.000 ký tự; có khi giao bằng link |
| downloadCount | Số lượt tải | số nguyên | Có | 0–20; mặc định 0 |
| firstViewedAt | Lần xem đầu | ngày giờ | Không | |
| warrantyEndsAt | Hạn bảo hành | ngày giờ | Có | thời điểm thanh toán cộng số ngày bảo hành |
| replacedCount | Số lần đổi key | số nguyên | Có | mặc định 0 |
| replaceReason | Lý do đổi gần nhất | chữ | Không | tối đa 300 ký tự |

### Bảng Giao dịch thanh toán (ENT-PAYMENT)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| transactionId | Mã giao dịch | chữ | Có | 4–64 ký tự, không trùng |
| order | Đơn hàng | tham chiếu ENT-ORDER | Không | |
| amount | Số tiền | tiền | Có | số nguyên dương |
| content | Nội dung chuyển khoản | chữ | Không | tối đa 500 ký tự |
| source | Nguồn | danh sách giá trị | Có | Giá trị: Webhook, Thủ công, Giả lập |
| status | Trạng thái | danh sách giá trị | Có | Giá trị: Đã khớp, Cần đối soát, Đã xử lý |
| note | Lý do đối soát hoặc ghi chú xử lý | chữ | Không | tối đa 300 ký tự |
| paidAt | Thời điểm trả tiền | ngày giờ | Có | |

### Bảng Đánh giá (ENT-REVIEW)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| product | Sản phẩm | tham chiếu ENT-PRODUCT | Có | cặp product, customer không trùng |
| customer | Khách | tham chiếu ENT-USER | Có | |
| rating | Số sao | số nguyên | Có | 1–5 |
| comment | Nhận xét | chữ | Có | 10–500 ký tự |
| status | Trạng thái | danh sách giá trị | Có | Giá trị: Chờ duyệt, Đã duyệt, Đã ẩn; mặc định Chờ duyệt |
| reply | Phản hồi của cửa hàng | chữ | Không | tối đa 500 ký tự |

### Bảng Yêu cầu hỗ trợ (ENT-TICKET)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| customer | Khách | tham chiếu ENT-USER | Có | |
| order | Đơn liên quan | tham chiếu ENT-ORDER | Không | bắt buộc khi loại là Key lỗi |
| subject | Tiêu đề | chữ | Có | 5–120 ký tự |
| topic | Loại | danh sách giá trị | Có | Giá trị: Key lỗi, Thanh toán, Tư vấn, Khác |
| status | Trạng thái | danh sách giá trị | Có | Giá trị: Chờ xử lý, Đã trả lời, Đã đóng; mặc định Chờ xử lý |

### Bảng Tin nhắn hỗ trợ (ENT-TICKET_MESSAGE)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| ticket | Yêu cầu | tham chiếu ENT-TICKET | Có | |
| sender | Người gửi | tham chiếu ENT-USER | Có | |
| content | Nội dung | chữ dài | Có | 1–2.000 ký tự |

### Bảng Thông báo (ENT-NOTIFICATION)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| recipient | Người nhận | tham chiếu ENT-USER | Có | |
| title | Nội dung | chữ | Có | tối đa 200 ký tự |
| link | Trang liên quan | chữ | Có | tối đa 200 ký tự |
| readAt | Thời điểm đọc | ngày giờ | Không | |

### Bảng Nhật ký quản trị (ENT-AUDIT_LOG)

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| actor | Người làm | tham chiếu ENT-USER | Có | |
| action | Hành động | chữ | Có | tối đa 80 ký tự |
| targetType | Loại đối tượng | chữ | Có | tối đa 40 ký tự |
| targetId | Mã đối tượng | chữ | Có | tối đa 40 ký tự |
| detail | Chi tiết | chữ | Không | tối đa 500 ký tự |

### Bảng Cấu hình cửa hàng (ENT-STORE_SETTING)

Bảng có đúng một dòng.

| Trường | Nghĩa | Kiểu | Bắt buộc | Giới hạn |
|---|---|---|---|---|
| storeName | Tên cửa hàng | chữ | Có | 2–60 ký tự |
| supportPhone | Số điện thoại hỗ trợ | chữ | Không | đúng 10 ký tự |
| supportEmail | Email hỗ trợ | chữ | Không | tối đa 254 ký tự |
| bankCode | Mã ngân hàng | chữ | Có | 2–20 ký tự |
| bankName | Tên ngân hàng | chữ | Có | 2–100 ký tự |
| bankAccountNumber | Số tài khoản | chữ | Có | 6–19 ký tự |
| bankAccountName | Chủ tài khoản | chữ | Có | 2–100 ký tự |
| terms | Điều khoản mua hàng | chữ dài | Có | 20–10.000 ký tự |
| testMode | Chế độ thử | đúng-sai | Có | mặc định sai |
| encryptedWebhookKey | Khóa webhook đã mã hóa | chữ dài | Có | khóa gốc 64 ký tự hex ngẫu nhiên |

## 7. Trạng thái

Việc hệ thống tự làm được ghi theo vai trò gây ra nó; không có vai trò hệ thống riêng.

### Vòng đời Đơn hàng

| Từ | Sang | Ai làm | Khi nào |
|---|---|---|---|
| Chờ thanh toán | Hoàn thành | ROLE-CUSTOMER | Tiền tới đúng số, đúng mã đơn, còn hạn (FR-13, FR-14) |
| Chờ thanh toán | Hoàn thành | ROLE-ADMIN | Xác nhận thủ công (FR-29) |
| Chờ thanh toán | Đã hủy | ROLE-CUSTOMER | Bấm "Hủy đơn" (FR-17) hoặc quá 15 phút (FR-18) |
| Hoàn thành | Đã hoàn tiền | ROLE-ADMIN | Hoàn tiền (FR-30) |

Đã hủy và Đã hoàn tiền là trạng thái cuối.

### Vòng đời Key trong kho

| Từ | Sang | Ai làm | Khi nào |
|---|---|---|---|
| Sẵn sàng | Giữ chỗ | ROLE-CUSTOMER | Đặt hàng (FR-11) |
| Giữ chỗ | Sẵn sàng | ROLE-CUSTOMER | Hủy đơn hoặc quá hạn (FR-17, FR-18) |
| Giữ chỗ | Đã bán | ROLE-CUSTOMER | Đơn được thanh toán (FR-14) |
| Sẵn sàng | Đã bán | ROLE-ADMIN | Dùng làm key thay thế (FR-35) |
| Sẵn sàng | Đã khóa | ROLE-ADMIN | Bấm "Khóa" (FR-27) |
| Đã khóa | Sẵn sàng | ROLE-ADMIN | Bấm "Mở khóa" (FR-27) |
| Đã bán | Lỗi | ROLE-ADMIN | Đổi key lỗi (FR-35) |

### Vòng đời Giao dịch thanh toán

| Từ | Sang | Ai làm | Khi nào |
|---|---|---|---|
| Cần đối soát | Đã xử lý | ROLE-ADMIN | Bấm "Đánh dấu đã xử lý" (FR-36) |

Giao dịch được tạo ở Đã khớp hoặc Cần đối soát theo FR-13. Đã khớp và Đã xử lý là trạng thái cuối.

### Vòng đời Đánh giá

| Từ | Sang | Ai làm | Khi nào |
|---|---|---|---|
| Chờ duyệt | Đã duyệt | ROLE-ADMIN | Bấm "Duyệt" |
| Chờ duyệt | Đã ẩn | ROLE-ADMIN | Bấm "Ẩn" |
| Đã duyệt | Đã ẩn | ROLE-ADMIN | Bấm "Ẩn" |
| Đã ẩn | Đã duyệt | ROLE-ADMIN | Bấm "Duyệt" |

### Vòng đời Yêu cầu hỗ trợ

| Từ | Sang | Ai làm | Khi nào |
|---|---|---|---|
| Chờ xử lý | Đã trả lời | ROLE-ADMIN | Gửi trả lời |
| Đã trả lời | Chờ xử lý | ROLE-CUSTOMER | Khách trả lời |
| Chờ xử lý | Đã đóng | ROLE-ADMIN | Bấm "Đóng yêu cầu" |
| Đã trả lời | Đã đóng | ROLE-ADMIN | Bấm "Đóng yêu cầu" |

## 8. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| BR-01 | Một key chỉ thuộc một dòng đơn tại một thời điểm. Lấy key bằng khóa dòng trong giao dịch dữ liệu (SELECT … FOR UPDATE SKIP LOCKED), key nhập trước lấy trước. |
| BR-02 | Đơn, key, mã giảm giá và giỏ hàng đổi trong cùng một giao dịch dữ liệu; lỗi thì hoàn lại tất cả. |
| BR-03 | Mã giao dịch thanh toán là duy nhất. Webhook gửi lại cùng mã không giao hàng lần hai. |
| BR-04 | Giảm Phần trăm: tiền giảm = tạm tính × phần trăm ÷ 100, làm tròn xuống tới đồng, không vượt giảm tối đa. Giảm Số tiền: đúng giá trị của mã. Tổng phải trả thấp nhất là 1.000 đồng; tiền giảm được hạ xuống để giữ mức này. |
| BR-05 | Mỗi mã giảm giá dùng 1 lần cho mỗi khách, tính trên các đơn chưa hủy. |
| BR-06 | Lượt dùng mã giữ lúc đặt hàng và trả lại khi đơn bị hủy hoặc quá hạn. |
| BR-07 | Nội dung key và link tải chỉ trả cho chủ đơn khi đơn ở Hoàn thành, và cho quản trị ở chức năng "Xem" key. Không xuất hiện trong API danh sách, thông báo, nhật ký, log máy chủ. |
| BR-08 | Nội dung key và khóa webhook mã hóa AES-256-GCM, mỗi bản ghi một IV ngẫu nhiên 12 byte. Khóa mã hóa suy ra bằng scrypt từ biến môi trường JWT_SECRET với muối cố định "phim-so-kho-key". |
| BR-09 | Đơn giá, tên sản phẩm, tên gói trong đơn chép lúc đặt, không đổi theo sản phẩm. |
| BR-10 | Backend tự tính mọi số tiền từ dữ liệu của hệ thống; giá do trình duyệt gửi lên bị bỏ qua. |
| BR-11 | Mỗi khách có tối đa 3 đơn Chờ thanh toán cùng lúc. |
| BR-12 | Đơn chỉ khớp khi số tiền nhận bằng đúng tổng phải trả; thừa hoặc thiếu đều vào Cần đối soát. |
| BR-13 | Chế độ thử không có hiệu lực khi NODE_ENV là production, kể cả khi cấu hình đang bật. |
| BR-14 | Số còn lại của gói giao bằng key là số key Sẵn sàng. Key Giữ chỗ, Đã khóa, Lỗi không tính. |
| BR-15 | Khách chỉ đánh giá sản phẩm có trong đơn Hoàn thành của mình. |
| BR-16 | Doanh thu là tổng phải trả của các đơn Hoàn thành, tính theo ngày thanh toán, múi giờ Asia/Ho_Chi_Minh. Đơn Đã hoàn tiền không tính. |
| BR-17 | Khi khóa tài khoản, đổi mật khẩu hoặc cấp mật khẩu tạm, số phiên bản phiên tăng 1 và mọi phiên có số cũ bị từ chối. |
| BR-18 | Bảo hành tính từ thời điểm thanh toán, cộng số ngày bảo hành của gói lúc giao. Gói 0 ngày thì không đổi key. |
| BR-19 | Đơn, giao dịch, nhật ký không bị xóa khỏi cơ sở dữ liệu. |
| BR-20 | Sản phẩm chỉ chuyển sang Đang bán khi quản trị đã tích "Tôi có quyền phân phối hợp pháp sản phẩm này". |

## 9. Màn hình và điều hướng

| Trang | Đường dẫn | Ai vào được | Chức năng |
|---|---|---|---|
| Trang chủ | / | Mọi người | FR-06 |
| Danh sách sản phẩm | /products | Mọi người | FR-07 |
| Chi tiết sản phẩm | /products/:slug | Mọi người | FR-08, FR-19 |
| Đăng ký | /register | ROLE-GUEST | FR-01 |
| Đăng nhập | /login | ROLE-GUEST | FR-02 |
| Hồ sơ | /profile | ROLE-CUSTOMER, ROLE-ADMIN | FR-04, FR-05 |
| Giỏ hàng | /cart | ROLE-CUSTOMER | FR-09, FR-10, FR-11 |
| Thanh toán | /orders/:code/payment | ROLE-CUSTOMER | FR-12 |
| Đơn hàng của tôi | /orders | ROLE-CUSTOMER | FR-16 |
| Chi tiết đơn | /orders/:code | ROLE-CUSTOMER | FR-16, FR-17 |
| Sản phẩm đã mua | /library | ROLE-CUSTOMER | FR-15 |
| Hỗ trợ | /support | ROLE-CUSTOMER | FR-20 |
| Chi tiết yêu cầu hỗ trợ | /support/:id | ROLE-CUSTOMER | FR-20 |
| Thông báo | /notifications | ROLE-CUSTOMER, ROLE-ADMIN | FR-21 |
| Bảng điều khiển | /admin | ROLE-ADMIN | FR-22 |
| Quản lý danh mục | /admin/categories | ROLE-ADMIN | FR-23 |
| Quản lý sản phẩm | /admin/products | ROLE-ADMIN | FR-24 |
| Sửa sản phẩm | /admin/products/:id | ROLE-ADMIN | FR-24, FR-25 |
| Kho key | /admin/inventory | ROLE-ADMIN | FR-26, FR-27 |
| Quản lý đơn hàng | /admin/orders | ROLE-ADMIN | FR-28 |
| Chi tiết đơn (quản trị) | /admin/orders/:id | ROLE-ADMIN | FR-28, FR-29, FR-30, FR-35 |
| Giao dịch | /admin/payments | ROLE-ADMIN | FR-36 |
| Khách hàng | /admin/customers | ROLE-ADMIN | FR-31 |
| Mã giảm giá | /admin/coupons | ROLE-ADMIN | FR-32 |
| Đánh giá | /admin/reviews | ROLE-ADMIN | FR-33 |
| Hỗ trợ (quản trị) | /admin/support | ROLE-ADMIN | FR-34 |
| Báo cáo | /admin/reports | ROLE-ADMIN | FR-37 |
| Nhật ký | /admin/audit-logs | ROLE-ADMIN | FR-38 |
| Cấu hình | /admin/settings | ROLE-ADMIN | FR-39 |

- Menu khách: Trang chủ, Sản phẩm, Hỗ trợ; bên phải có tìm kiếm, giỏ hàng, chuông, tên người dùng (Hồ sơ, Đơn hàng, Sản phẩm đã mua, Đăng xuất). Trên điện thoại menu gom vào nút ba gạch.
- Menu quản trị ở cột trái, chia nhóm: Tổng quan (Bảng điều khiển, Báo cáo), Bán hàng (Đơn hàng, Giao dịch, Mã giảm giá), Sản phẩm (Sản phẩm, Danh mục, Kho key), Khách (Khách hàng, Đánh giá, Hỗ trợ), Hệ thống (Cấu hình, Nhật ký).
- Trang không tồn tại (404): "Không tìm thấy trang" kèm nút "Về trang chủ".

## 10. Thông báo

- Thao tác thành công: thông báo góc màn hình 3 giây. Lỗi: 5 giây, có nút đóng.
- Thông báo trong web cho khách: đơn đã giao, đơn quá hạn, đơn hoàn tiền, key được đổi, yêu cầu hỗ trợ có trả lời.
- Thông báo trong web cho mọi tài khoản quản trị: đơn mới hoàn thành, giao dịch Cần đối soát, yêu cầu hỗ trợ mới, gói còn dưới 5 key sau khi giao hàng.

## 11. Giao diện

- Phong cách cửa hàng công nghệ: nền sáng, thẻ sản phẩm rõ giá và tình trạng hàng, một màu nhấn xanh dương đậm #1D4ED8, màu phụ xanh lá #15803D cho trạng thái thành công. Nhận diện riêng của Phím Số, không sao chép giao diện website khác.
- Trang chi tiết sản phẩm đặt khối chọn gói, giá và nút mua trong màn hình đầu ở cả điện thoại 390 px và máy tính 1440 px.
- Key hiển thị bằng font chữ đều nét, có nút sao chép; bấm xong nút đổi thành "Đã sao chép" trong 2 giây.
- Trạng thái đơn, key, giao dịch dùng nhãn có cả màu và chữ.
- Bảng quản trị trên điện thoại cuộn ngang trong khung bảng, trang không bị cuộn ngang.
- Tiền dạng "35.000đ", ngày "23/12/2026", giờ 24h "14:30".
- Dùng được bằng bàn phím; ô nhập có nhãn; tương phản chữ tối thiểu 4,5:1.

## 12. Yêu cầu phi chức năng

| Mã | Loại | Yêu cầu | Số đo |
|---|---|---|---|
| NFR-01 | Hiệu năng | Trang danh sách sản phẩm mở xong | dưới 2 giây với 1.000 sản phẩm |
| NFR-02 | Hiệu năng | Từ lúc nhận webhook hợp lệ tới lúc khách thấy sản phẩm | dưới 10 giây |
| NFR-03 | Quy mô | Người dùng cùng lúc | 200 người |
| NFR-04 | Hiệu năng | Phân trang mọi danh sách | mỗi trang 12 dòng, tối đa 50 dòng mỗi trang |
| NFR-05 | Bảo mật | Giới hạn số lần gọi API đăng nhập để chống dò mật khẩu | tối đa 10 yêu cầu đăng nhập trong 1 phút |
| NFR-06 | Bảo mật | Mật khẩu băm bằng bcrypt | cost 10 |
| NFR-07 | Bảo mật | Thời hạn phiên | token truy cập hết hạn sau 30 phút; refresh token hiệu lực 7 ngày |
| NFR-08 | Bảo mật | CORS chỉ cho địa chỉ web | http://localhost:3000 |
| NFR-09 | Bảo mật | Mọi API quản trị kiểm vai trò ở backend | 100% API dưới /api/admin trả 403 cho ROLE-CUSTOMER |
| NFR-10 | Toàn vẹn | 20 khách đặt đồng thời 1 key cuối | đúng 1 đơn được tạo |
| NFR-11 | Bảo mật | Mã TypeScript | bật strict, không dùng any, không dùng @ts-ignore |

## 13. Dữ liệu mẫu

Tài khoản (mật khẩu chung Demo@123):

| Email | Họ tên | Vai trò |
|---|---|---|
| admin@example.com | Quản trị | ROLE-ADMIN |
| customer@example.com | Khách hàng | ROLE-CUSTOMER |
| customer2@example.com | Khách hàng 2 | ROLE-CUSTOMER |

Danh mục theo thứ tự: Phần mềm bản quyền (phan-mem-ban-quyen), Tool tự động hóa (tool-tu-dong-hoa), Mã nguồn website (ma-nguon-website), Dịch vụ số (dich-vu-so).

Mọi sản phẩm mẫu ở trạng thái Đang bán, đã xác nhận quyền phân phối, số đã bán 0. Tên sản phẩm là hư cấu.

| STT | Sản phẩm | Đường dẫn | Danh mục | Loại | Nổi bật | Gói bán (giá, cách giao, bảo hành, số key) |
|---|---|---|---|---|---|---|
| 1 | VănPhòng Pro | vanphong-pro | Phần mềm bản quyền | Key bản quyền | Có | 1 tháng (99.000đ, key, 30 ngày, 10 key); 1 năm (799.000đ, key, 365 ngày, 5 key) |
| 2 | Lá Chắn Antivirus | la-chan-antivirus | Phần mềm bản quyền | Key bản quyền | Có | 1 thiết bị (149.000đ, key, 365 ngày, 8 key); 3 thiết bị (299.000đ, key, 365 ngày, 3 key) |
| 3 | Ảnh Studio | anh-studio | Phần mềm bản quyền | Key bản quyền | Không | Vĩnh viễn (1.290.000đ, key, 30 ngày, 0 key) |
| 4 | AutoPost Lên Lịch Bài Viết | autopost | Tool tự động hóa | Tool | Có | Bản cá nhân (199.000đ, link, 30 ngày); Bản đội nhóm (499.000đ, link, 30 ngày) |
| 5 | Tool Đổi Tên File Hàng Loạt | tool-doi-ten-file | Tool tự động hóa | Tool | Không | Trọn đời (49.000đ, link, 7 ngày) |
| 6 | SEO Check Kiểm Tra Website | seo-check | Tool tự động hóa | Tool | Không | 1 tháng (129.000đ, key, 30 ngày, 6 key) |
| 7 | Landing Page Bán Khóa Học | landing-khoa-hoc | Mã nguồn website | Mã nguồn | Có | Mã nguồn đầy đủ (350.000đ, link, 7 ngày) |
| 8 | Mẫu Website Nhà Hàng | mau-website-nha-hang | Mã nguồn website | Mã nguồn | Không | Mã nguồn đầy đủ (650.000đ, link, 7 ngày) |
| 9 | Script Quản Lý Kho Mini | script-quan-ly-kho | Mã nguồn website | Mã nguồn | Không | Mã nguồn đầy đủ (890.000đ, link, 7 ngày) |
| 10 | HọcTốt Tài Khoản Học Trực Tuyến | hoctot | Dịch vụ số | Tài khoản | Có | 6 tháng (249.000đ, key, 180 ngày, 4 key) |
| 11 | API Gửi Thông Báo | api-gui-thong-bao | Dịch vụ số | Gói API | Không | 10.000 lượt gọi (180.000đ, key, 30 ngày, 7 key); 50.000 lượt gọi (720.000đ, key, 30 ngày, 2 key) |
| 12 | API Nhận Dạng Chữ | api-nhan-dang-chu | Dịch vụ số | Gói API | Không | 1.000 trang (90.000đ, key, 30 ngày, 1 key) |

- Tổng 46 key Sẵn sàng. Nội dung key mẫu dạng DEMO-<STT sản phẩm>-<STT gói trong sản phẩm>-<STT key 4 chữ số>, ví dụ DEMO-1-1-0001.
- Link tải mẫu dạng /downloads/<đường dẫn sản phẩm>.txt; mỗi file nằm trong thư mục công khai của frontend, nội dung một dòng "File mẫu của <tên sản phẩm>".
- Mã giảm giá: CHAO10 (Phần trăm 10, giảm tối đa 50.000đ, đơn tối thiểu 0đ, 100 lượt); GIAM50K (Số tiền 50.000đ, đơn tối thiểu 300.000đ, 50 lượt); HETHAN (Phần trăm 20, đã kết thúc ngày 01/01/2025). Hai mã đầu bắt đầu 01/01/2025, kết thúc 31/12/2035.
- Không có đơn, giao dịch, đánh giá, yêu cầu hỗ trợ mẫu. Bảng điều khiển ban đầu có doanh thu 0đ.
- Cấu hình: tên cửa hàng Phím Số, điện thoại 0900000000, email hotro@example.com, mã ngân hàng MB, tên ngân hàng MB Bank, số tài khoản 0000000000, chủ tài khoản PHIM SO DEMO, Chế độ thử bật, khóa webhook tạo ngẫu nhiên khi nạp dữ liệu mẫu.

Ví dụ tính tiền để kiểm:

| Giỏ hàng | Mã | Tạm tính | Giảm | Tổng |
|---|---|---|---|---|
| 1 VănPhòng Pro gói 1 tháng | không | 99.000đ | 0đ | 99.000đ |
| 2 VănPhòng Pro gói 1 tháng | CHAO10 | 198.000đ | 19.800đ | 178.200đ |
| 1 VănPhòng Pro gói 1 năm | CHAO10 | 799.000đ | 50.000đ | 749.000đ |
| 1 Landing Page Bán Khóa Học | GIAM50K | 350.000đ | 50.000đ | 300.000đ |
| 1 Tool Đổi Tên File Hàng Loạt | GIAM50K | 49.000đ | báo chưa đạt giá trị tối thiểu | 49.000đ |

## 14. Kịch bản nghiệm thu chính

| Mã | Kịch bản | Kết quả phải có |
|---|---|---|
| KB-01 | customer mua 1 VănPhòng Pro gói 1 tháng, bấm "Giả lập đã chuyển khoản" | Đơn Hoàn thành, tổng 99.000đ, /library có đúng 1 key DEMO-1-1-0001, gói còn 9 key |
| KB-02 | Gửi webhook đúng chữ ký hai lần cùng transactionId | Cả hai trả 200, một giao dịch, một lần giao hàng |
| KB-03 | Gửi webhook sai chữ ký | Trả 401, không có giao dịch mới |
| KB-04 | Gửi webhook thiếu 1.000đ so với tổng | Đơn vẫn Chờ thanh toán, giao dịch Cần đối soát với lý do "Sai số tiền" |
| KB-05 | customer và customer2 cùng đặt API Nhận Dạng Chữ (1 key) | Một đơn được tạo, người còn lại thấy "Sản phẩm API Nhận Dạng Chữ không đủ số lượng trong kho" |
| KB-06 | Đặt hàng rồi hủy | Key về Sẵn sàng, lượt dùng mã được trả lại |
| KB-07 | customer2 mở đơn và key của customer bằng địa chỉ trực tiếp | Trả 404 "Không tìm thấy dữ liệu" |
| KB-08 | Quản trị nhập 5 dòng key trong đó 2 dòng trùng kho | Hiện "Đã nhập 3 key, bỏ qua 2 dòng trùng" |
| KB-09 | Quản trị đổi key lỗi của đơn trong hạn bảo hành | Khách thấy key mới, key cũ ở trạng thái Lỗi |
| KB-10 | Quản trị hoàn tiền đơn | Đơn Đã hoàn tiền, khách không xem được key, doanh thu trừ đơn đó |

## 15. Vận hành và lộ trình

- Múi giờ Asia/Ho_Chi_Minh, đơn vị tiền đồng Việt Nam.
- Trước khi bán thật, quản trị làm đủ: đổi mật khẩu tài khoản quản trị, đặt JWT_SECRET riêng trước khi nhập key, chạy NODE_ENV là production, nhập đúng tài khoản ngân hàng, tắt Chế độ thử, thay sản phẩm mẫu. Không đổi JWT_SECRET sau khi đã nhập key vì key cũ sẽ không giải mã được.
- Chưa nối dịch vụ báo biến động số dư thì cửa hàng vẫn bán được bằng xác nhận thủ công (FR-29).

Chức năng để giai đoạn sau, chưa làm ở bản này:

| Tên | Mô tả | Phụ thuộc |
|---|---|---|
| Nhà cung cấp | Nhiều người bán, hoa hồng, đối soát theo nhà cung cấp | Quản lý sản phẩm, Báo cáo doanh thu |
| Ví nội bộ | Nạp tiền, mua bằng số dư | Thanh toán đơn hàng |
| Tiếp thị liên kết | Mã giới thiệu, hoa hồng giới thiệu | Đặt hàng |
| Cấp độ thành viên | Giá theo tổng chi tiêu | Quản lý khách hàng |
| Gia hạn license | Nhắc hạn, gia hạn key đang dùng | Giao sản phẩm tự động |
| Kích hoạt theo thiết bị | API kiểm key theo thiết bị | Quản lý kho key |
| API đối tác | Đặt hàng qua API, đồng bộ sản phẩm | Đặt hàng |
| Gửi email | Giao key, đặt lại mật khẩu qua email | Giao sản phẩm tự động |

## 16. Quyết định đã chốt

- Thanh toán bằng chuyển khoản ngân hàng, xác nhận bằng webhook có chữ ký hoặc thủ công. Không dùng thẻ quốc tế.
- Key được giữ chỗ lúc đặt hàng để không nhận tiền khi đã hết key; giao cho khách sau khi có tiền.
- Tài khoản dịch vụ và khóa API giao như key trong kho.
- Không có câu hỏi nào còn mở.

# Prompt viết SRS cho AIPSO

Cách dùng: chép toàn bộ khối dưới đây vào một AI (Claude, ChatGPT…), điền phần **Ý TƯỞNG**, trả lời câu hỏi của nó, rồi lưu kết quả thành `SRS-<tên>.md` và đưa vào AIPSO.
Rút từ `QUY-TAC-VIET-SRS.md`, các lỗi L-44 đến L-90 và các lỗ hổng Agent Phản biện báo ở đề Software Marketplace.

````text
Bạn là chuyên viên phân tích yêu cầu. Hãy viết SRS tiếng Việt để một đội Agent dùng nó dựng và build website hoàn chỉnh mà không hỏi lại.

# Ý TƯỞNG (tôi điền)
- Sản phẩm làm gì, cho ai:
- Ai dùng (vai trò):
- Việc quan trọng nhất người dùng làm trên web:
- Chức năng muốn có:
- Phong cách, màu, web mẫu (nếu có):

# Cách làm
1. Chưa viết ngay. Hỏi tôi tối đa 10 câu về những chỗ làm thay đổi chức năng, dữ liệu hoặc tiền; mỗi câu kèm đáp án bạn đề xuất. Tôi trả lời "ok" là lấy đề xuất.
2. Đề xuất danh sách chức năng chia Must và Để sau. Bản đầu chỉ giữ Must, khoảng 8–20 chức năng; hơn thì nói rõ sẽ tốn thời gian và chi phí hơn.
3. Tôi duyệt danh sách rồi mới viết SRS. Dài quá một lượt thì viết từng nhóm mục, giữ nguyên mã.
4. Viết xong tự chạy phần "Kiểm trước khi giao", sửa hết rồi mới đưa.

# Giới hạn kỹ thuật (cố định)
- Web: React, NestJS, Prisma, PostgreSQL, Docker. Không đổi stack.
- Không gọi dịch vụ ngoài thật (cổng thanh toán, gửi email, SMS, đăng nhập mạng xã hội, lưu trữ đám mây). Cần thì mô tả bản giả lập bằng nút hoặc API thử, hoặc ghi "ngoài phạm vi".
- Ảnh ưu tiên nhập bằng đường dẫn. Chức năng tải file lên chỉ đưa vào khi thật cần; khi đó ghi đủ: đuôi cho phép, cỡ tối đa, thư mục lưu trên máy chủ, tên lưu, tên khách nhận khi tải về, ai được tải.
- Không đòi hành vi trái cách framework chạy: đường dẫn API không có thì trả 404 (không đòi 403); muốn 403 thì phải ghi là có API đó và từ chối.

# Cấu trúc bắt buộc
1. Giới thiệu (mục tiêu, phạm vi, ngoài phạm vi, ràng buộc kỹ thuật)
2. Vai trò và tài khoản (mã ROLE-..; phân biệt khách chưa đăng nhập ROLE-GUEST và người đã đăng nhập)
3. Danh sách chức năng (bảng: FR-xx, tên, module, vai trò, ưu tiên, đường dẫn màn hình; mỗi chức năng đặt ở đúng một màn chính)
4. Đặc tả từng chức năng (FR-xx): ai làm, ở màn nào, dữ liệu nhập và giới hạn, các bước, kết quả, mọi trường hợp lỗi kèm thông báo nguyên văn và mã HTTP, tiêu chí chấp nhận Given/When/Then (thuận, lỗi, biên)
5. Dữ liệu (mỗi bảng ENT-..: trường tên tiếng Anh camelCase, nghĩa, kiểu, bắt buộc, giới hạn, mặc định). Cuối mục 5 có mục con đề mục "### Chỉ mục cơ sở dữ liệu": bảng hai cột Bảng | Chỉ mục, mỗi dòng một mã ENT- và các trường hay lọc, sắp xếp; cách nhau dấu phẩy, chỉ mục ghép nối bằng dấu + theo thứ tự lọc trước, sắp xếp sau (ví dụ `ENT-ORDER | status+createdAt, expiresAt`). Tên trường đúng như bảng dữ liệu; khóa ngoại và trường không trùng đã có chỉ mục nên không ghi
6. Trạng thái (một bảng cho mỗi vòng đời: từ, sang, ai làm, ở màn hay API nào; đủ MỌI chuyển, kể cả do hệ thống, tác vụ nền, webhook, giả lập, quản trị làm tay)
7. Quy tắc nghiệp vụ (BR-xx)
8. Màn hình và điều hướng (đường dẫn, vai trò vào được, đi đâu sau đăng nhập; liệt kê cả trang Đăng nhập, Đăng ký, 404)
9. Thông báo nguyên văn
10. Giao diện
11. Yêu cầu phi chức năng (có số đo)
12. Dữ liệu mẫu
13. Kịch bản nghiệm thu chính
14. Quyết định đã chốt

# Mẫu mục 10 (đúng định dạng này để AIPSO đọc được; thay giá trị bằng của sản phẩm)
## 10. Giao diện

| Thành phần | Giá trị |
|---|---|
| Màu nền | #f7f8fa |
| Màu mặt thẻ | #ffffff |
| Màu chữ | #14182b |
| Màu chữ phụ | #565d74 |
| Màu thương hiệu | #0b5cad |
| Màu chữ trên thương hiệu | #ffffff |
| Màu nhấn | #c2185b |
| Phông tiêu đề | Be Vietnam Pro |
| Bo góc | 12px |

### 10.1 Khung chung
(thanh trên mấy tầng và có gì, menu, chân trang, khác gì ở 390px)
### 10.2 Thẻ và khối dùng chung
(thẻ sản phẩm gồm gì theo thứ tự, nhãn trạng thái, nút, ô trống)
### 10.3 Bố cục từng trang
(mỗi đường dẫn một đoạn: số cột, cột nào rộng bao nhiêu, các khối từ trên xuống, mỗi khối có gì)
### 10.4 Chuyển động

- Tên nhãn trong bảng giữ nguyên chữ. Màu viết dạng #rrggbb; bảy màu nên khác nhau (hai vai trùng mã thì không đổi riêng được ở bước duyệt).
- Cả mục 10 tối đa 7.500 ký tự: chữ quá giới hạn bị cắt khi vẽ. Chi tiết dữ liệu và luật thuộc mục 4, 7, không chép lại vào đây.
- Có web mẫu thì tự viết lại bố cục của nó bằng chữ (cột, khối, thành phần thẻ); không chỉ ghi "giống trang X": đội Agent không mở được trang đó. Không dùng tên, logo, ảnh của web mẫu.
- Mỗi khối, nút, ô, tab được tả ở mục 10 phải có FR và dữ liệu đứng sau nó; thứ chỉ để trang trí thì ghi "chữ tĩnh". Nút không làm gì thì bỏ.

# Quy tắc viết
Một sự thật một nơi:
- Mỗi con số, thông báo, công thức, thứ tự sắp xếp ghi đầy đủ ở một chỗ (BR); nơi khác dẫn mã kèm vài chữ, ví dụ "BR-16 (cách tính doanh thu)".
- Một trường hợp lỗi có đúng một câu thông báo và một mã HTTP. Ngoại lệ ghi ngay cạnh quy tắc chung. Một khái niệm một từ.
- Không dùng chữ mơ hồ: "nhanh", "thân thiện", "phù hợp", "có thể", "v.v.", "tùy trường hợp".
- Ghi số lượng thì liệt kê đúng bấy nhiêu mục ("7 nhóm thông tin" phải kê đủ 7).
- Đường dẫn ảnh mặc định, công thức đếm (đếm đơn hay cộng số lượng), đơn vị nhóm (theo gói hay theo sản phẩm) ghi một lần, nơi khác dẫn mã.
Ảnh hưởng giữa các chức năng:
- Quy tắc đụng nhiều chức năng ghi một lần ở BR, kèm "Áp cho: FR-.., FR-.." liệt kê đủ.
- Chức năng dùng dữ liệu hay kết quả của chức năng khác ghi "Dựa vào: FR-..". Mỗi dữ liệu gọi đúng một tên ở mọi nơi.
- Mỗi trạng thái ghi nút và màn nào bị ẩn hoặc khóa, kể cả ở chức năng khác.
Chức năng đủ vòng:
- Có tạo thì có xem, sửa hoặc hủy, cho từng vai trò liên quan. Có gửi thì có nơi nhận, mở, trả lời.
- Mỗi chuyển trạng thái có nút hoặc API thực hiện; mỗi chức năng trong đặc tả có chỗ bấm trên một màn cụ thể.
- Chức năng nào đổi trạng thái thì chuyển đó phải có dòng trong bảng mục 6, và ngược lại.
- Một API không dùng cho hai việc có điều kiện ngược nhau (duyệt và hiện lại là hai API, hoặc ghi rõ mọi trạng thái được nhận).
- Con số bấm được (bảng điều khiển) thì trang đích phải lọc được đúng điều kiện đếm, ghi tham số trên đường dẫn và lựa chọn "Tất cả".
- Việc kèm theo (đếm, gửi thông báo) ghi rõ chạy cùng giao dịch hay sau giao dịch.
- Trang có tham số ghi hiện gì ở mọi trạng thái của bản ghi, kể cả không tồn tại và của người khác.
- Dữ liệu cha ngừng hoạt động thì dữ liệu con xử lý thế nào. Kiểm lại điều kiện khi nào (mã giảm giá sau khi đổi giỏ).
Dữ liệu:
- Mọi giá trị "lưu" hoặc "hiện" có trường trong bảng, hoặc ghi là tính ra. Giới hạn của bảng, form và API giống nhau.
- Ngày hay ngày giờ ghi rõ, múi giờ, giờ hết hạn. Giá trị tự sinh ghi cách sinh. Giá trị mặc định ghi giá trị thật.
- Trường danh sách giá trị liệt kê đủ giá trị.
Quyền, thời gian, đồng thời:
- Mỗi API theo mã bản ghi ghi có kiểm chủ sở hữu. Hai người cùng giành tài nguyên cuối thì ai được. Việc quá hạn mà tác vụ nền chưa chạy thì coi là gì.
- Giới hạn số lần (đăng nhập…) ghi rõ tính theo gì và trong bao lâu. Mỗi giới hạn ở mục 11 ghi đường dẫn API (ví dụ "Giới hạn số lần gọi API /orders/lookup, tối đa 10 yêu cầu trong 1 phút"); chỉ đăng nhập và đăng ký được bỏ. Thiếu đường dẫn thì giới hạn bị áp cho mọi API.
- 401 ghi rõ từng trường hợp: sai mật khẩu (ở lại form, hiện lỗi), thiếu hoặc hết hạn phiên (về trang đăng nhập), tài khoản bị khóa. Liệt kê đủ đường dẫn cần đăng nhập, kể cả trang con.
- Có mã hóa thì ghi thuật toán, khóa lấy từ biến môi trường nào, muối.
- Nút hoặc API giả lập ghi rõ bị tắt khi chạy thật (NODE_ENV production).
Giao diện:
- Màu thanh trên, thanh bên (nền đậm thương hiệu, khác hẳn nền trang), mục đang chọn; màu tiêu đề; thẻ và bảng nền trắng có viền trên nền nhạt.
- Menu cùng mục, cùng thứ tự ở mọi trang của một vai trò. Logo dùng chung. Một trạng thái một màu; một cách viết tiền (189.000đ) và ngày (dd/MM/yyyy HH:mm).
- Trang chủ: câu chính, câu phụ, nút chính dẫn đi đâu, rồi LIỆT KÊ ĐỦ các khối theo thứ tự. Khối không kê sẽ không được vẽ và không được làm. Khối cần dữ liệu (mã giảm giá, sản phẩm mới, đánh giá khách) phải có FR tương ứng cho đúng vai trò xem trang chủ. Chỉ trang chủ có tiêu đề lớn.
- Ảnh phải đúng sản phẩm; sản phẩm số minh họa bằng hình vẽ, không dùng ảnh ngẫu nhiên.
- Điện thoại 390px: thanh trên một hàng, nút chính không che ô nhập.
Kiểm thử:
- Mỗi tiêu chí tự tạo được dữ liệu của nó bằng chức năng của web. Thứ không tạo được (chờ hết hạn, chữ ký cổng thanh toán) phải có cách giả lập cho môi trường thử.
- Tiêu chí ghi đủ mọi trường bắt buộc khi gửi (kể cả ô đồng ý điều khoản, danh mục). Không kiểm tổng số bản ghi dùng chung.
- "Dữ liệu mẫu" chỉ để xem web: tài khoản từng vai trò, vài bản ghi mỗi loại, đúng mọi giới hạn ở trên.

# Kiểm trước khi giao (ghi kết quả từng dòng)
- [ ] Mỗi trường hợp lỗi chỉ có một thông báo.
- [ ] Mọi mã FR, BR, ENT, ROLE được dẫn đều có thật và đúng nội dung.
- [ ] Mỗi trạng thái có đường vào; mỗi chuyển có nơi thực hiện.
- [ ] Mỗi trường dữ liệu có nơi ghi và nơi dùng.
- [ ] Mỗi FR có màn hình, có đủ tiêu chí thuận, lỗi, biên; hỏi thử "không có, sai trạng thái, của người khác, bấm hai lần".
- [ ] Có đủ trang đăng nhập, đăng ký; vai trò nào cũng có tài khoản mẫu.
- [ ] Dữ liệu mẫu và kịch bản đúng mọi giới hạn.
- [ ] Mỗi BR có dòng "Áp cho" đủ FR; mỗi FR dựa vào FR khác có dòng "Dựa vào".
- [ ] Lập bảng đối chiếu: mọi câu "chuyển sang…" trong toàn tài liệu đều có dòng ở mục Trạng thái.
- [ ] Lập bảng đối chiếu: mọi đường dẫn được nhắc đều có ở mục Màn hình, và ngược lại.
- [ ] Đọc lại theo từng vai trò từ đăng nhập đến xong việc: bước nào không có nút thì thiếu chức năng.
- [ ] Mục 10 có bảng màu đúng nhãn, dưới 7.500 ký tự; mọi khối trong đó có FR hoặc ghi "chữ tĩnh".
````

Mẫu tham khảo đã chạy qua kiểm luật của đội Agent: `examples/srs/SRS-PHIM-SO.md`.

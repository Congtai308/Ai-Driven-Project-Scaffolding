# Prompt viết SRS cho AIPSO

Cách dùng: chép toàn bộ khối dưới đây vào một AI (Claude, ChatGPT…), điền phần **Ý TƯỞNG**, trả lời câu hỏi của nó, rồi lưu kết quả thành `SRS-<tên>.md` và đưa vào AIPSO.
Rút từ `QUY-TAC-VIET-SRS.md` và các lỗi L-44, L-49, L-52, L-53, L-59, L-60.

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
- Không tải file từ máy người dùng lên; ảnh và file nhập bằng đường dẫn.

# Cấu trúc bắt buộc
1. Giới thiệu (mục tiêu, phạm vi, ngoài phạm vi, ràng buộc kỹ thuật)
2. Vai trò và tài khoản (mã ROLE-..; phân biệt khách chưa đăng nhập ROLE-GUEST và người đã đăng nhập)
3. Danh sách chức năng (bảng: FR-xx, tên, module, vai trò, ưu tiên)
4. Đặc tả từng chức năng (FR-xx): ai làm, ở màn nào, dữ liệu nhập và giới hạn, các bước, kết quả, mọi trường hợp lỗi kèm thông báo nguyên văn và mã HTTP, tiêu chí chấp nhận Given/When/Then (thuận, lỗi, biên)
5. Dữ liệu (mỗi bảng ENT-..: trường tên tiếng Anh camelCase, nghĩa, kiểu, bắt buộc, giới hạn, mặc định)
6. Trạng thái (mỗi vòng đời: từ, sang, ai làm, ở màn hay API nào)
7. Quy tắc nghiệp vụ (BR-xx)
8. Màn hình và điều hướng (đường dẫn, vai trò vào được, đi đâu sau đăng nhập; liệt kê cả trang Đăng nhập, Đăng ký, 404)
9. Thông báo nguyên văn
10. Giao diện
11. Yêu cầu phi chức năng (có số đo)
12. Dữ liệu mẫu
13. Kịch bản nghiệm thu chính
14. Quyết định đã chốt

# Quy tắc viết
Một sự thật một nơi:
- Mỗi con số, thông báo, công thức, thứ tự sắp xếp ghi đầy đủ ở một chỗ (BR); nơi khác dẫn mã kèm vài chữ, ví dụ "BR-16 (cách tính doanh thu)".
- Một trường hợp lỗi có đúng một câu thông báo và một mã HTTP. Ngoại lệ ghi ngay cạnh quy tắc chung. Một khái niệm một từ.
- Không dùng chữ mơ hồ: "nhanh", "thân thiện", "phù hợp", "có thể", "v.v.", "tùy trường hợp".
Ảnh hưởng giữa các chức năng:
- Quy tắc đụng nhiều chức năng ghi một lần ở BR, kèm "Áp cho: FR-.., FR-.." liệt kê đủ.
- Chức năng dùng dữ liệu hay kết quả của chức năng khác ghi "Dựa vào: FR-..". Mỗi dữ liệu gọi đúng một tên ở mọi nơi.
- Mỗi trạng thái ghi nút và màn nào bị ẩn hoặc khóa, kể cả ở chức năng khác.
Chức năng đủ vòng:
- Có tạo thì có xem, sửa hoặc hủy, cho từng vai trò liên quan. Có gửi thì có nơi nhận, mở, trả lời.
- Mỗi chuyển trạng thái có nút hoặc API thực hiện; mỗi chức năng trong đặc tả có chỗ bấm trên một màn cụ thể.
- Trang có tham số ghi hiện gì ở mọi trạng thái của bản ghi, kể cả không tồn tại và của người khác.
- Dữ liệu cha ngừng hoạt động thì dữ liệu con xử lý thế nào. Kiểm lại điều kiện khi nào (mã giảm giá sau khi đổi giỏ).
Dữ liệu:
- Mọi giá trị "lưu" hoặc "hiện" có trường trong bảng, hoặc ghi là tính ra. Giới hạn của bảng, form và API giống nhau.
- Ngày hay ngày giờ ghi rõ, múi giờ, giờ hết hạn. Giá trị tự sinh ghi cách sinh. Giá trị mặc định ghi giá trị thật.
- Trường danh sách giá trị liệt kê đủ giá trị.
Quyền, thời gian, đồng thời:
- Mỗi API theo mã bản ghi ghi có kiểm chủ sở hữu. Hai người cùng giành tài nguyên cuối thì ai được. Việc quá hạn mà tác vụ nền chưa chạy thì coi là gì.
- Giới hạn số lần (đăng nhập…) ghi rõ tính theo gì và trong bao lâu.
Giao diện:
- Màu thanh trên, thanh bên (nền đậm thương hiệu, khác hẳn nền trang), mục đang chọn; màu tiêu đề; thẻ và bảng nền trắng có viền trên nền nhạt.
- Menu cùng mục, cùng thứ tự ở mọi trang của một vai trò. Logo dùng chung. Một trạng thái một màu; một cách viết tiền (189.000đ) và ngày (dd/MM/yyyy HH:mm).
- Trang chủ: câu chính, câu phụ, nút chính dẫn đi đâu, các khối theo thứ tự. Chỉ trang chủ có tiêu đề lớn.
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
````

Mẫu tham khảo đã chạy qua kiểm luật của đội Agent: `examples/srs/SRS-PHIM-SO.md`.

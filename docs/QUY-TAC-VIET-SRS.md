# Quy tắc viết SRS cho AIPSO

Đọc trước khi viết hoặc sửa một SRS sẽ đưa vào AIPSO. Rút ra từ 50 lỗ hổng Agent Phản biện báo ở đề Software Marketplace (23/12/2026, L-49).
Phần lớn lỗi khi đó do đội Agent tự viết lệch nhau; các quy tắc dưới đây xử lý phần SRS bỏ ngỏ và giảm chỗ để Agent phải đoán.

## 1. Một sự thật ghi một nơi

1. Mỗi con số, thông báo, công thức, thứ tự sắp xếp chỉ ghi đầy đủ ở **một** chỗ (quy tắc BR); nơi khác chỉ dẫn mã BR.
2. Dẫn mã thì kèm vài chữ nội dung: "BR-16 (cách tính doanh thu)". Tài liệu được đọc theo từng phần, mã đứng một mình dễ bị hiểu sai.
3. Một trường hợp lỗi có đúng một thông báo nguyên văn và một mã HTTP, dùng giống nhau ở mọi màn hình và API.
4. Có ngoại lệ thì ghi ngay cạnh quy tắc chung. Ví dụ: "Chọn đơn không bắt buộc, trừ loại Key lỗi".
5. Dùng một từ cho một khái niệm. Phân biệt khách chưa đăng nhập (ROLE-GUEST) và khách hàng (ROLE-CUSTOMER).

## 2. Chức năng đủ hai phía và đủ vòng đời

6. Có gửi thì có xem, mở, trả lời, cho **từng vai trò**. Ví dụ hỗ trợ: khách tạo, xem danh sách, mở, đọc trả lời, trả lời tiếp; quản trị xem, trả lời, đóng.
7. Mỗi chuyển trạng thái ghi: từ đâu, sang đâu, ai làm, ở màn hình hay API nào. Chuyển không có nơi thực hiện là thiếu chức năng.
8. Mỗi trang có tham số (mã đơn, slug) ghi trang hiện gì ở **mọi** trạng thái của bản ghi, kể cả khi mở lại liên kết cũ.
9. Trạng thái cha và con: cha ngừng (sản phẩm Ngừng bán) thì con (gói, dòng đang trong giỏ, đánh giá) xử lý thế nào.
10. Dữ liệu đổi sau khi đã kiểm: kiểm lại lúc nào. Ví dụ mã giảm giá sau khi khách đổi số lượng hoặc xóa dòng.

## 3. Dữ liệu

11. Giá trị nào được nhắc tới "lưu" hoặc "hiện" phải có trường trong bảng dữ liệu, hoặc ghi rõ là tính ra.
12. Giới hạn của trường khớp giới hạn đầu vào của form, API, webhook; ghi rõ khi vượt thì từ chối hay cắt.
13. Ngày hay ngày giờ: ghi rõ. Chỉ nhập ngày thì nói hết hạn lúc mấy giờ (ví dụ 23:59:59 giờ Việt Nam).
14. Giá trị do hệ thống sinh (mã giao dịch giả lập, mã đơn, tên file) ghi cách sinh, độ dài, tổng số lần thử khi trùng.
15. Giá trị mặc định ghi ra giá trị thật. "Ảnh mặc định theo loại" phải kèm đường dẫn từng loại.
16. Định dạng phải kiểm được bằng code. "Có thể là mã kích hoạt" không kiểm được: ghi độ dài và ký tự cho phép, hoặc ghi "không kiểm định dạng".
17. Mã hóa: ghi thuật toán, khóa lấy từ biến nào, cách dẫn xuất, muối.

## 4. Màn hình

18. Bảng màn hình liệt kê đủ đường dẫn, vai trò vào được, chuyển đi đâu sau đăng nhập theo từng vai trò.
19. Nội dung cho người dùng đọc (điều khoản, liên hệ) ghi hiện ở trang nào. "Hiển thị công khai" là chưa đủ.
20. Bộ lọc ghi: các lựa chọn, có "Tất cả" hay không, mặc định, tham số trên đường dẫn. Con số bấm vào để mở danh sách thì danh sách phải lọc được đúng điều kiện đếm.
21. Hai nút cùng gọi một việc (Hiện, Sao chép) thì ghi rõ mỗi nút có tính là đã xem hay không.
22. Lỗi hiện lúc nào: khi bấm mở form hay khi gửi form.

## 5. Quyền, thời gian, đồng thời

23. Mọi API theo mã bản ghi ghi rõ có kiểm chủ sở hữu, kể cả API phụ (hỏi trạng thái, giả lập).
24. So thời hạn thì ghi so với mốc nào: giờ tiền tới (`paidAt`) hay giờ hệ thống xử lý.
25. Tài nguyên có giới hạn (key cuối, lượt cuối của mã) ghi kết quả khi hai người thao tác cùng lúc.
26. Việc chạy nền: bản ghi đã quá hạn nhưng tác vụ chưa tới lượt thì được coi là gì.

## 6. Giao diện

Rút ra khi duyệt giao diện đề Source Code Store (24/12/2026, L-52). Ghi vào SRS, ở phần yêu cầu giao diện.

27. **Màu khung** ghi rõ: thanh trên và thanh bên nền gì, mục đang chọn tô màu gì. Không để header trắng trơn lẫn vào nội dung.
28. **Menu giống nhau ở mọi trang** của cùng vai trò: cùng mục, cùng thứ tự, liên kết Thông báo cùng một kiểu (chữ kèm số chưa đọc).
29. **Ảnh phải nói về sản phẩm.** Cấm ảnh kho ngẫu nhiên, ảnh kiến trúc, phong cảnh để lấp chỗ. Sản phẩm số (key, mã nguồn, API) minh họa bằng mảnh giao diện; ghi rõ ảnh mặc định theo loại.
30. **Cỡ tiêu đề:** chỉ trang chủ được tiêu đề lớn, tối đa 2 dòng. Trang làm việc và tiêu đề lấy từ dữ liệu (tên yêu cầu, tên đơn) dùng cỡ thường.
31. **Trang chủ** ghi rõ: câu chính, câu phụ, nút chính dẫn đi đâu, các khối theo thứ tự.
32. **Trang danh sách** đưa nội dung chính lên đầu; mỗi mục có biểu tượng loại, nhãn trạng thái, thời gian; mục chưa đọc hoặc cần xử lý phân biệt được.
33. **Một cách viết** tiền và ngày cho cả web (ví dụ `189.000đ`, `dd/MM/yyyy HH:mm`); một màu cho một trạng thái ở mọi trang.
34. **Điện thoại (390px):** thanh trên một hàng; nút chính cố định dưới đáy chiếm cả chiều ngang, không che ô nhập.
35. **Màu tiêu đề** khác màu chữ thường (một màu thương hiệu đậm); giá tiền dùng cùng màu đó.
36. **Khối tách khỏi nền:** nền trang nhạt, khối nội dung và bảng nền trắng có viền, bóng nhẹ; nút chính tô đậm.
37. **Thương hiệu** ghi rõ: tên, biểu tượng logo, màu; dùng cùng một logo ở thanh trên, thanh bên, chân trang và favicon.

## Dữ liệu để kiểm thử (L-59)

38. Mỗi tiêu chí chấp nhận phải tự dựng được dữ liệu của nó qua chức năng của web (tạo sản phẩm, đặt đơn). Tiêu chí cần thứ không dựng được từ web (chữ ký cổng thanh toán, chờ hết hạn, dữ liệu cũ) thì SRS phải mô tả cách giả lập (nút "Giả lập", API cho môi trường thử).
39. SRS có mục "Dữ liệu mẫu": vài danh mục, sản phẩm, gói, mã giảm giá, cấu hình cửa hàng để xem web; nêu rõ đây là dữ liệu trưng bày, test không được dựa vào.

## Ảnh hưởng giữa các chức năng (L-72)

40. Quy tắc đụng tới nhiều chức năng ghi một lần ở BR và **liệt kê mọi FR chịu ảnh hưởng**, ví dụ "BR-07: đơn đã thanh toán không hủy được. Áp cho FR-05 Đơn của tôi, FR-09 Quản lý đơn, FR-12 Hoàn tiền". Đội Agent dựa vào danh sách này để biết đổi quy tắc thì phải xem lại chỗ nào.
41. Chức năng dùng dữ liệu hay kết quả của chức năng khác ghi "Dựa vào: FR-xx". Dữ liệu gọi đúng một tên như trong mục Dữ liệu (không lúc "đơn", lúc "giao dịch").
42. Với mỗi trạng thái, ghi nút và màn nào bị ẩn hoặc khóa ở trạng thái đó, kể cả ở chức năng khác. Điều không viết ra thì Agent không thể biết.

## Rút từ các vòng Phản biện đề Software Marketplace (29/12/2026)

43. Bảng trạng thái đủ **mọi** chuyển mà chỗ khác trong tài liệu nhắc tới, kể cả do hệ thống, tác vụ nền, webhook, giả lập, quản trị làm tay. Đây là loại lỗi lặp nhiều nhất.
44. Mỗi chức năng đặt ở một màn chính, ghi đường dẫn ngay trong bảng danh sách chức năng.
45. Một API không phục vụ hai việc có điều kiện ngược nhau.
46. Con số bấm được thì trang đích lọc được đúng điều kiện đếm.
47. Không đòi hành vi trái framework (API không đăng ký trả 404, không phải 403).
48. 401 ghi rõ từng trường hợp; đường dẫn cần đăng nhập liệt kê đủ, kể cả trang con.
49. Ghi số lượng thì kê đúng bấy nhiêu mục.
50. Trang chủ kê đủ khối; khối không kê thì không được vẽ (S2-116). Khối cần dữ liệu phải có chức năng cho vai trò xem được.
51. Tải file lên (khi thật cần) ghi đuôi, cỡ, thư mục lưu, tên lưu, tên tải về, quyền tải.
52. Nút giả lập bị tắt khi chạy thật.

## Mục Giao diện để vẽ "Theo giao diện trong SRS" (S2-134)

53. Đề mục chứa chữ "Giao diện", ngay dưới là bảng hai cột với đúng các nhãn: Màu nền, Màu chữ, Màu thương hiệu (bắt buộc); Màu mặt thẻ, Màu chữ phụ, Màu chữ trên thương hiệu, Màu nhấn, Phông tiêu đề, Bo góc (tùy chọn). Mẫu ở `PROMPT-VIET-SRS.md`.
54. Nguyên văn mục được gửi kèm mỗi lời vẽ, tối đa 8.000 ký tự. Viết bố cục cụ thể (cột, khối theo thứ tự, thành phần thẻ); chỉ ghi "giống web X" là không đủ.
55. Khối, nút, tab tả trong mục Giao diện phải có chức năng đứng sau, hoặc ghi "chữ tĩnh"; không thì Agent bỏ hoặc vẽ nút chết.

56. Giới hạn số lần gọi ở yêu cầu phi chức năng ghi đường dẫn API cụ thể (đăng nhập, đăng ký được bỏ). Thiếu đường dẫn thì khung áp giới hạn đó cho mọi API.

57. Cần chỉ mục cơ sở dữ liệu thì ghi ở đề mục chứa chữ "Chỉ mục", mỗi dòng `ENT-… | trường, trường+trường`, tên trường đúng như bảng dữ liệu (S2-142). AIPSO đọc bằng code; viết thành câu văn thì không được tạo.

## 7. Kiểm trước khi đưa vào AIPSO

- [ ] Tìm từng thông báo lỗi trong tài liệu: cùng trường hợp chỉ có một câu.
- [ ] Mở từng mã BR, FR được dẫn: có thật và đúng nội dung.
- [ ] Mỗi trạng thái có đường vào; mỗi chuyển có nơi thực hiện.
- [ ] Mỗi trường trong bảng dữ liệu có nơi ghi và nơi dùng.
- [ ] Mỗi chức năng: thử hỏi "bản ghi không có, sai trạng thái, của người khác, bấm hai lần thì sao".
- [ ] Phần giao diện trả lời đủ quy tắc 27–37.
- [ ] Dữ liệu mẫu và kịch bản nghiệm thu đúng mọi giới hạn ở trên.
- [ ] Mỗi BR liệt kê đủ FR chịu ảnh hưởng; chức năng dựa vào chức năng khác có dòng "Dựa vào" (quy tắc 40–42).

Sau khi đội Agent phân tích xong, mở M3 xem "Chất lượng requirement". Còn lỗ hổng thì sửa ở đó trước khi sang Thiết kế.

/**
 * Skill dữ liệu test (L-59, L-60): rút từ 1310 test thật, hơn 190 trượt vì mỗi lô tự giả định một "thế giới dữ liệu" riêng.
 * Gắn vào system của Agent Test khi sinh test.
 */
export const TEST_DATA_PLAYBOOK = [
  'Quy tắc dữ liệu (BẮT BUỘC, thay cho mọi giả định khác về dữ liệu):',
  '- DB đầu mỗi file chỉ có tài khoản seed và một bản cấu hình hệ thống mặc định. KHÔNG có danh mục, sản phẩm, gói, kho, giỏ, đơn, giao dịch, mã giảm giá, đánh giá, yêu cầu hỗ trợ, thông báo nào.',
  '- Cần dữ liệu gì thì CHÍNH test đó tạo bằng bước request qua API (ví dụ: admin tạo danh mục → sản phẩm → gói → nhập kho → đổi trạng thái sang đang bán; khách thêm giỏ → đặt đơn → giả lập thanh toán nếu API có), "save" id/mã trả về rồi dùng {{biến}}. Test e2e cũng chuẩn bị dữ liệu bằng bước request trước khi mở trang.',
  '- Mỗi request điền đủ MỌI trường required trong body của endpoint, giá trị đúng rule; kiểm các bước chuẩn bị bằng đúng status của endpoint.',
  '- Không viết cứng id, mã đơn, slug của dữ liệu test không tự tạo; không bịa mã giả (fx-*, DH-1001, DL-302, plan-799). Id không tồn tại để kiểm 404 thì dùng 999999.',
  '- Test cùng file chạy lần lượt trên cùng DB: mỗi test phải tự đủ (tự tạo dữ liệu, tự đăng nhập), tên/slug/mã kèm {{uniq}}, không dùng biến của test khác (biến không chuyển giữa các test). Kiểm danh sách thì lọc theo đúng dữ liệu vừa tạo; chỉ test đầu file mới được kiểm tổng số, doanh thu hay danh sách rỗng.',
  '- "as": "admin" | "customer" | "new" tự gửi token, KHÔNG tự viết header Authorization; chỉ viết header khi kiểm token cũ, token đã đăng xuất. Test làm đổi giỏ, đơn, hồ sơ, mật khẩu, khóa tài khoản thì dùng "new".',
  '- Chỉ dùng {{biến}} đã "save" ở bước trước trong cùng test (hoặc {{uniq}}, {{new.email}}). Webhook có chữ ký: header chữ ký đặt đúng là {{webhookSignature}}, bộ chạy tự ký HMAC-SHA256 trên body; kiểm chữ ký sai thì đặt chuỗi bất kỳ. Không đổi khóa webhook trong cấu hình.',
  '- Tải file không làm được bằng "fill": bước request thêm "files": {"<tên trường>": "anh.png"} (gửi multipart, các trường của body gửi kèm); trên giao diện dùng bước {"do": "upload", "testid": ..., "file": "anh.png"}. Bộ chạy tự tạo nội dung file.',
  '- Phần không kiểm được theo các quy tắc trên (cần cổng thanh toán thật, chờ hết hạn, lỗi máy chủ giả) thì KHÔNG viết test cho phần đó; không viết test ghi "BỊ CHẶN" hay "GIẢ ĐỊNH SEED".',
].join('\n');

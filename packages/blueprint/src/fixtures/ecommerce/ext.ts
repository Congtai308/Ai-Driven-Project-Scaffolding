import type { z } from 'zod';
import type { DataDesign, InterfaceDesign, RequirementAnalysis, TestPlan } from '../../partials';

/**
 * Mở rộng web bán hàng lên 41 chức năng (R21–R41): vận hành cửa hàng đầy đủ + khung quản trị có nhân viên (STAFF).
 * Tách file để phần R01–R20 giữ nguyên; index.ts ghép lại.
 */
type A = z.input<typeof RequirementAnalysis>;
type D = z.input<typeof DataDesign>;
type I = z.input<typeof InterfaceDesign>;
type Plan = z.input<typeof TestPlan>;
type T = Plan['tests'][number];
type Step = T['steps'][number];
type Actor = 'none' | 'admin' | 'staff' | 'customer' | 'customer2' | 'new' | 'invalid';
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Expect = Extract<Step, { do: 'request' }>['expect'];

const rq = (as: Actor, method: Method, path: string, body?: unknown, expect?: Expect, save?: Record<string, string>): Step => ({
  do: 'request', as, method, path, ...(body !== undefined ? { body } : {}), ...(expect ? { expect } : {}), ...(save ? { save } : {}),
});
const addCart = (code: string, quantity: number): Step => rq('new', 'POST', '/cart/items', { productCode: code, quantity }, { status: 200 });
const ship = { shippingName: 'Khách AT', shippingPhone: '0912345678', shippingAddress: '1 Nguyễn Huệ, Quận 1' };
const placeOrder = (extra: Record<string, unknown> = {}): Step => rq('new', 'POST', '/orders', { ...ship, paymentMethod: 'COD', ...extra }, { status: 201 }, { orderId: 'id' });
const setStatus = (status: string, as: Actor = 'admin'): Step => rq(as, 'PATCH', '/admin/orders/{{orderId}}/status', { status }, { status: 200 });
const img = (t: string) => `https://placehold.co/1200x400?text=${encodeURIComponent(t)}`;
const prod = (name: string, price: number, stock: number, categoryId: number, extra: Record<string, unknown> = {}) => ({ name, price, stock, categoryId, isActive: true, ...extra });

/* ================================================================== YÊU CẦU */
export const extRequirements: A['requirements'] = [
  {
    id: 'R21', title: 'Quên / đặt lại mật khẩu', priority: 'Must', roles: ['GUEST'],
    description: 'Người dùng quên mật khẩu nhận email (mô phỏng) chứa mã đặt lại và đặt mật khẩu mới.',
    flow: ['/login có link "Quên mật khẩu?" → /forgot-password', 'Nhập email → luôn báo cùng một thông báo (không tiết lộ email có tồn tại)', 'Email tồn tại → tạo mã 32 ký tự hex, hạn 30 phút, ghi email RESET_PASSWORD vào hộp thư mô phỏng (actionToken = mã)', '/reset-password?token=… nhập mật khẩu mới + nhập lại → về /login'],
    constraints: ['Mã dùng 1 lần; đặt lại xong mã cũ vô hiệu', 'Mật khẩu mới cùng quy tắc đăng ký'],
    edgeCases: [
      { case: 'Email không tồn tại', result: 'Vẫn báo "Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu"' },
      { case: 'Mã sai / hết hạn / đã dùng', result: '400 "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn"' },
    ],
    acceptance: ['Đăng nhập được bằng mật khẩu mới'],
  },
  {
    id: 'R22', title: 'Hộp thư hệ thống (email mô phỏng)', priority: 'Should', roles: ['ADMIN'],
    description: 'Mọi email hệ thống được lưu vào hộp thư mô phỏng; quản trị viên xem để kiểm tra.',
    flow: ['Gửi email khi: đăng ký (WELCOME), quên mật khẩu (RESET_PASSWORD), đặt hàng (ORDER_PLACED), đổi trạng thái đơn (ORDER_STATUS)', '/admin/emails bảng mới nhất trước, lọc theo người nhận / loại, bấm dòng xem nội dung'],
    constraints: ['Không gửi email thật; chỉ ghi bảng email_logs', 'Chỉ ADMIN xem'],
    edgeCases: [{ case: 'Không có email', result: 'EmptyState "Chưa có email nào"' }],
    acceptance: ['Mỗi sự kiện ghi đúng 1 email đúng loại'],
  },
  {
    id: 'R23', title: 'Banner trang chủ', priority: 'Should', roles: ['GUEST', 'ADMIN'],
    description: 'Quản trị viên quản lý banner; trang chủ hiển thị banner đang bật theo thứ tự.',
    flow: ['/ hiển thị banner isActive theo sortOrder tăng (tự chuyển 5 giây)', '/admin/banners thêm / sửa / bật-tắt / xóa'],
    constraints: ['Tiêu đề 1–100 ký tự', 'imageUrl là URL http(s)', 'sortOrder nguyên ≥ 0'],
    edgeCases: [{ case: 'Không có banner đang bật', result: 'Ẩn khu vực banner' }],
    acceptance: ['Banner tắt không hiển thị ở trang chủ'],
  },
  {
    id: 'R24', title: 'Sản phẩm nổi bật', priority: 'Should', roles: ['GUEST', 'ADMIN'],
    description: 'Quản trị viên đánh dấu sản phẩm nổi bật; trang chủ có khu "Nổi bật".',
    flow: ['Form sản phẩm có ô "Nổi bật"', 'Trang chủ hiển thị tối đa 8 sản phẩm nổi bật đang bán, mới nhất trước'],
    constraints: ['Sản phẩm ẩn không hiển thị dù nổi bật'],
    edgeCases: [{ case: 'Không có sản phẩm nổi bật', result: 'Ẩn khu "Nổi bật"' }],
    acceptance: ['Bật/tắt nổi bật cập nhật ngay trang chủ'],
  },
  {
    id: 'R25', title: 'Sản phẩm liên quan', priority: 'Could', roles: ['GUEST'],
    description: 'Trang chi tiết gợi ý tối đa 4 sản phẩm cùng danh mục.',
    flow: ['/products/:code hiển thị "Sản phẩm liên quan": cùng danh mục, đang bán, khác sản phẩm hiện tại, id tăng dần'],
    constraints: [],
    edgeCases: [{ case: 'Không có sản phẩm liên quan', result: 'Ẩn khu này' }],
    acceptance: ['Không gợi ý sản phẩm ẩn'],
  },
  {
    id: 'R26', title: 'Lọc theo khoảng giá', priority: 'Should', roles: ['GUEST'],
    description: 'Lọc danh sách sản phẩm theo giá từ – đến.',
    flow: ['Trang chủ có ô "Giá từ", "Giá đến" + nút "Lọc"', 'Đồng bộ ?minPrice=&maxPrice= (bao gồm 2 đầu)'],
    constraints: ['Giá là số nguyên ≥ 0'],
    edgeCases: [{ case: 'minPrice > maxPrice', result: '400 "Khoảng giá không hợp lệ"' }],
    acceptance: ['Kết hợp được với tìm, danh mục, sắp xếp'],
  },
  {
    id: 'R27', title: 'Gợi ý khi tìm kiếm', priority: 'Could', roles: ['GUEST'],
    description: 'Gõ vào ô tìm kiếm hiện tối đa 5 gợi ý tên sản phẩm.',
    flow: ['Gõ ≥ 2 ký tự, chờ 300 ms → gọi gợi ý', 'Bấm gợi ý → /products/:code'],
    constraints: ['Không phân biệt hoa thường; chỉ sản phẩm đang bán; sắp theo tên tăng'],
    edgeCases: [{ case: 'Dưới 2 ký tự', result: 'Trả mảng rỗng, không hiện gợi ý' }],
    acceptance: ['Gợi ý xuất hiện dưới ô tìm'],
  },
  {
    id: 'R28', title: 'Sản phẩm đã xem gần đây', priority: 'Could', roles: ['GUEST', 'CUSTOMER'],
    description: 'Trang chủ hiển thị tối đa 8 sản phẩm vừa xem (lưu trên trình duyệt).',
    flow: ['Mở /products/:code thành công → lưu mã vào localStorage (mới nhất lên đầu, không trùng)', 'Trang chủ có khu "Đã xem gần đây"'],
    constraints: ['Không gọi API riêng; dùng dữ liệu đã có'],
    edgeCases: [
      { case: 'Chưa xem sản phẩm nào', result: 'Ẩn khu "Đã xem gần đây"' },
      { case: 'Sản phẩm không tồn tại / bị ẩn', result: 'Không lưu' },
    ],
    acceptance: ['Thứ tự mới xem nhất lên đầu'],
  },
  {
    id: 'R29', title: 'Trang nội dung (giới thiệu, chính sách)', priority: 'Should', roles: ['GUEST', 'ADMIN'],
    description: 'Quản trị viên soạn trang tĩnh; khách xem tại /pages/:slug; footer liệt kê trang đã xuất bản.',
    flow: ['/admin/pages thêm / sửa / xuất bản / xóa', '/pages/:slug hiển thị tiêu đề + nội dung (văn bản thuần, giữ xuống dòng)'],
    constraints: ['Slug duy nhất dạng chữ thường-gạch-ngang', 'Tiêu đề 2–120 ký tự', 'Nội dung ≥ 10 ký tự'],
    edgeCases: [{ case: 'Trang chưa xuất bản hoặc không có', result: '404 "Trang không tồn tại"' }],
    acceptance: ['Footer có link tới mọi trang đã xuất bản'],
  },
  {
    id: 'R30', title: 'Liên hệ', priority: 'Should', roles: ['GUEST', 'ADMIN', 'STAFF'],
    description: 'Khách gửi liên hệ; quản trị/nhân viên xem và đánh dấu đã xử lý.',
    flow: ['/contact form họ tên, email, số điện thoại (không bắt buộc), nội dung', '/admin/contacts bảng mới nhất trước, lọc trạng thái, nút "Đã xử lý"'],
    constraints: ['Họ tên 2–50', 'Email hợp lệ', 'Nội dung 10–1000 ký tự'],
    edgeCases: [{ case: 'Dữ liệu sai', result: 'Lỗi theo từng ô' }],
    acceptance: ['Liên hệ mới có trạng thái NEW'],
  },
  {
    id: 'R31', title: 'Đăng ký nhận tin', priority: 'Could', roles: ['GUEST', 'ADMIN'],
    description: 'Ô đăng ký nhận tin ở footer; quản trị viên xem danh sách.',
    flow: ['Footer: nhập email → "Đăng ký"', '/admin/newsletter bảng email mới nhất trước'],
    constraints: ['Email lưu chữ thường, duy nhất'],
    edgeCases: [{ case: 'Email đã đăng ký', result: '409 "Email đã đăng ký nhận tin"' }],
    acceptance: ['Đăng ký thành công hiện toast'],
  },
  {
    id: 'R32', title: 'Thông báo trong web', priority: 'Should', roles: ['CUSTOMER'],
    description: 'Khách hàng nhận thông báo khi đơn đổi trạng thái hoặc yêu cầu đổi trả được xử lý.',
    flow: ['Header có chuông + số chưa đọc', '/notifications danh sách mới nhất trước; bấm 1 thông báo → đánh dấu đã đọc và mở đơn', 'Nút "Đánh dấu tất cả đã đọc"'],
    constraints: ['Tiêu đề "Đơn hàng #<id>"; nội dung "Đơn hàng của bạn đã chuyển sang: <nhãn trạng thái>"'],
    edgeCases: [
      { case: 'Thông báo của người khác', result: '404 "Thông báo không tồn tại"' },
      { case: 'Không có thông báo', result: 'EmptyState "Chưa có thông báo"' },
    ],
    acceptance: ['Số chưa đọc giảm ngay khi đọc'],
  },
  {
    id: 'R33', title: 'Nhận hàng & phí giao', priority: 'Must', roles: ['CUSTOMER', 'ADMIN'],
    description: 'Khách chọn nhận tại cửa hàng (miễn phí) hoặc giao tận nơi theo bảng phí tỉnh/thành; miễn phí giao khi đạt ngưỡng.',
    flow: ['/checkout chọn "Nhận tại cửa hàng" (mặc định) hoặc "Giao tận nơi" + tỉnh/thành', 'Phí giao = phí của tỉnh; tạm tính ≥ freeShippingThreshold (cài đặt) → 0', '/admin/shipping-zones quản lý phí theo tỉnh'],
    constraints: ['Tổng = tạm tính − giảm giá + phí giao', 'Phí ≥ 0; tỉnh duy nhất'],
    edgeCases: [{ case: 'Giao tận nơi mà tỉnh thiếu / không có trong bảng', result: '400 "Không giao hàng tới tỉnh/thành này"' }],
    acceptance: ['Phí giao lưu vào đơn tại thời điểm đặt'],
  },
  {
    id: 'R34', title: 'Hóa đơn in được', priority: 'Could', roles: ['CUSTOMER'],
    description: 'Khách hàng mở trang hóa đơn của đơn hàng và in.',
    flow: ['/orders/:id có nút "Hóa đơn" → /orders/:id/invoice', 'Trang không có header/footer; thông tin cửa hàng (cài đặt), người nhận, bảng sản phẩm, giảm giá, phí giao, tổng; nút "In" gọi window.print()'],
    constraints: ['Dùng lại GET /orders/:id và GET /settings'],
    edgeCases: [{ case: 'Đơn của người khác', result: 'not-found "Đơn hàng không tồn tại"' }],
    acceptance: ['Tổng trên hóa đơn khớp đơn'],
  },
  {
    id: 'R35', title: 'Yêu cầu đổi trả', priority: 'Should', roles: ['CUSTOMER', 'ADMIN', 'STAFF'],
    description: 'Khách hàng yêu cầu đổi trả đơn đã giao trong 7 ngày; quản trị/nhân viên chấp nhận hoặc từ chối.',
    flow: ['/orders/:id đơn DELIVERED ≤ 7 ngày (tính từ lúc chuyển DELIVERED) có nút "Yêu cầu đổi trả" → nhập lý do', '/admin/returns bảng yêu cầu, lọc trạng thái, nút "Chấp nhận" / "Từ chối" kèm ghi chú', 'Chấp nhận → cộng lại tồn kho các sản phẩm của đơn; gửi thông báo cho khách'],
    constraints: ['Mỗi đơn tối đa 1 yêu cầu', 'Lý do 10–500 ký tự'],
    edgeCases: [
      { case: 'Đơn chưa giao hoặc quá 7 ngày', result: '400 "Chỉ có thể đổi trả đơn đã giao trong 7 ngày"' },
      { case: 'Đã có yêu cầu', result: '409 "Đơn hàng đã có yêu cầu đổi trả"' },
      { case: 'Xử lý yêu cầu không còn PENDING', result: '400 "Yêu cầu đã được xử lý"' },
    ],
    acceptance: ['Tồn kho cộng đúng khi chấp nhận'],
  },
  {
    id: 'R36', title: 'Điều chỉnh tồn kho', priority: 'Should', roles: ['ADMIN', 'STAFF'],
    description: 'Nhập kho / xuất hủy có lý do, lưu lịch sử.',
    flow: ['/admin/products nút "Tồn kho" trong dòng → form số lượng (+ nhập, − xuất) + lý do', 'Lịch sử điều chỉnh của sản phẩm, mới nhất trước'],
    constraints: ['Số lượng nguyên khác 0', 'Tồn kho sau điều chỉnh ≥ 0'],
    edgeCases: [{ case: 'Tồn kho thành âm', result: '400 "Tồn kho không được âm"' }],
    acceptance: ['Mỗi lần điều chỉnh 1 dòng lịch sử ghi người thực hiện'],
  },
  {
    id: 'R37', title: 'Nhật ký quản trị', priority: 'Should', roles: ['ADMIN'],
    description: 'Mọi thao tác ghi dữ liệu của ADMIN/STAFF được ghi nhật ký.',
    flow: ['Mỗi request POST/PUT/PATCH/DELETE thành công tới endpoint quyền ADMIN hoặc STAFF → 1 dòng: người làm, action (= id endpoint), entityId, thời gian', '/admin/audit-logs bảng mới nhất trước, lọc theo action'],
    constraints: ['Request GET không ghi', 'Request lỗi không ghi'],
    edgeCases: [{ case: 'STAFF mở nhật ký', result: '403' }],
    acceptance: ['Truy được ai đã đổi gì'],
  },
  {
    id: 'R38', title: 'Nhân viên (STAFF)', priority: 'Must', roles: ['ADMIN', 'STAFF'],
    description: 'Quản trị viên tạo tài khoản nhân viên; nhân viên chỉ làm phần vận hành.',
    flow: ['/admin/users nút "Thêm nhân viên"', 'STAFF đăng nhập → /admin/orders; menu quản trị chỉ hiện mục được phép', 'STAFF được: đơn hàng, đổi trả, liên hệ, xem sản phẩm, điều chỉnh tồn kho'],
    constraints: ['Quyền "ADMIN hoặc STAFF" ghi rõ ở từng endpoint; còn lại chỉ ADMIN'],
    edgeCases: [
      { case: 'STAFF gọi API chỉ dành cho ADMIN', result: '403' },
      { case: 'Tạo tài khoản role khác STAFF', result: '400 errors.role "Chỉ tạo được tài khoản nhân viên"' },
    ],
    acceptance: ['STAFF đổi được trạng thái đơn, không vào được quản lý người dùng'],
  },
  {
    id: 'R39', title: 'Cài đặt cửa hàng', priority: 'Should', roles: ['ADMIN'],
    description: 'Tên cửa hàng, hotline, email, địa chỉ, ngưỡng sắp hết hàng, ngưỡng miễn phí giao.',
    flow: ['/admin/settings form 1 trang', 'Footer hiển thị tên + hotline; thống kê dùng ngưỡng sắp hết hàng'],
    constraints: ['Hotline 10 số bắt đầu 0', 'Ngưỡng là số nguyên ≥ 0'],
    edgeCases: [{ case: 'Dữ liệu sai', result: 'Lỗi theo từng ô' }],
    acceptance: ['Đổi cài đặt có hiệu lực ngay'],
  },
  {
    id: 'R40', title: 'Báo cáo doanh thu', priority: 'Should', roles: ['ADMIN'],
    description: 'Doanh thu và số đơn theo ngày trong khoảng chọn + top sản phẩm bán chạy.',
    flow: ['/admin/reports chọn từ ngày – đến ngày (mặc định 7 ngày gần nhất tính cả hôm nay)', 'Biểu đồ cột doanh thu theo ngày, tổng doanh thu, tổng đơn, bảng top 5 sản phẩm theo số lượng'],
    constraints: ['Chỉ tính đơn PAID và không CANCELLED; ngày theo giờ Asia/Ho_Chi_Minh', 'Mọi ngày trong khoảng đều có dòng (ngày không có đơn = 0)'],
    edgeCases: [
      { case: 'from > to', result: '400 "Khoảng ngày không hợp lệ"' },
      { case: 'Khoảng > 92 ngày', result: '400 "Khoảng ngày tối đa 92 ngày"' },
    ],
    acceptance: ['Tổng doanh thu khớp thống kê'],
  },
  {
    id: 'R41', title: 'Kiểm duyệt đánh giá', priority: 'Could', roles: ['ADMIN'],
    description: 'Quản trị viên ẩn / hiện đánh giá không phù hợp.',
    flow: ['/admin/reviews bảng đánh giá mới nhất trước (sản phẩm, người viết, số sao, nhận xét, trạng thái)', 'Nút "Ẩn" / "Hiện"'],
    constraints: ['Đánh giá ẩn không hiện công khai, không tính điểm trung bình, vẫn chặn người đó đánh giá lại'],
    edgeCases: [{ case: 'Id không tồn tại', result: '404 "Đánh giá không tồn tại"' }],
    acceptance: ['Điểm trung bình cập nhật ngay khi ẩn'],
  },
];

export const extModules: A['modules'] = [
  { id: 'mail', name: 'Email mô phỏng', responsibility: 'MailService.send(type, to, subject, body, actionToken?) ghi email_logs (nội bộ)', requirements: ['R22'], entities: ['EmailLog'], dependsOn: [], internal: true },
  { id: 'audit', name: 'Nhật ký', responsibility: 'Interceptor ghi audit_logs cho request ghi thành công tới endpoint ADMIN/STAFF (nội bộ)', requirements: ['R37'], entities: ['AuditLog'], dependsOn: [], internal: true },
  { id: 'mailbox', name: 'Hộp thư quản trị', responsibility: 'Xem email mô phỏng', requirements: ['R22'], entities: ['EmailLog'], dependsOn: ['auth'] },
  { id: 'audit-logs', name: 'Xem nhật ký', responsibility: 'Danh sách nhật ký quản trị', requirements: ['R37'], entities: ['AuditLog'], dependsOn: ['auth'] },
  { id: 'settings', name: 'Cài đặt', responsibility: 'Cài đặt cửa hàng (1 bản ghi)', requirements: ['R39'], entities: ['Setting'], dependsOn: ['auth'] },
  { id: 'content', name: 'Nội dung', responsibility: 'Banner, trang tĩnh', requirements: ['R23', 'R29'], entities: ['Banner', 'CmsPage'], dependsOn: ['auth'] },
  { id: 'contact', name: 'Liên hệ & nhận tin', responsibility: 'Liên hệ, đăng ký nhận tin', requirements: ['R30', 'R31'], entities: ['ContactMessage', 'NewsletterSubscriber'], dependsOn: ['auth'] },
  { id: 'notifications', name: 'Thông báo', responsibility: 'Thông báo trong web cho khách hàng', requirements: ['R32'], entities: ['Notification'], dependsOn: ['auth'] },
  { id: 'shipping', name: 'Phí giao', responsibility: 'Bảng phí giao theo tỉnh, tính phí', requirements: ['R33'], entities: ['ShippingZone'], dependsOn: ['auth', 'settings'] },
  { id: 'inventory', name: 'Tồn kho', responsibility: 'Điều chỉnh tồn kho + lịch sử', requirements: ['R36'], entities: ['InventoryLog', 'Product'], dependsOn: ['products'] },
  { id: 'returns', name: 'Đổi trả', responsibility: 'Yêu cầu đổi trả, duyệt, hoàn kho', requirements: ['R35'], entities: ['ReturnRequest', 'Order', 'OrderStatusHistory', 'Product'], dependsOn: ['orders', 'notifications'], transactions: ['Chấp nhận đổi trả: đổi trạng thái + cộng tồn kho + tạo thông báo'] },
  { id: 'reports', name: 'Báo cáo', responsibility: 'Doanh thu theo ngày, top sản phẩm', requirements: ['R40'], entities: ['Order', 'OrderItem'], dependsOn: ['orders'] },
];

/* ================================================================== DỮ LIỆU */
export const extEnums: D['enums'] = [
  { name: 'DeliveryMethod', values: ['PICKUP', 'DELIVERY'], labels: { PICKUP: 'Nhận tại cửa hàng', DELIVERY: 'Giao tận nơi' } },
  { name: 'EmailType', values: ['WELCOME', 'RESET_PASSWORD', 'ORDER_PLACED', 'ORDER_STATUS'], labels: { WELCOME: 'Chào mừng', RESET_PASSWORD: 'Đặt lại mật khẩu', ORDER_PLACED: 'Đặt hàng', ORDER_STATUS: 'Trạng thái đơn' } },
  { name: 'ContactStatus', values: ['NEW', 'DONE'], labels: { NEW: 'Mới', DONE: 'Đã xử lý' } },
  { name: 'ReturnStatus', values: ['PENDING', 'APPROVED', 'REJECTED'], labels: { PENDING: 'Chờ xử lý', APPROVED: 'Đã chấp nhận', REJECTED: 'Đã từ chối' } },
];

export const extEntities: D['entities'] = [
  {
    name: 'PasswordResetToken', table: 'password_reset_tokens', timestamps: false,
    fields: [
      { name: 'id', type: 'id' },
      { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'cascade' } },
      { name: 'token', type: 'string', max: 64, unique: true, note: '32 ký tự hex ngẫu nhiên (crypto)' },
      { name: 'expiresAt', type: 'datetime' },
      { name: 'usedAt', type: 'datetime', nullable: true },
    ],
  },
  {
    name: 'EmailLog', table: 'email_logs', description: 'Hộp thư mô phỏng (R22)',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'to', type: 'string', max: 255, index: true },
      { name: 'type', type: 'enum', enum: 'EmailType' },
      { name: 'subject', type: 'string', max: 200 },
      { name: 'body', type: 'text' },
      { name: 'actionToken', type: 'string', max: 64, nullable: true, note: 'mã trong link (thay cho email thật khi kiểm thử)' },
    ],
  },
  {
    name: 'Banner', table: 'banners',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'title', type: 'string', max: 100 },
      { name: 'imageUrl', type: 'string', max: 500 },
      { name: 'linkUrl', type: 'string', max: 500, nullable: true },
      { name: 'sortOrder', type: 'int', min: 0, default: 0 },
      { name: 'isActive', type: 'bool', default: true },
    ],
  },
  {
    name: 'CmsPage', table: 'cms_pages',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'slug', type: 'string', max: 80, unique: true },
      { name: 'title', type: 'string', max: 120 },
      { name: 'content', type: 'text' },
      { name: 'isPublished', type: 'bool', default: false },
    ],
  },
  {
    name: 'ContactMessage', table: 'contact_messages',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'fullName', type: 'string', max: 50 },
      { name: 'email', type: 'string', max: 255 },
      { name: 'phone', type: 'string', max: 10, nullable: true },
      { name: 'message', type: 'string', max: 1000 },
      { name: 'status', type: 'enum', enum: 'ContactStatus', default: 'NEW', index: true },
    ],
  },
  {
    name: 'NewsletterSubscriber', table: 'newsletter_subscribers',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'email', type: 'string', max: 255, unique: true, note: 'chữ thường' },
    ],
  },
  {
    name: 'Notification', table: 'notifications',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'cascade' }, index: true },
      { name: 'title', type: 'string', max: 120 },
      { name: 'message', type: 'string', max: 500 },
      { name: 'orderId', type: 'int', nullable: true, note: 'mở đơn khi bấm' },
      { name: 'isRead', type: 'bool', default: false },
    ],
  },
  {
    name: 'ShippingZone', table: 'shipping_zones',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'province', type: 'string', max: 50, unique: true },
      { name: 'fee', type: 'money', min: 0 },
    ],
  },
  {
    name: 'ReturnRequest', table: 'return_requests',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'orderId', type: 'ref', ref: { entity: 'Order', onDelete: 'cascade' }, unique: true },
      { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'cascade' } },
      { name: 'reason', type: 'string', max: 500 },
      { name: 'status', type: 'enum', enum: 'ReturnStatus', default: 'PENDING', index: true },
      { name: 'adminNote', type: 'string', max: 500, nullable: true },
    ],
  },
  {
    name: 'InventoryLog', table: 'inventory_logs',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'productId', type: 'ref', ref: { entity: 'Product', onDelete: 'cascade' }, index: true },
      { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'restrict' } },
      { name: 'change', type: 'int', note: '≠ 0; + nhập, − xuất' },
      { name: 'reason', type: 'string', max: 200 },
      { name: 'stockAfter', type: 'int', min: 0 },
    ],
  },
  {
    name: 'AuditLog', table: 'audit_logs',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'restrict' } },
      { name: 'action', type: 'string', max: 80, index: true, note: '= id endpoint, vd admin-categories.create' },
      { name: 'entityId', type: 'string', max: 50, nullable: true, note: 'id/mã bản ghi bị tác động (tham số đường dẫn hoặc id trong response)' },
    ],
  },
  {
    name: 'Setting', table: 'settings', description: 'Đúng 1 bản ghi id = 1',
    fields: [
      { name: 'id', type: 'id' },
      { name: 'shopName', type: 'string', max: 100 },
      { name: 'hotline', type: 'string', max: 10, pattern: '^0\\d{9}$' },
      { name: 'email', type: 'string', max: 255 },
      { name: 'address', type: 'string', max: 255 },
      { name: 'lowStockThreshold', type: 'int', min: 0, default: 5 },
      { name: 'freeShippingThreshold', type: 'money', min: 0, default: 1000000, note: '0 = tắt miễn phí giao' },
    ],
  },
];

export const extSeedRecords: D['seed']['records'] = [
  {
    entity: 'Banner',
    rows: [
      { id: 1, title: 'Bộ sưu tập Thu Đông', imageUrl: img('Thu Dong'), linkUrl: '/?category=ao', sortOrder: 2, isActive: true },
      { id: 2, title: 'Giảm 10% cho đơn từ 200.000 ₫', imageUrl: img('GIAM10'), linkUrl: '/', sortOrder: 1, isActive: true },
      { id: 3, title: 'Banner cũ', imageUrl: img('Cu'), linkUrl: null, sortOrder: 3, isActive: false },
    ],
  },
  {
    entity: 'CmsPage',
    rows: [
      { id: 1, slug: 'gioi-thieu', title: 'Giới thiệu ShopVN', content: 'ShopVN là cửa hàng thời trang trực tuyến.\nChúng tôi giao hàng toàn quốc.', isPublished: true },
      { id: 2, slug: 'chinh-sach-doi-tra', title: 'Chính sách đổi trả', content: 'Đổi trả trong 7 ngày kể từ khi nhận hàng.\nSản phẩm còn nguyên tem mác.', isPublished: true },
      { id: 3, slug: 'ban-nhap', title: 'Bản nháp', content: 'Nội dung chưa xuất bản.', isPublished: false },
    ],
  },
  { entity: 'ShippingZone', rows: [{ id: 1, province: 'TP.HCM', fee: 20000 }, { id: 2, province: 'Hà Nội', fee: 30000 }, { id: 3, province: 'Đà Nẵng', fee: 25000 }] },
  { entity: 'Setting', rows: [{ id: 1, shopName: 'ShopVN', hotline: '0900000000', email: 'hotro@shopvn.vn', address: '1 Lê Lợi, Quận 1, TP.HCM', lowStockThreshold: 5, freeShippingThreshold: 1000000 }] },
  { entity: 'ContactMessage', rows: [{ id: 1, fullName: 'Nguyễn Văn A', email: 'a@example.com', phone: null, message: 'Cho hỏi shop có giao hàng tỉnh không?', status: 'NEW' }] },
  { entity: 'NewsletterSubscriber', rows: [{ id: 1, email: 'tin@example.com' }] },
];

export const extSeedRules: string[] = [
  'Không seed email_logs, notifications, return_requests, inventory_logs, audit_logs, password_reset_tokens (seed không đi qua API nên không sinh email/nhật ký)',
  'Đơn seed id 1: createdAt và mốc DELIVERED trong lịch sử = thời điểm seed (trong hạn đổi trả 7 ngày, nằm trong báo cáo 7 ngày gần nhất)',
  'Tài khoản STAFF tạo sau 3 tài khoản cũ (id 4)',
];

/* ================================================================== API */
export const extObjects: I['api']['objects'] = [
  { name: 'EmailLog', shape: '{ id, to, type, subject, body, actionToken, createdAt }' },
  { name: 'Banner', shape: '{ id, title, imageUrl, linkUrl, sortOrder, isActive }' },
  { name: 'CmsPage', shape: '{ id, slug, title, content, isPublished, updatedAt }' },
  { name: 'Notification', shape: '{ id, title, message, orderId, isRead, createdAt }' },
  { name: 'ReturnRequest', shape: '{ id, orderId, reason, status, adminNote, createdAt, user: { id, email, fullName } }' },
  { name: 'Settings', shape: '{ shopName, hotline, email, address, lowStockThreshold, freeShippingThreshold }' },
];

const notFound = (msg: string, when = 'không có id') => ({ status: 404, message: msg, when });
const paged = [{ name: 'page', type: 'int', required: false }, { name: 'limit', type: 'int', required: false }];

export const extEndpoints: I['endpoints'] = [
  /* --- R21 */
  {
    id: 'auth.forgot-password', module: 'auth', method: 'POST', path: '/auth/forgot-password', auth: 'public', requirements: ['R21'],
    summary: 'Yêu cầu đặt lại mật khẩu (luôn trả cùng thông báo)', body: [{ name: 'email', type: 'string' }],
    status: 200, response: '{ message: "Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu" }',
    errors: [{ status: 400, field: 'email', message: 'Email không hợp lệ', when: 'sai định dạng' }],
  },
  {
    id: 'auth.reset-password', module: 'auth', method: 'POST', path: '/auth/reset-password', auth: 'public', requirements: ['R21'],
    summary: 'Đặt mật khẩu mới bằng mã', body: [{ name: 'token', type: 'string' }, { name: 'newPassword', type: 'string', rule: 'như đăng ký' }, { name: 'confirmPassword', type: 'string' }],
    status: 204, response: '(rỗng)',
    errors: [
      { status: 400, field: 'newPassword', message: 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số', when: 'mật khẩu yếu' },
      { status: 400, field: 'confirmPassword', message: 'Mật khẩu nhập lại không khớp', when: 'không khớp' },
      { status: 400, message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn', when: 'mã sai / hết hạn / đã dùng' },
    ],
  },
  /* --- R22 */
  {
    id: 'admin-emails.list', module: 'mailbox', method: 'GET', path: '/admin/emails', auth: 'ADMIN', requirements: ['R22'],
    summary: 'Email mô phỏng, mới nhất trước', paged: true,
    query: [{ name: 'to', type: 'string', required: false, rule: 'khớp chính xác, không phân biệt hoa thường' }, { name: 'type', type: 'EmailType', required: false }, ...paged],
    status: 200, response: 'phân trang EmailLog[]',
  },
  /* --- R23 */
  { id: 'banners.list', module: 'content', method: 'GET', path: '/banners', auth: 'public', requirements: ['R23'], summary: 'Banner đang bật theo sortOrder tăng, rồi id tăng', status: 200, response: 'Banner[]' },
  { id: 'admin-banners.list', module: 'content', method: 'GET', path: '/admin/banners', auth: 'ADMIN', requirements: ['R23'], summary: 'Mọi banner theo sortOrder tăng', status: 200, response: 'Banner[]' },
  {
    id: 'admin-banners.create', module: 'content', method: 'POST', path: '/admin/banners', auth: 'ADMIN', requirements: ['R23'], summary: 'Tạo banner',
    body: [{ name: 'title', type: 'string', rule: '1–100' }, { name: 'imageUrl', type: 'string', rule: 'URL http(s)' }, { name: 'linkUrl', type: 'string', required: false }, { name: 'sortOrder', type: 'int', required: false, rule: '≥ 0, mặc định 0' }, { name: 'isActive', type: 'boolean', required: false, rule: 'mặc định true' }],
    status: 201, response: 'Banner',
    errors: [
      { status: 400, field: 'title', message: 'Vui lòng nhập tiêu đề', when: 'rỗng' },
      { status: 400, field: 'imageUrl', message: 'URL ảnh không hợp lệ', when: 'không phải URL http(s)' },
    ],
  },
  {
    id: 'admin-banners.update', module: 'content', method: 'PUT', path: '/admin/banners/:id', auth: 'ADMIN', requirements: ['R23'], summary: 'Sửa banner (body như tạo)',
    body: [{ name: 'title', type: 'string' }, { name: 'imageUrl', type: 'string' }, { name: 'linkUrl', type: 'string', required: false }, { name: 'sortOrder', type: 'int', required: false }, { name: 'isActive', type: 'boolean', required: false }],
    status: 200, response: 'Banner', errors: [notFound('Banner không tồn tại')],
  },
  { id: 'admin-banners.delete', module: 'content', method: 'DELETE', path: '/admin/banners/:id', auth: 'ADMIN', requirements: ['R23'], summary: 'Xóa banner', status: 204, response: '(rỗng)', errors: [notFound('Banner không tồn tại')] },
  /* --- R24, R25, R26, R27 (module products) */
  { id: 'products.featured', module: 'products', method: 'GET', path: '/products/featured', auth: 'public', requirements: ['R24'], summary: 'Tối đa 8 sản phẩm nổi bật đang bán, mới nhất trước (khai báo route TRƯỚC /products/:code)', status: 200, response: 'Product[]' },
  {
    id: 'products.related', module: 'products', method: 'GET', path: '/products/:code/related', auth: 'public', requirements: ['R25'],
    summary: 'Tối đa 4 sản phẩm cùng danh mục, đang bán, khác sản phẩm này, id tăng', status: 200, response: 'Product[]',
    errors: [{ status: 404, message: 'Sản phẩm không tồn tại', when: 'không có hoặc isActive=false' }],
  },
  {
    id: 'products.suggest', module: 'products', method: 'GET', path: '/products/suggest', auth: 'public', requirements: ['R27'],
    summary: 'Gợi ý tên (khai báo route TRƯỚC /products/:code)', query: [{ name: 'q', type: 'string', rule: '< 2 ký tự → []' }],
    status: 200, response: '[{ code, name }] tối đa 5, sắp theo name tăng',
  },
  /* --- R29 */
  { id: 'pages.detail', module: 'content', method: 'GET', path: '/pages/:slug', auth: 'public', requirements: ['R29'], summary: 'Trang đã xuất bản', status: 200, response: 'CmsPage', errors: [{ status: 404, message: 'Trang không tồn tại', when: 'không có hoặc chưa xuất bản' }] },
  { id: 'pages.list', module: 'content', method: 'GET', path: '/pages', auth: 'public', requirements: ['R29'], summary: 'Trang đã xuất bản cho footer, id tăng', status: 200, response: '[{ slug, title }]' },
  { id: 'admin-pages.list', module: 'content', method: 'GET', path: '/admin/pages', auth: 'ADMIN', requirements: ['R29'], summary: 'Mọi trang, id tăng', status: 200, response: 'CmsPage[]' },
  {
    id: 'admin-pages.create', module: 'content', method: 'POST', path: '/admin/pages', auth: 'ADMIN', requirements: ['R29'], summary: 'Tạo trang',
    body: [{ name: 'slug', type: 'string', rule: '^[a-z0-9]+(-[a-z0-9]+)*$' }, { name: 'title', type: 'string', rule: '2–120' }, { name: 'content', type: 'string', rule: '≥ 10' }, { name: 'isPublished', type: 'boolean', required: false, rule: 'mặc định false' }],
    status: 201, response: 'CmsPage',
    errors: [
      { status: 400, field: 'slug', message: 'Slug chỉ gồm chữ thường, số và dấu gạch ngang', when: 'sai dạng' },
      { status: 400, field: 'content', message: 'Nội dung tối thiểu 10 ký tự', when: 'ngắn' },
      { status: 409, message: 'Slug đã tồn tại', when: 'trùng slug' },
    ],
  },
  {
    id: 'admin-pages.update', module: 'content', method: 'PUT', path: '/admin/pages/:slug', auth: 'ADMIN', requirements: ['R29'], summary: 'Sửa trang (không đổi slug)',
    body: [{ name: 'title', type: 'string' }, { name: 'content', type: 'string' }, { name: 'isPublished', type: 'boolean', required: false }],
    status: 200, response: 'CmsPage', errors: [{ status: 404, message: 'Trang không tồn tại', when: 'không có slug' }],
  },
  { id: 'admin-pages.delete', module: 'content', method: 'DELETE', path: '/admin/pages/:slug', auth: 'ADMIN', requirements: ['R29'], summary: 'Xóa trang', status: 204, response: '(rỗng)', errors: [{ status: 404, message: 'Trang không tồn tại', when: 'không có slug' }] },
  /* --- R30, R31 */
  {
    id: 'contact.create', module: 'contact', method: 'POST', path: '/contact', auth: 'public', requirements: ['R30'], summary: 'Gửi liên hệ',
    body: [{ name: 'fullName', type: 'string', rule: '2–50' }, { name: 'email', type: 'string' }, { name: 'phone', type: 'string', required: false, rule: '^0\\d{9}$' }, { name: 'message', type: 'string', rule: '10–1000' }],
    status: 201, response: '{ id, status }',
    errors: [
      { status: 400, field: 'fullName', message: 'Họ tên từ 2 đến 50 ký tự', when: 'sai độ dài' },
      { status: 400, field: 'email', message: 'Email không hợp lệ', when: 'sai định dạng' },
      { status: 400, field: 'phone', message: 'Số điện thoại không hợp lệ', when: 'sai định dạng' },
      { status: 400, field: 'message', message: 'Nội dung từ 10 đến 1000 ký tự', when: 'sai độ dài' },
    ],
  },
  {
    id: 'admin-contacts.list', module: 'contact', method: 'GET', path: '/admin/contacts', auth: 'STAFF', requirements: ['R30'], summary: 'Liên hệ mới nhất trước', paged: true,
    query: [{ name: 'status', type: 'ContactStatus', required: false }, ...paged], status: 200, response: 'phân trang { id, fullName, email, phone, message, status, createdAt }[]',
  },
  {
    id: 'admin-contacts.status', module: 'contact', method: 'PATCH', path: '/admin/contacts/:id', auth: 'STAFF', requirements: ['R30'], summary: 'Đổi trạng thái liên hệ',
    body: [{ name: 'status', type: 'ContactStatus' }], status: 200, response: '{ id, status }', errors: [notFound('Liên hệ không tồn tại')],
  },
  {
    id: 'newsletter.subscribe', module: 'contact', method: 'POST', path: '/newsletter', auth: 'public', requirements: ['R31'], summary: 'Đăng ký nhận tin',
    body: [{ name: 'email', type: 'string' }], status: 201, response: '{ email }',
    errors: [{ status: 400, field: 'email', message: 'Email không hợp lệ', when: 'sai định dạng' }, { status: 409, message: 'Email đã đăng ký nhận tin', when: 'đã có' }],
  },
  { id: 'admin-newsletter.list', module: 'contact', method: 'GET', path: '/admin/newsletter', auth: 'ADMIN', requirements: ['R31'], summary: 'Email nhận tin, mới nhất trước', paged: true, query: paged, status: 200, response: 'phân trang { id, email, createdAt }[]' },
  /* --- R32 */
  { id: 'notifications.list', module: 'notifications', method: 'GET', path: '/notifications', auth: 'CUSTOMER', requirements: ['R32'], summary: '50 thông báo mới nhất + số chưa đọc', status: 200, response: '{ data: Notification[], unreadCount }' },
  { id: 'notifications.read', module: 'notifications', method: 'POST', path: '/notifications/:id/read', auth: 'CUSTOMER', requirements: ['R32'], summary: 'Đánh dấu đã đọc', status: 200, response: 'Notification', errors: [notFound('Thông báo không tồn tại', 'không có hoặc của người khác')] },
  { id: 'notifications.read-all', module: 'notifications', method: 'POST', path: '/notifications/read-all', auth: 'CUSTOMER', requirements: ['R32'], summary: 'Đánh dấu tất cả đã đọc (route khai báo TRƯỚC /:id/read)', status: 200, response: '{ unreadCount: 0 }' },
  /* --- R33 */
  { id: 'shipping.zones', module: 'shipping', method: 'GET', path: '/shipping-zones', auth: 'public', requirements: ['R33'], summary: 'Bảng phí giao, id tăng', status: 200, response: '[{ id, province, fee }]' },
  {
    id: 'admin-shipping.create', module: 'shipping', method: 'POST', path: '/admin/shipping-zones', auth: 'ADMIN', requirements: ['R33'], summary: 'Thêm tỉnh',
    body: [{ name: 'province', type: 'string', rule: '2–50' }, { name: 'fee', type: 'int', rule: '≥ 0' }], status: 201, response: '{ id, province, fee }',
    errors: [{ status: 400, field: 'fee', message: 'Phí giao hàng không được âm', when: 'fee < 0' }, { status: 409, message: 'Tỉnh/thành đã có phí giao hàng', when: 'trùng tỉnh' }],
  },
  {
    id: 'admin-shipping.update', module: 'shipping', method: 'PUT', path: '/admin/shipping-zones/:id', auth: 'ADMIN', requirements: ['R33'], summary: 'Sửa (body như thêm)',
    body: [{ name: 'province', type: 'string' }, { name: 'fee', type: 'int' }], status: 200, response: '{ id, province, fee }', errors: [notFound('Không tìm thấy tỉnh/thành')],
  },
  { id: 'admin-shipping.delete', module: 'shipping', method: 'DELETE', path: '/admin/shipping-zones/:id', auth: 'ADMIN', requirements: ['R33'], summary: 'Xóa', status: 204, response: '(rỗng)', errors: [notFound('Không tìm thấy tỉnh/thành')] },
  /* --- R35 */
  {
    id: 'returns.create', module: 'returns', method: 'POST', path: '/orders/:id/return', auth: 'CUSTOMER', requirements: ['R35'], summary: 'Yêu cầu đổi trả',
    body: [{ name: 'reason', type: 'string', rule: '10–500' }], status: 201, response: 'ReturnRequest',
    errors: [
      { status: 400, field: 'reason', message: 'Lý do từ 10 đến 500 ký tự', when: 'sai độ dài' },
      { status: 400, message: 'Chỉ có thể đổi trả đơn đã giao trong 7 ngày', when: 'chưa DELIVERED hoặc quá 7 ngày' },
      { status: 404, message: 'Đơn hàng không tồn tại', when: 'không có hoặc của người khác' },
      { status: 409, message: 'Đơn hàng đã có yêu cầu đổi trả', when: 'đã có yêu cầu' },
    ],
  },
  { id: 'admin-returns.list', module: 'returns', method: 'GET', path: '/admin/returns', auth: 'STAFF', requirements: ['R35'], summary: 'Yêu cầu mới nhất trước', paged: true, query: [{ name: 'status', type: 'ReturnStatus', required: false }, ...paged], status: 200, response: 'phân trang ReturnRequest[]' },
  {
    id: 'admin-returns.process', module: 'returns', method: 'PATCH', path: '/admin/returns/:id', auth: 'STAFF', requirements: ['R35'],
    summary: 'Chấp nhận (hoàn kho + thông báo "Yêu cầu đổi trả đơn hàng #<id> đã được chấp nhận") / từ chối (thông báo "… đã bị từ chối")',
    body: [{ name: 'status', type: 'APPROVED | REJECTED' }, { name: 'adminNote', type: 'string', required: false, rule: '≤ 500' }],
    status: 200, response: 'ReturnRequest',
    errors: [{ status: 400, message: 'Yêu cầu đã được xử lý', when: 'không còn PENDING' }, notFound('Yêu cầu đổi trả không tồn tại')],
  },
  /* --- R36 */
  {
    id: 'admin-inventory.adjust', module: 'inventory', method: 'POST', path: '/admin/products/:code/stock', auth: 'STAFF', requirements: ['R36'],
    summary: 'Điều chỉnh tồn kho (transaction: cập nhật stock + ghi inventory_logs)', body: [{ name: 'change', type: 'int', rule: '≠ 0' }, { name: 'reason', type: 'string', rule: '1–200' }],
    status: 200, response: 'Product',
    errors: [
      { status: 400, field: 'change', message: 'Số lượng điều chỉnh phải khác 0', when: 'change = 0' },
      { status: 400, field: 'reason', message: 'Vui lòng nhập lý do', when: 'rỗng' },
      { status: 400, message: 'Tồn kho không được âm', when: 'stock + change < 0' },
      { status: 404, message: 'Sản phẩm không tồn tại', when: 'không có mã' },
    ],
  },
  {
    id: 'admin-inventory.logs', module: 'inventory', method: 'GET', path: '/admin/products/:code/stock-logs', auth: 'STAFF', requirements: ['R36'],
    summary: '50 lần điều chỉnh mới nhất', status: 200, response: '[{ id, change, reason, stockAfter, createdAt, user: { fullName } }]',
    errors: [{ status: 404, message: 'Sản phẩm không tồn tại', when: 'không có mã' }],
  },
  /* --- R37 */
  {
    id: 'admin-audit.list', module: 'audit-logs', method: 'GET', path: '/admin/audit-logs', auth: 'ADMIN', requirements: ['R37'], summary: 'Nhật ký mới nhất trước', paged: true,
    query: [{ name: 'action', type: 'string', required: false, rule: 'khớp chính xác' }, ...paged], status: 200, response: 'phân trang { id, action, entityId, createdAt, user: { id, email, fullName } }[]',
  },
  /* --- R38 */
  {
    id: 'admin-users.create', module: 'users', method: 'POST', path: '/admin/users', auth: 'ADMIN', requirements: ['R38'], summary: 'Tạo tài khoản nhân viên',
    body: [{ name: 'fullName', type: 'string', rule: '2–50' }, { name: 'email', type: 'string' }, { name: 'password', type: 'string', rule: 'như đăng ký' }, { name: 'role', type: 'STAFF' }],
    status: 201, response: 'User',
    errors: [
      { status: 400, field: 'role', message: 'Chỉ tạo được tài khoản nhân viên', when: 'role ≠ STAFF' },
      { status: 400, field: 'password', message: 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số', when: 'mật khẩu yếu' },
      { status: 409, message: 'Email đã được sử dụng', when: 'trùng email' },
    ],
  },
  /* --- R39 */
  { id: 'settings.public', module: 'settings', method: 'GET', path: '/settings', auth: 'public', requirements: ['R39'], summary: 'Cài đặt công khai', status: 200, response: '{ shopName, hotline, email, address, freeShippingThreshold }' },
  { id: 'admin-settings.get', module: 'settings', method: 'GET', path: '/admin/settings', auth: 'ADMIN', requirements: ['R39'], summary: 'Toàn bộ cài đặt', status: 200, response: 'Settings' },
  {
    id: 'admin-settings.update', module: 'settings', method: 'PUT', path: '/admin/settings', auth: 'ADMIN', requirements: ['R39'], summary: 'Lưu cài đặt (đủ 6 trường)',
    body: [{ name: 'shopName', type: 'string', rule: '2–100' }, { name: 'hotline', type: 'string', rule: '^0\\d{9}$' }, { name: 'email', type: 'string' }, { name: 'address', type: 'string', rule: '1–255' }, { name: 'lowStockThreshold', type: 'int', rule: '≥ 0' }, { name: 'freeShippingThreshold', type: 'int', rule: '≥ 0' }],
    status: 200, response: 'Settings',
    errors: [
      { status: 400, field: 'hotline', message: 'Số điện thoại không hợp lệ', when: 'sai định dạng' },
      { status: 400, field: 'lowStockThreshold', message: 'Ngưỡng sắp hết hàng không được âm', when: '< 0' },
      { status: 400, field: 'email', message: 'Email không hợp lệ', when: 'sai định dạng' },
    ],
  },
  /* --- R40 */
  {
    id: 'admin-reports.revenue', module: 'reports', method: 'GET', path: '/admin/reports/revenue', auth: 'ADMIN', requirements: ['R40'], summary: 'Doanh thu theo ngày + top 5 sản phẩm theo số lượng',
    query: [{ name: 'from', type: 'YYYY-MM-DD', required: false, rule: 'mặc định hôm nay − 6 ngày' }, { name: 'to', type: 'YYYY-MM-DD', required: false, rule: 'mặc định hôm nay' }],
    status: 200, response: '{ from, to, days: [{ date, orders, revenue }], totalOrders, totalRevenue, topProducts: [{ code, name, quantity, revenue }] }',
    errors: [{ status: 400, message: 'Khoảng ngày không hợp lệ', when: 'from > to hoặc sai định dạng' }, { status: 400, message: 'Khoảng ngày tối đa 92 ngày', when: 'quá 92 ngày' }],
  },
  /* --- R41 */
  { id: 'admin-reviews.list', module: 'reviews', method: 'GET', path: '/admin/reviews', auth: 'ADMIN', requirements: ['R41'], summary: 'Mọi đánh giá mới nhất trước', paged: true, query: paged, status: 200, response: 'phân trang { id, rating, comment, isHidden, createdAt, user: { fullName, email }, product: { code, name } }[]' },
  {
    id: 'admin-reviews.visibility', module: 'reviews', method: 'PATCH', path: '/admin/reviews/:id', auth: 'ADMIN', requirements: ['R41'], summary: 'Ẩn / hiện',
    body: [{ name: 'isHidden', type: 'boolean' }], status: 200, response: '{ id, isHidden }', errors: [notFound('Đánh giá không tồn tại')],
  },
];

/* ================================================================== GIAO DIỆN */
export const extCommonTestids: I['ui']['testids'] = [
  { id: 'header-search-suggestion', element: 'Mỗi gợi ý dưới ô tìm', note: 'data-code; bấm → /products/:code' },
  { id: 'header-notifications', element: 'Chuông thông báo (link /notifications)', note: 'chỉ CUSTOMER' },
  { id: 'header-notification-count', element: 'Số thông báo chưa đọc', note: 'ẩn khi 0' },
  { id: 'footer-shop-name', element: 'Tên cửa hàng ở footer (GET /settings)' },
  { id: 'footer-hotline', element: 'Hotline ở footer' },
  { id: 'footer-link', element: 'Link trang nội dung đã xuất bản (GET /pages)' },
  { id: 'newsletter-email', element: 'Ô email nhận tin (footer)' },
  { id: 'newsletter-submit', element: 'Nút "Đăng ký" nhận tin' },
];

const adminList = (prefix: string, extra: Array<{ id: string; element: string; note?: string }>) => [{ id: `${prefix}-row`, element: 'Dòng', note: 'data-id' }, ...extra];

export const extPages: I['pages'] = [
  {
    route: '/forgot-password', name: 'Quên mật khẩu', auth: 'guest', group: 'auth', requirements: ['R21'], layout: 'auth',
    description: 'Card giữa màn hình: ô email + nút gửi; gửi xong thay form bằng thông báo', apis: ['auth.forgot-password'],
    testids: [{ id: 'forgot-email', element: 'Email' }, { id: 'forgot-submit', element: 'Nút "Gửi hướng dẫn"' }, { id: 'forgot-success', element: 'Thông báo đã gửi' }],
    messages: [{ text: 'Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu', when: 'sau khi gửi (forgot-success)' }],
  },
  {
    route: '/reset-password', name: 'Đặt lại mật khẩu', auth: 'guest', group: 'auth', requirements: ['R21'], layout: 'auth',
    description: 'Đọc ?token=; form mật khẩu mới + nhập lại', apis: ['auth.reset-password'],
    testids: [{ id: 'reset-password', element: 'Mật khẩu mới' }, { id: 'reset-confirm', element: 'Nhập lại' }, { id: 'reset-submit', element: 'Nút "Đặt lại mật khẩu"' }, { id: 'reset-error', element: 'Lỗi chung (message server)' }],
    messages: [
      { text: 'Đặt lại mật khẩu thành công', when: 'thành công (toast-success), về /login' },
      { text: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn', when: 'mã sai (reset-error)' },
    ],
  },
  {
    route: '/pages/:slug', name: 'Trang nội dung', auth: 'public', group: 'content', requirements: ['R29'], layout: 'shop',
    description: 'Tiêu đề + nội dung giữ xuống dòng (white-space: pre-line), tối đa 720px', apis: ['pages.detail'],
    testids: [{ id: 'cms-title', element: 'Tiêu đề' }, { id: 'cms-content', element: 'Nội dung' }],
    messages: [{ text: 'Trang không tồn tại', when: '404 (not-found)' }],
  },
  {
    route: '/contact', name: 'Liên hệ', auth: 'public', group: 'content', requirements: ['R30'], layout: 'shop',
    description: 'Form liên hệ + thông tin cửa hàng từ GET /settings', apis: ['contact.create', 'settings.public'],
    testids: [
      { id: 'contact-name', element: 'Họ tên' }, { id: 'contact-email', element: 'Email' }, { id: 'contact-phone', element: 'Số điện thoại' },
      { id: 'contact-message', element: 'Nội dung' }, { id: 'contact-submit', element: 'Nút "Gửi"' }, { id: 'contact-message-error', element: 'Lỗi nội dung' },
    ],
    messages: [{ text: 'Đã gửi liên hệ, chúng tôi sẽ phản hồi sớm', when: 'thành công (toast-success), xóa form' }, { text: 'Nội dung từ 10 đến 1000 ký tự', when: 'validate' }],
  },
  {
    route: '/notifications', name: 'Thông báo', auth: 'CUSTOMER', group: 'account', requirements: ['R32'], layout: 'shop',
    description: 'Danh sách thông báo (chưa đọc in đậm)', apis: ['notifications.list', 'notifications.read', 'notifications.read-all'],
    testids: [{ id: 'notification-item', element: 'Mỗi thông báo', note: 'data-id; bấm → đọc + mở /orders/:orderId' }, { id: 'notification-read-all', element: 'Nút "Đánh dấu tất cả đã đọc"' }],
    messages: [{ text: 'Chưa có thông báo', when: 'rỗng (empty-state)' }],
  },
  {
    route: '/orders/:id/invoice', name: 'Hóa đơn', auth: 'CUSTOMER', group: 'orders', requirements: ['R34'], layout: 'none',
    description: 'Trang in A4: cửa hàng, mã đơn, ngày, người nhận, bảng sản phẩm, tạm tính, giảm giá, phí giao, tổng', apis: ['orders.detail', 'settings.public'],
    testids: [{ id: 'invoice-shop', element: 'Tên + hotline cửa hàng' }, { id: 'invoice-item', element: 'Dòng sản phẩm' }, { id: 'invoice-total', element: 'Tổng tiền' }, { id: 'invoice-print', element: 'Nút "In" (ẩn khi in)' }],
    messages: [{ text: 'Đơn hàng không tồn tại', when: 'không có (not-found)' }],
  },
  {
    route: '/admin/emails', name: 'Hộp thư hệ thống', auth: 'ADMIN', group: 'admin', requirements: ['R22'], layout: 'admin',
    description: 'Bảng email + Modal nội dung', apis: ['admin-emails.list'],
    testids: adminList('admin-email', [{ id: 'admin-email-filter-to', element: 'Ô lọc người nhận (Enter)' }, { id: 'admin-email-detail', element: 'Modal nội dung email' }]),
    messages: [{ text: 'Chưa có email nào', when: 'rỗng (empty-state)' }],
  },
  {
    route: '/admin/banners', name: 'Quản lý banner', auth: 'ADMIN', group: 'admin', requirements: ['R23'], layout: 'admin',
    description: 'Bảng banner + form Modal', apis: ['admin-banners.list', 'admin-banners.create', 'admin-banners.update', 'admin-banners.delete'],
    testids: adminList('admin-banner', [
      { id: 'admin-banner-new', element: 'Nút "Thêm banner"' }, { id: 'admin-banner-edit', element: 'Nút sửa (trong dòng)' }, { id: 'admin-banner-delete', element: 'Nút xóa (qua confirm-dialog)' },
      { id: 'bf-title', element: 'Form: tiêu đề' }, { id: 'bf-image', element: 'Form: URL ảnh' }, { id: 'bf-link', element: 'Form: link' }, { id: 'bf-order', element: 'Form: thứ tự' }, { id: 'bf-active', element: 'Form: bật (checkbox)' }, { id: 'bf-submit', element: 'Form: nút lưu' },
    ]),
    messages: [{ text: 'Đã lưu banner', when: 'lưu thành công' }, { text: 'Đã xóa banner', when: 'xóa thành công' }],
  },
  {
    route: '/admin/pages', name: 'Quản lý trang nội dung', auth: 'ADMIN', group: 'admin', requirements: ['R29'], layout: 'admin',
    description: 'Bảng trang + form Modal (textarea nội dung)', apis: ['admin-pages.list', 'admin-pages.create', 'admin-pages.update', 'admin-pages.delete'],
    testids: adminList('admin-page', [
      { id: 'admin-page-new', element: 'Nút "Thêm trang"' }, { id: 'admin-page-edit', element: 'Nút sửa' }, { id: 'admin-page-delete', element: 'Nút xóa (qua confirm-dialog)' },
      { id: 'pgf-slug', element: 'Form: slug (khóa khi sửa)' }, { id: 'pgf-title', element: 'Form: tiêu đề' }, { id: 'pgf-content', element: 'Form: nội dung' }, { id: 'pgf-published', element: 'Form: xuất bản' }, { id: 'pgf-submit', element: 'Form: lưu' },
    ]),
    messages: [{ text: 'Đã lưu trang', when: 'lưu thành công' }],
  },
  {
    route: '/admin/contacts', name: 'Liên hệ', auth: 'STAFF', group: 'admin', requirements: ['R30'], layout: 'admin',
    description: 'Bảng liên hệ, lọc trạng thái', apis: ['admin-contacts.list', 'admin-contacts.status'],
    testids: adminList('admin-contact', [{ id: 'admin-contact-status', element: 'Nhãn trạng thái (trong dòng)' }, { id: 'admin-contact-done', element: 'Nút "Đã xử lý" (dòng NEW)' }]),
    messages: [{ text: 'Đã cập nhật liên hệ', when: 'thành công' }, { text: 'Chưa có liên hệ', when: 'rỗng (empty-state)' }],
  },
  {
    route: '/admin/newsletter', name: 'Nhận tin', auth: 'ADMIN', group: 'admin', requirements: ['R31'], layout: 'admin',
    description: 'Bảng email nhận tin', apis: ['admin-newsletter.list'], testids: adminList('admin-newsletter', []),
    messages: [{ text: 'Chưa có ai đăng ký', when: 'rỗng (empty-state)' }],
  },
  {
    route: '/admin/shipping-zones', name: 'Phí giao hàng', auth: 'ADMIN', group: 'admin', requirements: ['R33'], layout: 'admin',
    description: 'Bảng tỉnh + phí, form Modal', apis: ['shipping.zones', 'admin-shipping.create', 'admin-shipping.update', 'admin-shipping.delete'],
    testids: adminList('admin-zone', [
      { id: 'admin-zone-new', element: 'Nút "Thêm tỉnh/thành"' }, { id: 'admin-zone-edit', element: 'Nút sửa' }, { id: 'admin-zone-delete', element: 'Nút xóa' },
      { id: 'zf-province', element: 'Form: tỉnh/thành' }, { id: 'zf-fee', element: 'Form: phí' }, { id: 'zf-submit', element: 'Form: lưu' },
    ]),
    messages: [{ text: 'Đã lưu phí giao hàng', when: 'lưu thành công' }],
  },
  {
    route: '/admin/returns', name: 'Đổi trả', auth: 'STAFF', group: 'admin', requirements: ['R35'], layout: 'admin',
    description: 'Bảng yêu cầu, lọc trạng thái; Chấp nhận / Từ chối mở Modal ghi chú', apis: ['admin-returns.list', 'admin-returns.process'],
    testids: adminList('admin-return', [
      { id: 'admin-return-status', element: 'Nhãn trạng thái' }, { id: 'admin-return-approve', element: 'Nút "Chấp nhận" (dòng PENDING)' }, { id: 'admin-return-reject', element: 'Nút "Từ chối"' },
      { id: 'admin-return-note', element: 'Modal: ghi chú' }, { id: 'admin-return-confirm', element: 'Modal: nút xác nhận' },
    ]),
    messages: [{ text: 'Đã xử lý yêu cầu đổi trả', when: 'thành công' }, { text: 'Chưa có yêu cầu đổi trả', when: 'rỗng (empty-state)' }],
  },
  {
    route: '/admin/audit-logs', name: 'Nhật ký quản trị', auth: 'ADMIN', group: 'admin', requirements: ['R37'], layout: 'admin',
    description: 'Bảng thời gian, người làm, action, entityId; ô lọc action', apis: ['admin-audit.list'],
    testids: [{ id: 'audit-row', element: 'Dòng nhật ký' }, { id: 'audit-filter-action', element: 'Ô lọc action (Enter)' }],
    messages: [{ text: 'Chưa có nhật ký', when: 'rỗng (empty-state)' }],
  },
  {
    route: '/admin/settings', name: 'Cài đặt', auth: 'ADMIN', group: 'admin', requirements: ['R39'], layout: 'admin',
    description: 'Form 6 trường', apis: ['admin-settings.get', 'admin-settings.update'],
    testids: [
      { id: 'set-shop-name', element: 'Tên cửa hàng' }, { id: 'set-hotline', element: 'Hotline' }, { id: 'set-email', element: 'Email' }, { id: 'set-address', element: 'Địa chỉ' },
      { id: 'set-low-stock', element: 'Ngưỡng sắp hết hàng' }, { id: 'set-free-shipping', element: 'Ngưỡng miễn phí giao' }, { id: 'set-submit', element: 'Nút lưu' }, { id: 'set-hotline-error', element: 'Lỗi hotline' },
    ],
    messages: [{ text: 'Đã lưu cài đặt', when: 'thành công' }, { text: 'Số điện thoại không hợp lệ', when: 'validate' }],
  },
  {
    route: '/admin/reports', name: 'Báo cáo doanh thu', auth: 'ADMIN', group: 'admin', requirements: ['R40'], layout: 'admin',
    description: 'Bộ chọn ngày + biểu đồ cột theo ngày + thẻ tổng + bảng top sản phẩm', apis: ['admin-reports.revenue'],
    testids: [
      { id: 'report-from', element: 'Từ ngày (input date)' }, { id: 'report-to', element: 'Đến ngày' }, { id: 'report-apply', element: 'Nút "Xem"' },
      { id: 'report-total-revenue', element: 'Tổng doanh thu' }, { id: 'report-total-orders', element: 'Tổng đơn' }, { id: 'report-day-bar', element: 'Cột mỗi ngày (tooltip ngày + doanh thu)' }, { id: 'report-top-product', element: 'Dòng top sản phẩm' },
    ],
    messages: [{ text: 'Khoảng ngày không hợp lệ', when: 'from > to (toast-error)' }],
  },
  {
    route: '/admin/reviews', name: 'Đánh giá', auth: 'ADMIN', group: 'admin', requirements: ['R41'], layout: 'admin',
    description: 'Bảng đánh giá', apis: ['admin-reviews.list', 'admin-reviews.visibility'],
    testids: adminList('admin-review', [{ id: 'admin-review-status', element: 'Nhãn "Hiển thị" / "Đã ẩn"' }, { id: 'admin-review-toggle', element: 'Nút "Ẩn" / "Hiện"' }]),
    messages: [{ text: 'Đã cập nhật đánh giá', when: 'thành công' }],
  },
];

/** Bổ sung vào các trang có sẵn (route → testid/api/messages thêm). */
export const extPagePatches: Record<string, { requirements?: string[]; apis?: string[]; testids?: I['ui']['testids']; messages?: Array<{ text: string; when: string }>; behaviors?: string[] }> = {
  '/': {
    requirements: ['R23', 'R24', 'R26', 'R28'],
    apis: ['banners.list', 'products.featured'],
    testids: [
      { id: 'home-banner', element: 'Mỗi banner (carousel)' },
      { id: 'featured-product', element: 'Thẻ sản phẩm nổi bật', note: 'data-code' },
      { id: 'recently-viewed', element: 'Khu "Đã xem gần đây"', note: 'ẩn khi rỗng' },
      { id: 'recently-viewed-item', element: 'Thẻ sản phẩm đã xem', note: 'data-code' },
      { id: 'filter-min-price', element: 'Ô giá từ' },
      { id: 'filter-max-price', element: 'Ô giá đến' },
      { id: 'filter-apply', element: 'Nút "Lọc"' },
    ],
    messages: [{ text: 'Khoảng giá không hợp lệ', when: 'min > max (toast-error)' }],
    behaviors: ['Banner, Nổi bật, Đã xem gần đây chỉ hiện ở trang 1 khi không có bộ lọc'],
  },
  '/products/:code': {
    requirements: ['R25', 'R28'],
    apis: ['products.related'],
    testids: [{ id: 'related-product', element: 'Thẻ sản phẩm liên quan', note: 'data-code' }],
    behaviors: ['Tải thành công → lưu mã vào localStorage "recentlyViewed" (tối đa 8)'],
  },
  '/checkout': {
    requirements: ['R33'],
    apis: ['shipping.zones', 'settings.public'],
    testids: [
      { id: 'checkout-delivery-pickup', element: 'Radio "Nhận tại cửa hàng"', note: 'mặc định' },
      { id: 'checkout-delivery-ship', element: 'Radio "Giao tận nơi"' },
      { id: 'checkout-province', element: 'Select tỉnh/thành (value = tên tỉnh)', note: 'chỉ hiện khi giao tận nơi' },
      { id: 'checkout-shipping-fee', element: 'Phí giao', note: '"0 ₫" khi nhận tại cửa hàng hoặc đạt ngưỡng miễn phí' },
    ],
  },
  '/orders/:id': {
    requirements: ['R34', 'R35'],
    apis: ['returns.create'],
    testids: [
      { id: 'order-invoice', element: 'Nút "Hóa đơn" → /orders/:id/invoice' },
      { id: 'order-return', element: 'Nút "Yêu cầu đổi trả"', note: 'chỉ khi DELIVERED ≤ 7 ngày và chưa có yêu cầu' },
      { id: 'return-reason', element: 'Modal: lý do' },
      { id: 'return-submit', element: 'Modal: nút gửi' },
      { id: 'order-return-status', element: 'Nhãn trạng thái đổi trả', note: 'khi có returnRequest' },
    ],
    messages: [{ text: 'Đã gửi yêu cầu đổi trả', when: 'thành công (toast-success)' }],
  },
  '/admin/products': {
    requirements: ['R24', 'R36'],
    apis: ['admin-inventory.adjust', 'admin-inventory.logs'],
    testids: [
      { id: 'pf-featured', element: 'Form: nổi bật (checkbox)' },
      { id: 'admin-product-stock', element: 'Nút "Tồn kho" (trong dòng) → Modal' },
      { id: 'sf-change', element: 'Modal tồn kho: số lượng (+/−)' },
      { id: 'sf-reason', element: 'Modal tồn kho: lý do' },
      { id: 'sf-submit', element: 'Modal tồn kho: lưu' },
      { id: 'stock-log-row', element: 'Modal tồn kho: dòng lịch sử' },
    ],
    messages: [{ text: 'Đã cập nhật tồn kho', when: 'thành công' }],
  },
  '/admin/users': {
    requirements: ['R38'],
    apis: ['admin-users.create'],
    testids: [
      { id: 'admin-user-new-staff', element: 'Nút "Thêm nhân viên" → Modal' },
      { id: 'uf-name', element: 'Form: họ tên' }, { id: 'uf-email', element: 'Form: email' }, { id: 'uf-password', element: 'Form: mật khẩu' }, { id: 'uf-submit', element: 'Form: lưu' },
    ],
    messages: [{ text: 'Đã tạo tài khoản nhân viên', when: 'thành công' }],
  },
};

/* ================================================================== TEST */
const reset = (token: string) => rq('none', 'POST', '/auth/reset-password', { token, newPassword: 'Moi@12345', confirmPassword: 'Moi@12345' });
const getResetToken = (): Step[] => [
  rq('new', 'GET', '/auth/me', undefined, { status: 200 }),
  rq('none', 'POST', '/auth/forgot-password', { email: '{{new.email}}' }, { status: 200, equals: { message: 'Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu' } }),
  rq('admin', 'GET', '/admin/emails?to={{new.email}}&type=RESET_PASSWORD', undefined, { status: 200, equals: { 'meta.total': 1 }, truthy: ['data.0.actionToken'] }, { resetToken: 'data.0.actionToken' }),
];

export const extTests: Plan['tests'] = [
  /* ---------------- R21 */
  {
    id: 'AT-R21-01', scope: 'R21', level: 'api', polarity: 'happy', title: 'Quên mật khẩu → đặt lại → đăng nhập mật khẩu mới',
    when: 'Khách mới yêu cầu đặt lại, dùng mã trong hộp thư', then: '204; đăng nhập mật khẩu mới 200; dùng lại mã 400',
    steps: [
      ...getResetToken(),
      { ...reset('{{resetToken}}'), expect: { status: 204 } } as Step,
      rq('none', 'POST', '/auth/login', { email: '{{new.email}}', password: 'Moi@12345' }, { status: 200 }),
      { ...reset('{{resetToken}}'), expect: { status: 400, message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn' } } as Step,
    ],
  },
  {
    id: 'AT-R21-02', scope: 'R21', level: 'api', polarity: 'negative', title: 'Email không tồn tại vẫn cùng thông báo, không gửi email',
    when: 'POST forgot với email lạ', then: '200 cùng thông báo; hộp thư không có email',
    steps: [
      rq('none', 'POST', '/auth/forgot-password', { email: 'khongco@test.com' }, { status: 200, equals: { message: 'Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu' } }),
      rq('admin', 'GET', '/admin/emails?to=khongco@test.com', undefined, { status: 200, equals: { 'meta.total': 0 } }),
    ],
  },
  {
    id: 'AT-R21-03', scope: 'R21', level: 'api', polarity: 'negative', title: 'Mã sai / mật khẩu yếu',
    when: 'reset với mã "sai"; mật khẩu "abc"', then: '400 thông báo mã; 400 errors.newPassword',
    steps: [
      { ...reset('sai'), expect: { status: 400, message: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn' } } as Step,
      rq('none', 'POST', '/auth/reset-password', { token: 'sai', newPassword: 'abc', confirmPassword: 'abc' }, { status: 400, fieldError: { field: 'newPassword', message: 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số' } }),
    ],
  },
  {
    id: 'AT-R21-04', scope: 'R21', level: 'e2e', polarity: 'happy', title: 'Form quên mật khẩu',
    when: 'Từ /login bấm "Quên mật khẩu?", gửi email', then: 'forgot-success đúng thông báo',
    steps: [
      { do: 'goto', path: '/login' },
      { do: 'click', testid: 'login-forgot-link' },
      { do: 'expectUrl', path: '/forgot-password' },
      { do: 'fill', testid: 'forgot-email', value: 'user@demo.com' },
      { do: 'click', testid: 'forgot-submit' },
      { do: 'expectText', testid: 'forgot-success', text: 'Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu' },
    ],
  },
  {
    id: 'AT-R21-05', scope: 'R21', level: 'e2e', polarity: 'happy', title: 'Đặt lại mật khẩu trên giao diện',
    when: 'Mở /reset-password?token=<mã>, nhập mật khẩu mới', then: 'Toast "Đặt lại mật khẩu thành công", về /login',
    steps: [
      ...getResetToken(),
      { do: 'goto', path: '/reset-password?token={{resetToken}}' },
      { do: 'fill', testid: 'reset-password', value: 'Moi@12345' },
      { do: 'fill', testid: 'reset-confirm', value: 'Moi@12345' },
      { do: 'click', testid: 'reset-submit' },
      { do: 'expectText', testid: 'toast-success', text: 'Đặt lại mật khẩu thành công' },
      { do: 'expectUrl', path: '/login' },
    ],
  },
  {
    id: 'AT-R21-06', scope: 'R21', level: 'e2e', polarity: 'negative', title: 'Liên kết đặt lại sai',
    when: 'Mở /reset-password?token=sai và gửi', then: 'reset-error đúng thông báo',
    steps: [
      { do: 'goto', path: '/reset-password?token=sai' },
      { do: 'fill', testid: 'reset-password', value: 'Moi@12345' },
      { do: 'fill', testid: 'reset-confirm', value: 'Moi@12345' },
      { do: 'click', testid: 'reset-submit' },
      { do: 'expectText', testid: 'reset-error', text: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn' },
    ],
  },
  /* ---------------- R22 */
  {
    id: 'AT-R22-01', scope: 'R22', level: 'api', polarity: 'happy', title: 'Email chào mừng khi đăng ký',
    when: 'Khách mới đăng ký', then: '1 email WELCOME tiêu đề "Chào mừng bạn đến với ShopVN"',
    steps: [
      rq('new', 'GET', '/auth/me', undefined, { status: 200 }),
      rq('admin', 'GET', '/admin/emails?to={{new.email}}', undefined, { status: 200, equals: { 'meta.total': 1, 'data.0.type': 'WELCOME', 'data.0.subject': 'Chào mừng bạn đến với ShopVN' } }),
    ],
  },
  {
    id: 'AT-R22-02', scope: 'R22', level: 'api', polarity: 'happy', title: 'Email đặt hàng và đổi trạng thái',
    when: 'Khách mới đặt hàng, admin xác nhận', then: 'Sau đặt: 2 email, mới nhất ORDER_PLACED; sau xác nhận: 3, mới nhất ORDER_STATUS',
    steps: [
      addCart('SP001', 1),
      placeOrder(),
      rq('admin', 'GET', '/admin/emails?to={{new.email}}', undefined, { status: 200, equals: { 'meta.total': 2, 'data.0.type': 'ORDER_PLACED' } }),
      setStatus('CONFIRMED'),
      rq('admin', 'GET', '/admin/emails?to={{new.email}}', undefined, { status: 200, equals: { 'meta.total': 3, 'data.0.type': 'ORDER_STATUS' } }),
    ],
  },
  {
    id: 'AT-R22-03', scope: 'R22', level: 'api', polarity: 'negative', title: 'Chỉ ADMIN xem hộp thư',
    when: 'CUSTOMER và STAFF gọi /admin/emails', then: '403 cả hai',
    steps: [rq('customer', 'GET', '/admin/emails', undefined, { status: 403 }), rq('staff', 'GET', '/admin/emails', undefined, { status: 403 })],
  },
  {
    id: 'AT-R22-04', scope: 'R22', level: 'e2e', polarity: 'happy', title: 'Xem email trên giao diện',
    when: 'Admin lọc theo email khách mới, mở email', then: '1 dòng; nội dung chứa "Chào mừng"',
    steps: [
      rq('new', 'GET', '/auth/me', undefined, { status: 200 }),
      { do: 'login', as: 'admin' },
      { do: 'goto', path: '/admin/emails' },
      { do: 'fill', testid: 'admin-email-filter-to', value: '{{new.email}}' },
      { do: 'press', testid: 'admin-email-filter-to', key: 'Enter' },
      { do: 'expectCount', testid: 'admin-email-row', count: 1 },
      { do: 'click', testid: 'admin-email-row' },
      { do: 'expectContains', testid: 'admin-email-detail', text: 'Chào mừng' },
    ],
  },
  /* ---------------- R23 */
  {
    id: 'AT-R23-01', scope: 'R23', level: 'api', polarity: 'happy', title: 'Banner công khai theo thứ tự, không có banner tắt',
    when: 'GET /banners', then: '2 banner: id 2 rồi id 1',
    steps: [rq('none', 'GET', '/banners', undefined, { status: 200, length: { '': 2 }, equals: { '0.id': 2, '1.id': 1 } })],
  },
  {
    id: 'AT-R23-02', scope: 'R23', level: 'api', polarity: 'happy', title: 'Thêm, tắt, xóa banner',
    when: 'Tạo banner sortOrder 0, tắt, xóa', then: 'Tạo xong đứng đầu; tắt/xóa thì còn 2',
    steps: [
      rq('admin', 'POST', '/admin/banners', { title: 'Sale 11.11', imageUrl: img('Sale'), sortOrder: 0 }, { status: 201, equals: { id: 4, isActive: true } }, { bid: 'id' }),
      rq('none', 'GET', '/banners', undefined, { status: 200, length: { '': 3 }, equals: { '0.title': 'Sale 11.11' } }),
      rq('admin', 'PUT', '/admin/banners/{{bid}}', { title: 'Sale 11.11', imageUrl: img('Sale'), sortOrder: 0, isActive: false }, { status: 200, equals: { isActive: false } }),
      rq('none', 'GET', '/banners', undefined, { status: 200, length: { '': 2 } }),
      rq('admin', 'DELETE', '/admin/banners/{{bid}}', undefined, { status: 204 }),
      rq('admin', 'GET', '/admin/banners', undefined, { status: 200, length: { '': 3 } }),
    ],
  },
  {
    id: 'AT-R23-03', scope: 'R23', level: 'api', polarity: 'negative', title: 'Banner sai dữ liệu / không quyền',
    when: 'Tiêu đề rỗng; URL ảnh sai; sửa id 999; CUSTOMER tạo', then: '400; 400; 404; 403',
    steps: [
      rq('admin', 'POST', '/admin/banners', { title: '', imageUrl: img('x') }, { status: 400, fieldError: { field: 'title', message: 'Vui lòng nhập tiêu đề' } }),
      rq('admin', 'POST', '/admin/banners', { title: 'X', imageUrl: 'abc' }, { status: 400, fieldError: { field: 'imageUrl', message: 'URL ảnh không hợp lệ' } }),
      rq('admin', 'PUT', '/admin/banners/999', { title: 'X', imageUrl: img('x') }, { status: 404, message: 'Banner không tồn tại' }),
      rq('customer', 'POST', '/admin/banners', { title: 'X', imageUrl: img('x') }, { status: 403 }),
    ],
  },
  {
    id: 'AT-R23-04', scope: 'R23', level: 'e2e', polarity: 'happy', title: 'Banner ở trang chủ',
    when: 'Mở /', then: '2 home-banner',
    steps: [{ do: 'goto', path: '/' }, { do: 'expectCount', testid: 'home-banner', count: 2 }],
  },
  {
    id: 'AT-R23-05', scope: 'R23', level: 'e2e', polarity: 'happy', title: 'Thêm banner trên giao diện',
    when: 'Admin thêm banner', then: 'Toast "Đã lưu banner", 4 dòng',
    steps: [
      { do: 'login', as: 'admin' },
      { do: 'goto', path: '/admin/banners' },
      { do: 'expectCount', testid: 'admin-banner-row', count: 3 },
      { do: 'click', testid: 'admin-banner-new' },
      { do: 'fill', testid: 'bf-title', value: 'Banner mới' },
      { do: 'fill', testid: 'bf-image', value: img('Moi') },
      { do: 'click', testid: 'bf-submit' },
      { do: 'expectText', testid: 'toast-success', text: 'Đã lưu banner' },
      { do: 'expectCount', testid: 'admin-banner-row', count: 4 },
    ],
  },
  /* ---------------- R24 */
  {
    id: 'AT-R24-01', scope: 'R24', level: 'api', polarity: 'happy', title: 'Sản phẩm nổi bật mới nhất trước',
    when: 'GET /products/featured', then: 'SP009, SP004, SP001',
    steps: [rq('none', 'GET', '/products/featured', undefined, { status: 200, length: { '': 3 }, equals: { '0.code': 'SP009', '1.code': 'SP004', '2.code': 'SP001', '0.isFeatured': true } })],
  },
  {
    id: 'AT-R24-02', scope: 'R24', level: 'api', polarity: 'happy', title: 'Bật nổi bật cho SP002',
    when: 'PUT SP002 isFeatured=true', then: '4 sản phẩm, SP002 ở vị trí 3',
    steps: [
      rq('admin', 'PUT', '/admin/products/SP002', prod('Áo sơ mi xanh', 320000, 5, 1, { isFeatured: true }), { status: 200, equals: { isFeatured: true } }),
      rq('none', 'GET', '/products/featured', undefined, { status: 200, length: { '': 4 }, equals: { '2.code': 'SP002' } }),
    ],
  },
  {
    id: 'AT-R24-03', scope: 'R24', level: 'api', polarity: 'negative', title: 'Sản phẩm ẩn không nổi bật; sửa không gửi isFeatured thì giữ nguyên',
    when: 'Ẩn SP004 (không gửi isFeatured)', then: 'Không còn SP004; GET /admin/products SP004 vẫn isFeatured',
    steps: [
      rq('admin', 'PUT', '/admin/products/SP004', { name: 'Giày sneaker trắng', price: 890000, stock: 3, categoryId: 3, isActive: false }, { status: 200, equals: { isFeatured: true } }),
      rq('none', 'GET', '/products/featured', undefined, { status: 200, length: { '': 3 }, equals: { '0.code': 'SP009', '1.code': 'SP002' } }),
    ],
  },
  {
    id: 'AT-R24-04', scope: 'R24', level: 'e2e', polarity: 'happy', title: 'Khu nổi bật ở trang chủ',
    when: 'Mở /', then: '3 featured-product',
    steps: [{ do: 'goto', path: '/' }, { do: 'expectCount', testid: 'featured-product', count: 3 }],
  },
  /* ---------------- R25 */
  {
    id: 'AT-R25-01', scope: 'R25', level: 'api', polarity: 'happy', title: 'Liên quan cùng danh mục',
    when: 'GET /products/SP010/related', then: 'SP004, SP008, SP009',
    steps: [rq('none', 'GET', '/products/SP010/related', undefined, { status: 200, length: { '': 3 }, equals: { '0.code': 'SP004', '1.code': 'SP008', '2.code': 'SP009' } })],
  },
  {
    id: 'AT-R25-02', scope: 'R25', level: 'api', polarity: 'negative', title: 'Không gợi ý sản phẩm ẩn; mã lạ 404',
    when: 'GET /products/SP001/related; /products/SP999/related', then: 'Chỉ SP002 (SP005 ẩn); 404',
    steps: [
      rq('none', 'GET', '/products/SP001/related', undefined, { status: 200, length: { '': 1 }, equals: { '0.code': 'SP002' } }),
      rq('none', 'GET', '/products/SP999/related', undefined, { status: 404, message: 'Sản phẩm không tồn tại' }),
    ],
  },
  {
    id: 'AT-R25-03', scope: 'R25', level: 'e2e', polarity: 'happy', title: 'Khu liên quan ở trang chi tiết',
    when: 'Mở /products/SP010', then: '3 related-product',
    steps: [{ do: 'goto', path: '/products/SP010' }, { do: 'expectCount', testid: 'related-product', count: 3 }],
  },
  /* ---------------- R26 */
  {
    id: 'AT-R26-01', scope: 'R26', level: 'api', polarity: 'happy', title: 'Lọc giá từ / đến',
    when: 'minPrice=1000000; maxPrice=150000 sắp giá tăng', then: '4 sản phẩm; 3 sản phẩm giá không giảm',
    steps: [
      rq('none', 'GET', '/products?minPrice=1000000&limit=50', undefined, { status: 200, equals: { 'meta.total': 4 } }),
      rq('none', 'GET', '/products?maxPrice=150000&sort=price_asc&limit=50', undefined, { status: 200, equals: { 'meta.total': 3, 'data.0.code': 'SP014' }, sorted: { path: 'data', field: 'price', order: 'asc' } }),
    ],
  },
  {
    id: 'AT-R26-02', scope: 'R26', level: 'api', polarity: 'negative', title: 'Khoảng giá ngược',
    when: 'minPrice=500000&maxPrice=100000', then: '400 "Khoảng giá không hợp lệ"',
    steps: [rq('none', 'GET', '/products?minPrice=500000&maxPrice=100000', undefined, { status: 400, message: 'Khoảng giá không hợp lệ' })],
  },
  {
    id: 'AT-R26-03', scope: 'R26', level: 'e2e', polarity: 'happy', title: 'Lọc giá trên giao diện',
    when: 'Nhập giá từ 1.000.000, bấm Lọc', then: '4 product-card',
    steps: [
      { do: 'goto', path: '/' },
      { do: 'fill', testid: 'filter-min-price', value: '1000000' },
      { do: 'click', testid: 'filter-apply' },
      { do: 'expectCount', testid: 'product-card', count: 4 },
    ],
  },
  {
    id: 'AT-R26-04', scope: 'R26', level: 'e2e', polarity: 'negative', title: 'Không có sản phẩm trong khoảng giá',
    when: 'Mở /?minPrice=2000000', then: 'empty-state "Không tìm thấy sản phẩm"',
    steps: [{ do: 'goto', path: '/?minPrice=2000000' }, { do: 'expectContains', testid: 'empty-state', text: 'Không tìm thấy sản phẩm' }],
  },
  /* ---------------- R27 */
  {
    id: 'AT-R27-01', scope: 'R27', level: 'api', polarity: 'happy', title: 'Gợi ý theo tên',
    when: 'GET /products/suggest?q=giày', then: '3 gợi ý đều chứa "Giày", đầu là SP009',
    steps: [rq('none', 'GET', '/products/suggest?q=giày', undefined, { status: 200, length: { '': 3 }, every: { path: '', field: 'name', contains: 'Giày' }, equals: { '0.code': 'SP009' } })],
  },
  {
    id: 'AT-R27-02', scope: 'R27', level: 'api', polarity: 'negative', title: 'Quá ngắn / không khớp',
    when: 'q=a; q=zzz', then: 'Mảng rỗng cả hai',
    steps: [
      rq('none', 'GET', '/products/suggest?q=a', undefined, { status: 200, length: { '': 0 } }),
      rq('none', 'GET', '/products/suggest?q=zzz', undefined, { status: 200, length: { '': 0 } }),
    ],
  },
  {
    id: 'AT-R27-03', scope: 'R27', level: 'e2e', polarity: 'happy', title: 'Gợi ý dưới ô tìm, bấm mở sản phẩm',
    when: 'Gõ "giày", bấm gợi ý đầu', then: '3 gợi ý; mở /products/SP009',
    steps: [
      { do: 'goto', path: '/' },
      { do: 'fill', testid: 'header-search', value: 'giày' },
      { do: 'expectCount', testid: 'header-search-suggestion', count: 3 },
      { do: 'click', testid: 'header-search-suggestion' },
      { do: 'expectUrl', path: '/products/SP009' },
    ],
  },
  /* ---------------- R28 */
  {
    id: 'AT-R28-01', scope: 'R28', level: 'e2e', polarity: 'happy', title: 'Đã xem gần đây',
    when: 'Xem SP001 rồi SP002, về trang chủ', then: '2 recently-viewed-item',
    steps: [
      { do: 'goto', path: '/products/SP001' },
      { do: 'expectText', testid: 'product-name', text: 'Áo thun basic trắng' },
      { do: 'goto', path: '/products/SP002' },
      { do: 'expectText', testid: 'product-name', text: 'Áo sơ mi xanh' },
      { do: 'goto', path: '/' },
      { do: 'expectCount', testid: 'recently-viewed-item', count: 2 },
    ],
  },
  {
    id: 'AT-R28-02', scope: 'R28', level: 'e2e', polarity: 'negative', title: 'Chưa xem hoặc chỉ xem sản phẩm ẩn',
    when: 'Mở /products/SP005 (ẩn) rồi về /', then: 'Không có khu "Đã xem gần đây"',
    steps: [
      { do: 'goto', path: '/products/SP005' },
      { do: 'expectContains', testid: 'not-found', text: 'Sản phẩm không tồn tại' },
      { do: 'goto', path: '/' },
      { do: 'expectHidden', testid: 'recently-viewed' },
    ],
  },
  /* ---------------- R29 */
  {
    id: 'AT-R29-01', scope: 'R29', level: 'api', polarity: 'happy', title: 'Xem trang đã xuất bản + danh sách footer',
    when: 'GET /pages/gioi-thieu; GET /pages', then: 'Tiêu đề đúng; 2 trang',
    steps: [
      rq('none', 'GET', '/pages/gioi-thieu', undefined, { status: 200, equals: { title: 'Giới thiệu ShopVN' } }),
      rq('none', 'GET', '/pages', undefined, { status: 200, length: { '': 2 }, equals: { '0.slug': 'gioi-thieu' } }),
    ],
  },
  {
    id: 'AT-R29-02', scope: 'R29', level: 'api', polarity: 'negative', title: 'Trang nháp / không có',
    when: 'GET /pages/ban-nhap; /pages/khong-co', then: '404 cả hai',
    steps: [
      rq('none', 'GET', '/pages/ban-nhap', undefined, { status: 404, message: 'Trang không tồn tại' }),
      rq('none', 'GET', '/pages/khong-co', undefined, { status: 404, message: 'Trang không tồn tại' }),
    ],
  },
  {
    id: 'AT-R29-03', scope: 'R29', level: 'api', polarity: 'happy', title: 'Quản lý trang',
    when: 'Tạo trang xuất bản; xuất bản bản nháp; xóa trang mới', then: 'Xem công khai được; sau xóa 404',
    steps: [
      rq('admin', 'POST', '/admin/pages', { slug: 'huong-dan-mua-hang', title: 'Hướng dẫn mua hàng', content: 'Bước 1: chọn sản phẩm. Bước 2: thanh toán.', isPublished: true }, { status: 201 }),
      rq('none', 'GET', '/pages/huong-dan-mua-hang', undefined, { status: 200, equals: { title: 'Hướng dẫn mua hàng' } }),
      rq('admin', 'PUT', '/admin/pages/ban-nhap', { title: 'Bản nháp', content: 'Nội dung đã sẵn sàng.', isPublished: true }, { status: 200, equals: { isPublished: true } }),
      rq('none', 'GET', '/pages/ban-nhap', undefined, { status: 200 }),
      rq('admin', 'DELETE', '/admin/pages/huong-dan-mua-hang', undefined, { status: 204 }),
      rq('none', 'GET', '/pages/huong-dan-mua-hang', undefined, { status: 404, message: 'Trang không tồn tại' }),
    ],
  },
  {
    id: 'AT-R29-04', scope: 'R29', level: 'api', polarity: 'negative', title: 'Trang sai dữ liệu / trùng / không quyền',
    when: 'Trùng slug; slug sai; CUSTOMER xem danh sách quản trị', then: '409; 400; 403',
    steps: [
      rq('admin', 'POST', '/admin/pages', { slug: 'gioi-thieu', title: 'Trùng', content: 'Nội dung trùng slug.' }, { status: 409, message: 'Slug đã tồn tại' }),
      rq('admin', 'POST', '/admin/pages', { slug: 'Gioi Thieu', title: 'Sai', content: 'Nội dung slug sai.' }, { status: 400, fieldError: { field: 'slug', message: 'Slug chỉ gồm chữ thường, số và dấu gạch ngang' } }),
      rq('customer', 'GET', '/admin/pages', undefined, { status: 403 }),
    ],
  },
  {
    id: 'AT-R29-05', scope: 'R29', level: 'e2e', polarity: 'happy', title: 'Trang nội dung + link footer',
    when: 'Mở /pages/gioi-thieu', then: 'cms-title đúng; footer có 2 link',
    steps: [
      { do: 'goto', path: '/pages/gioi-thieu' },
      { do: 'expectText', testid: 'cms-title', text: 'Giới thiệu ShopVN' },
      { do: 'expectCount', testid: 'footer-link', count: 2 },
    ],
  },
  {
    id: 'AT-R29-06', scope: 'R29', level: 'e2e', polarity: 'negative', title: 'Mở trang nháp',
    when: 'Mở /pages/ban-nhap', then: 'not-found "Trang không tồn tại"',
    steps: [{ do: 'goto', path: '/pages/ban-nhap' }, { do: 'expectContains', testid: 'not-found', text: 'Trang không tồn tại' }],
  },
  /* ---------------- R30 */
  {
    id: 'AT-R30-01', scope: 'R30', level: 'api', polarity: 'happy', title: 'Gửi liên hệ và xử lý',
    when: 'Khách gửi liên hệ; admin đánh dấu đã xử lý', then: '201 NEW; danh sách 2, đầu là liên hệ mới; lọc NEW còn 1',
    steps: [
      rq('none', 'POST', '/contact', { fullName: 'Khách Liên Hệ', email: 'lienhe_{{uniq}}@test.com', message: 'Tôi muốn hỏi về chính sách đổi trả.' }, { status: 201, equals: { status: 'NEW' } }, { cid: 'id' }),
      rq('admin', 'GET', '/admin/contacts', undefined, { status: 200, equals: { 'meta.total': 2, 'data.0.fullName': 'Khách Liên Hệ' } }),
      rq('admin', 'PATCH', '/admin/contacts/{{cid}}', { status: 'DONE' }, { status: 200, equals: { status: 'DONE' } }),
      rq('admin', 'GET', '/admin/contacts?status=NEW', undefined, { status: 200, equals: { 'meta.total': 1 } }),
    ],
  },
  {
    id: 'AT-R30-02', scope: 'R30', level: 'api', polarity: 'negative', title: 'Liên hệ sai dữ liệu',
    when: 'Nội dung "ngắn"; email "abc"', then: '400 errors.message; 400 errors.email',
    steps: [
      rq('none', 'POST', '/contact', { fullName: 'Khách', email: 'a@test.com', message: 'ngắn' }, { status: 400, fieldError: { field: 'message', message: 'Nội dung từ 10 đến 1000 ký tự' } }),
      rq('none', 'POST', '/contact', { fullName: 'Khách', email: 'abc', message: 'Nội dung đủ dài để gửi.' }, { status: 400, fieldError: { field: 'email', message: 'Email không hợp lệ' } }),
    ],
  },
  {
    id: 'AT-R30-03', scope: 'R30', level: 'api', polarity: 'negative', title: 'Quyền xem liên hệ',
    when: 'STAFF và CUSTOMER xem /admin/contacts', then: 'STAFF 200; CUSTOMER 403',
    steps: [rq('staff', 'GET', '/admin/contacts', undefined, { status: 200 }), rq('customer', 'GET', '/admin/contacts', undefined, { status: 403 })],
  },
  {
    id: 'AT-R30-04', scope: 'R30', level: 'e2e', polarity: 'happy', title: 'Form liên hệ',
    when: 'Điền và gửi /contact', then: 'Toast "Đã gửi liên hệ, chúng tôi sẽ phản hồi sớm"',
    steps: [
      { do: 'goto', path: '/contact' },
      { do: 'fill', testid: 'contact-name', value: 'Khách UI' },
      { do: 'fill', testid: 'contact-email', value: 'ui_{{uniq}}@test.com' },
      { do: 'fill', testid: 'contact-message', value: 'Shop có mở cửa chủ nhật không?' },
      { do: 'click', testid: 'contact-submit' },
      { do: 'expectText', testid: 'toast-success', text: 'Đã gửi liên hệ, chúng tôi sẽ phản hồi sớm' },
    ],
  },
  {
    id: 'AT-R30-05', scope: 'R30', level: 'e2e', polarity: 'happy', title: 'Nhân viên xử lý liên hệ',
    when: 'STAFF mở /admin/contacts (seed + liên hệ của test trước), bấm Đã xử lý ở dòng đầu', then: 'Toast "Đã cập nhật liên hệ", nhãn dòng đầu "Đã xử lý"',
    steps: [
      { do: 'login', as: 'staff' },
      { do: 'goto', path: '/admin/contacts' },
      { do: 'expectCount', testid: 'admin-contact-row', count: 2 },
      { do: 'click', testid: 'admin-contact-done' },
      { do: 'expectText', testid: 'toast-success', text: 'Đã cập nhật liên hệ' },
      { do: 'expectText', testid: 'admin-contact-status', text: 'Đã xử lý' },
    ],
  },
  /* ---------------- R31 */
  {
    id: 'AT-R31-01', scope: 'R31', level: 'api', polarity: 'happy', title: 'Đăng ký nhận tin',
    when: 'POST /newsletter email mới', then: '201; danh sách quản trị 2',
    steps: [
      rq('none', 'POST', '/newsletter', { email: 'TIN_{{uniq}}@Test.com' }, { status: 201 }),
      rq('admin', 'GET', '/admin/newsletter', undefined, { status: 200, equals: { 'meta.total': 2 } }),
    ],
  },
  {
    id: 'AT-R31-02', scope: 'R31', level: 'api', polarity: 'negative', title: 'Trùng / sai email',
    when: 'tin@example.com (chữ hoa); "abc"', then: '409; 400 errors.email',
    steps: [
      rq('none', 'POST', '/newsletter', { email: 'TIN@example.com' }, { status: 409, message: 'Email đã đăng ký nhận tin' }),
      rq('none', 'POST', '/newsletter', { email: 'abc' }, { status: 400, fieldError: { field: 'email', message: 'Email không hợp lệ' } }),
    ],
  },
  {
    id: 'AT-R31-03', scope: 'R31', level: 'e2e', polarity: 'happy', title: 'Ô nhận tin ở footer',
    when: 'Nhập email mới, bấm Đăng ký', then: 'Toast "Đăng ký nhận tin thành công"',
    steps: [
      { do: 'goto', path: '/' },
      { do: 'fill', testid: 'newsletter-email', value: 'footer_{{uniq}}@test.com' },
      { do: 'click', testid: 'newsletter-submit' },
      { do: 'expectText', testid: 'toast-success', text: 'Đăng ký nhận tin thành công' },
    ],
  },
  {
    id: 'AT-R31-04', scope: 'R31', level: 'e2e', polarity: 'negative', title: 'Email đã đăng ký',
    when: 'Nhập tin@example.com', then: 'toast-error "Email đã đăng ký nhận tin"',
    steps: [
      { do: 'goto', path: '/' },
      { do: 'fill', testid: 'newsletter-email', value: 'tin@example.com' },
      { do: 'click', testid: 'newsletter-submit' },
      { do: 'expectText', testid: 'toast-error', text: 'Email đã đăng ký nhận tin' },
    ],
  },
  /* ---------------- R32 */
  {
    id: 'AT-R32-01', scope: 'R32', level: 'api', polarity: 'happy', title: 'Thông báo khi đơn đổi trạng thái, đánh dấu đã đọc',
    when: 'Đặt đơn (chưa có thông báo), admin xác nhận, khách đọc', then: '0 → 1 chưa đọc đúng nội dung → 0',
    steps: [
      addCart('SP001', 1),
      placeOrder(),
      rq('new', 'GET', '/notifications', undefined, { status: 200, equals: { unreadCount: 0 }, length: { data: 0 } }),
      setStatus('CONFIRMED'),
      rq('new', 'GET', '/notifications', undefined, {
        status: 200, equals: { unreadCount: 1, 'data.0.title': 'Đơn hàng #{{orderId}}', 'data.0.message': 'Đơn hàng của bạn đã chuyển sang: Đã xác nhận', 'data.0.isRead': false },
      }, { nid: 'data.0.id' }),
      rq('new', 'POST', '/notifications/{{nid}}/read', undefined, { status: 200, equals: { isRead: true } }),
      rq('new', 'GET', '/notifications', undefined, { status: 200, equals: { unreadCount: 0 } }),
    ],
  },
  {
    id: 'AT-R32-02', scope: 'R32', level: 'api', polarity: 'happy', title: 'Đánh dấu tất cả đã đọc',
    when: '2 lần đổi trạng thái rồi read-all', then: '2 chưa đọc → 0',
    steps: [
      addCart('SP001', 1),
      placeOrder(),
      setStatus('CONFIRMED'),
      setStatus('SHIPPING'),
      rq('new', 'GET', '/notifications', undefined, { status: 200, equals: { unreadCount: 2 } }),
      rq('new', 'POST', '/notifications/read-all', undefined, { status: 200, equals: { unreadCount: 0 } }),
    ],
  },
  {
    id: 'AT-R32-03', scope: 'R32', level: 'api', polarity: 'negative', title: 'Không đọc thông báo của người khác; chưa đăng nhập',
    when: 'user@demo.com đọc thông báo của khách mới; GET không token', then: '404; 401',
    steps: [
      addCart('SP001', 1),
      placeOrder(),
      setStatus('CONFIRMED'),
      rq('new', 'GET', '/notifications', undefined, { status: 200 }, { nid: 'data.0.id' }),
      rq('customer', 'POST', '/notifications/{{nid}}/read', undefined, { status: 404, message: 'Thông báo không tồn tại' }),
      rq('none', 'GET', '/notifications', undefined, { status: 401 }),
    ],
  },
  {
    id: 'AT-R32-04', scope: 'R32', level: 'e2e', polarity: 'happy', title: 'Chuông thông báo',
    when: 'Có 1 thông báo chưa đọc; mở /notifications, đánh dấu tất cả', then: 'Số 1; 1 notification-item; số biến mất',
    steps: [
      addCart('SP001', 1),
      placeOrder(),
      setStatus('CONFIRMED'),
      { do: 'login', as: 'new' },
      { do: 'expectText', testid: 'header-notification-count', text: '1' },
      { do: 'click', testid: 'header-notifications' },
      { do: 'expectUrl', path: '/notifications' },
      { do: 'expectCount', testid: 'notification-item', count: 1 },
      { do: 'click', testid: 'notification-read-all' },
      { do: 'expectHidden', testid: 'header-notification-count' },
    ],
  },
  /* ---------------- R33 */
  {
    id: 'AT-R33-01', scope: 'R33', level: 'api', polarity: 'happy', title: 'Bảng phí + đơn giao tận nơi',
    when: 'GET /shipping-zones; đặt SP002 giao Hà Nội', then: '3 tỉnh; phí 30000, tổng 350000',
    steps: [
      rq('none', 'GET', '/shipping-zones', undefined, { status: 200, length: { '': 3 } }),
      addCart('SP002', 1),
      rq('new', 'POST', '/orders', { ...ship, paymentMethod: 'COD', deliveryMethod: 'DELIVERY', province: 'Hà Nội' }, { status: 201, equals: { deliveryMethod: 'DELIVERY', province: 'Hà Nội', shippingFee: 30000, totalAmount: 350000 } }),
    ],
  },
  {
    id: 'AT-R33-02', scope: 'R33', level: 'api', polarity: 'happy', title: 'Miễn phí giao khi đạt ngưỡng; nhận tại cửa hàng phí 0',
    when: 'SP008 (1.250.000) giao TP.HCM; SP001 không gửi deliveryMethod', then: 'Phí 0 cả hai, PICKUP mặc định',
    steps: [
      addCart('SP008', 1),
      rq('new', 'POST', '/orders', { ...ship, paymentMethod: 'COD', deliveryMethod: 'DELIVERY', province: 'TP.HCM' }, { status: 201, equals: { shippingFee: 0, totalAmount: 1250000 } }),
      addCart('SP001', 1),
      rq('new', 'POST', '/orders', { ...ship, paymentMethod: 'COD' }, { status: 201, equals: { deliveryMethod: 'PICKUP', shippingFee: 0, totalAmount: 150000 } }),
    ],
  },
  {
    id: 'AT-R33-03', scope: 'R33', level: 'api', polarity: 'negative', title: 'Tỉnh không có trong bảng',
    when: 'Giao tới "Cà Mau"; giao mà không có tỉnh', then: '400 "Không giao hàng tới tỉnh/thành này" cả hai',
    steps: [
      addCart('SP002', 1),
      rq('new', 'POST', '/orders', { ...ship, paymentMethod: 'COD', deliveryMethod: 'DELIVERY', province: 'Cà Mau' }, { status: 400, message: 'Không giao hàng tới tỉnh/thành này' }),
      rq('new', 'POST', '/orders', { ...ship, paymentMethod: 'COD', deliveryMethod: 'DELIVERY' }, { status: 400, message: 'Không giao hàng tới tỉnh/thành này' }),
    ],
  },
  {
    id: 'AT-R33-04', scope: 'R33', level: 'api', polarity: 'negative', title: 'Quản lý phí giao',
    when: 'Thêm Cần Thơ, sửa, xóa; trùng Hà Nội; phí âm; CUSTOMER thêm', then: '201/200/204; 409; 400; 403',
    steps: [
      rq('admin', 'POST', '/admin/shipping-zones', { province: 'Cần Thơ', fee: 35000 }, { status: 201 }, { zid: 'id' }),
      rq('admin', 'PUT', '/admin/shipping-zones/{{zid}}', { province: 'Cần Thơ', fee: 40000 }, { status: 200, equals: { fee: 40000 } }),
      rq('admin', 'DELETE', '/admin/shipping-zones/{{zid}}', undefined, { status: 204 }),
      rq('admin', 'POST', '/admin/shipping-zones', { province: 'Hà Nội', fee: 1000 }, { status: 409, message: 'Tỉnh/thành đã có phí giao hàng' }),
      rq('admin', 'POST', '/admin/shipping-zones', { province: 'Huế', fee: -1 }, { status: 400, fieldError: { field: 'fee', message: 'Phí giao hàng không được âm' } }),
      rq('customer', 'POST', '/admin/shipping-zones', { province: 'Huế', fee: 1000 }, { status: 403 }),
    ],
  },
  {
    id: 'AT-R33-05', scope: 'R33', level: 'e2e', polarity: 'happy', title: 'Chọn giao tận nơi ở checkout',
    when: 'Giỏ SP002, giao Hà Nội', then: 'Phí 30.000 ₫, tổng 350.000 ₫; đơn tổng 350.000 ₫',
    steps: [
      addCart('SP002', 1),
      { do: 'login', as: 'new' },
      { do: 'goto', path: '/checkout' },
      { do: 'expectText', testid: 'checkout-shipping-fee', text: '0 ₫' },
      { do: 'click', testid: 'checkout-delivery-ship' },
      { do: 'select', testid: 'checkout-province', value: 'Hà Nội' },
      { do: 'expectText', testid: 'checkout-shipping-fee', text: '30.000 ₫' },
      { do: 'expectText', testid: 'checkout-summary-total', text: '350.000 ₫' },
      { do: 'fill', testid: 'checkout-name', value: 'Khách AT' },
      { do: 'fill', testid: 'checkout-phone', value: '0912345678' },
      { do: 'fill', testid: 'checkout-address', value: '1 Tràng Tiền, Hà Nội' },
      { do: 'click', testid: 'checkout-submit' },
      { do: 'expectText', testid: 'toast-success', text: 'Đặt hàng thành công' },
      { do: 'expectText', testid: 'order-total', text: '350.000 ₫' },
    ],
  },
  /* ---------------- R34 */
  {
    id: 'AT-R34-01', scope: 'R34', level: 'e2e', polarity: 'happy', title: 'Mở hóa đơn từ chi tiết đơn',
    when: 'user2 mở /orders/1, bấm Hóa đơn', then: '/orders/1/invoice; tên cửa hàng; 1 dòng; tổng 320.000 ₫',
    steps: [
      { do: 'login', as: 'customer2' },
      { do: 'goto', path: '/orders/1' },
      { do: 'click', testid: 'order-invoice' },
      { do: 'expectUrl', path: '/orders/1/invoice' },
      { do: 'expectContains', testid: 'invoice-shop', text: 'ShopVN' },
      { do: 'expectCount', testid: 'invoice-item', count: 1 },
      { do: 'expectText', testid: 'invoice-total', text: '320.000 ₫' },
    ],
  },
  {
    id: 'AT-R34-02', scope: 'R34', level: 'e2e', polarity: 'negative', title: 'Hóa đơn của người khác',
    when: 'user@demo.com mở /orders/1/invoice', then: 'not-found "Đơn hàng không tồn tại"',
    steps: [
      { do: 'login', as: 'customer' },
      { do: 'goto', path: '/orders/1/invoice' },
      { do: 'expectContains', testid: 'not-found', text: 'Đơn hàng không tồn tại' },
    ],
  },
  /* ---------------- R35 */
  {
    id: 'AT-R35-01', scope: 'R35', level: 'api', polarity: 'happy', title: 'Yêu cầu đổi trả đơn đã giao',
    when: 'user2 yêu cầu đổi trả đơn 1, rồi yêu cầu lần 2', then: '201 PENDING; đơn có returnRequest; lần 2 409',
    steps: [
      rq('customer2', 'POST', '/orders/1/return', { reason: 'Áo bị lỗi đường may ở tay.' }, { status: 201, equals: { status: 'PENDING', orderId: 1 } }),
      rq('customer2', 'GET', '/orders/1', undefined, { status: 200, equals: { 'returnRequest.status': 'PENDING' } }),
      rq('customer2', 'POST', '/orders/1/return', { reason: 'Gửi lại yêu cầu lần hai.' }, { status: 409, message: 'Đơn hàng đã có yêu cầu đổi trả' }),
    ],
  },
  {
    id: 'AT-R35-02', scope: 'R35', level: 'api', polarity: 'happy', title: 'Chấp nhận đổi trả: hoàn kho + thông báo',
    when: 'Admin chấp nhận yêu cầu của đơn 1', then: 'APPROVED; SP002 tồn kho 6; user2 có thông báo; xử lý lại 400',
    steps: [
      rq('admin', 'GET', '/admin/returns', undefined, { status: 200, equals: { 'meta.total': 1, 'data.0.user.email': 'user2@demo.com' } }, { rid: 'data.0.id' }),
      rq('admin', 'PATCH', '/admin/returns/{{rid}}', { status: 'APPROVED', adminNote: 'Đồng ý hoàn tiền' }, { status: 200, equals: { status: 'APPROVED' } }),
      rq('none', 'GET', '/products/SP002', undefined, { status: 200, equals: { stock: 6 } }),
      rq('customer2', 'GET', '/notifications', undefined, { status: 200, equals: { unreadCount: 1, 'data.0.message': 'Yêu cầu đổi trả đơn hàng #1 đã được chấp nhận' } }),
      rq('admin', 'PATCH', '/admin/returns/{{rid}}', { status: 'REJECTED' }, { status: 400, message: 'Yêu cầu đã được xử lý' }),
    ],
  },
  {
    id: 'AT-R35-03', scope: 'R35', level: 'api', polarity: 'negative', title: 'Không đổi trả được',
    when: 'Đơn PENDING; lý do ngắn; đơn của người khác', then: '400; 400 errors.reason; 404',
    steps: [
      addCart('SP001', 1),
      placeOrder(),
      rq('new', 'POST', '/orders/{{orderId}}/return', { reason: 'Chưa nhận được hàng.' }, { status: 400, message: 'Chỉ có thể đổi trả đơn đã giao trong 7 ngày' }),
      rq('new', 'POST', '/orders/{{orderId}}/return', { reason: 'ngắn' }, { status: 400, fieldError: { field: 'reason', message: 'Lý do từ 10 đến 500 ký tự' } }),
      rq('customer', 'POST', '/orders/1/return', { reason: 'Không phải đơn của tôi.' }, { status: 404, message: 'Đơn hàng không tồn tại' }),
    ],
  },
  {
    id: 'AT-R35-04', scope: 'R35', level: 'api', polarity: 'negative', title: 'Quyền xử lý đổi trả',
    when: 'STAFF và CUSTOMER xem /admin/returns', then: '200; 403',
    steps: [rq('staff', 'GET', '/admin/returns', undefined, { status: 200 }), rq('customer', 'GET', '/admin/returns', undefined, { status: 403 })],
  },
  {
    id: 'AT-R35-05', scope: 'R35', level: 'e2e', polarity: 'happy', title: 'Gửi yêu cầu đổi trả trên giao diện',
    when: 'user2 ở /orders/1 bấm Yêu cầu đổi trả, nhập lý do', then: 'Toast "Đã gửi yêu cầu đổi trả", nhãn "Chờ xử lý"',
    steps: [
      { do: 'login', as: 'customer2' },
      { do: 'goto', path: '/orders/1' },
      { do: 'click', testid: 'order-return' },
      { do: 'fill', testid: 'return-reason', value: 'Áo bị lỗi đường may ở tay.' },
      { do: 'click', testid: 'return-submit' },
      { do: 'expectText', testid: 'toast-success', text: 'Đã gửi yêu cầu đổi trả' },
      { do: 'expectText', testid: 'order-return-status', text: 'Chờ xử lý' },
      { do: 'expectHidden', testid: 'order-return' },
    ],
  },
  {
    id: 'AT-R35-06', scope: 'R35', level: 'e2e', polarity: 'happy', title: 'Nhân viên chấp nhận đổi trả',
    when: 'STAFF ở /admin/returns bấm Chấp nhận, xác nhận', then: 'Toast "Đã xử lý yêu cầu đổi trả", nhãn "Đã chấp nhận"',
    steps: [
      { do: 'login', as: 'staff' },
      { do: 'goto', path: '/admin/returns' },
      { do: 'expectCount', testid: 'admin-return-row', count: 1 },
      { do: 'click', testid: 'admin-return-approve' },
      { do: 'fill', testid: 'admin-return-note', value: 'Đồng ý' },
      { do: 'click', testid: 'admin-return-confirm' },
      { do: 'expectText', testid: 'toast-success', text: 'Đã xử lý yêu cầu đổi trả' },
      { do: 'expectText', testid: 'admin-return-status', text: 'Đã chấp nhận' },
    ],
  },
  /* ---------------- R36 */
  {
    id: 'AT-R36-01', scope: 'R36', level: 'api', polarity: 'happy', title: 'Nhập kho có lịch sử',
    when: 'Admin nhập SP003 +20', then: 'stock 20; lịch sử 1 dòng stockAfter 20, người làm Demo Admin',
    steps: [
      rq('admin', 'POST', '/admin/products/SP003/stock', { change: 20, reason: 'Nhập hàng đợt 1' }, { status: 200, equals: { stock: 20 } }),
      rq('admin', 'GET', '/admin/products/SP003/stock-logs', undefined, { status: 200, length: { '': 1 }, equals: { '0.change': 20, '0.stockAfter': 20, '0.user.fullName': 'Demo Admin' } }),
    ],
  },
  {
    id: 'AT-R36-02', scope: 'R36', level: 'api', polarity: 'negative', title: 'Điều chỉnh sai',
    when: 'SP001 −50; change 0; lý do rỗng; SP999', then: '400; 400 errors.change; 400 errors.reason; 404',
    steps: [
      rq('admin', 'POST', '/admin/products/SP001/stock', { change: -50, reason: 'Xuất hủy' }, { status: 400, message: 'Tồn kho không được âm' }),
      rq('admin', 'POST', '/admin/products/SP001/stock', { change: 0, reason: 'Không đổi' }, { status: 400, fieldError: { field: 'change', message: 'Số lượng điều chỉnh phải khác 0' } }),
      rq('admin', 'POST', '/admin/products/SP001/stock', { change: 1, reason: '' }, { status: 400, fieldError: { field: 'reason', message: 'Vui lòng nhập lý do' } }),
      rq('admin', 'POST', '/admin/products/SP999/stock', { change: 1, reason: 'X' }, { status: 404, message: 'Sản phẩm không tồn tại' }),
    ],
  },
  {
    id: 'AT-R36-03', scope: 'R36', level: 'api', polarity: 'happy', title: 'Nhân viên xuất hủy; khách bị chặn',
    when: 'STAFF SP001 −2; CUSTOMER điều chỉnh', then: 'stock 8; 403',
    steps: [
      rq('staff', 'POST', '/admin/products/SP001/stock', { change: -2, reason: 'Hàng lỗi' }, { status: 200, equals: { stock: 8 } }),
      rq('customer', 'POST', '/admin/products/SP001/stock', { change: 1, reason: 'X' }, { status: 403 }),
    ],
  },
  {
    id: 'AT-R36-04', scope: 'R36', level: 'e2e', polarity: 'happy', title: 'Điều chỉnh tồn kho trên giao diện',
    when: 'Admin bấm Tồn kho ở dòng đầu (SP020), +5', then: 'Toast "Đã cập nhật tồn kho"; SP020 tồn kho 10',
    steps: [
      { do: 'login', as: 'admin' },
      { do: 'goto', path: '/admin/products' },
      { do: 'click', testid: 'admin-product-stock' },
      { do: 'fill', testid: 'sf-change', value: '5' },
      { do: 'fill', testid: 'sf-reason', value: 'Nhập thêm' },
      { do: 'click', testid: 'sf-submit' },
      { do: 'expectText', testid: 'toast-success', text: 'Đã cập nhật tồn kho' },
      rq('none', 'GET', '/products/SP020', undefined, { status: 200, equals: { stock: 10 } }),
    ],
  },
  /* ---------------- R37 */
  {
    id: 'AT-R37-01', scope: 'R37', level: 'api', polarity: 'happy', title: 'Ghi nhật ký thao tác quản trị',
    when: 'Admin tạo danh mục', then: 'Dòng mới nhất: admin-categories.create, entityId "6", admin@demo.com',
    steps: [
      rq('admin', 'POST', '/admin/categories', { name: 'Đồng hồ', slug: 'dong-ho' }, { status: 201 }),
      rq('admin', 'GET', '/admin/audit-logs', undefined, { status: 200, equals: { 'meta.total': 1, 'data.0.action': 'admin-categories.create', 'data.0.entityId': '6', 'data.0.user.email': 'admin@demo.com' } }),
    ],
  },
  {
    id: 'AT-R37-02', scope: 'R37', level: 'api', polarity: 'happy', title: 'Ghi người làm là nhân viên; lọc theo action',
    when: 'STAFF xác nhận đơn', then: 'Lọc admin-orders.status: 1 dòng của staff@demo.com, có entityId',
    steps: [
      addCart('SP001', 1),
      placeOrder(),
      setStatus('CONFIRMED', 'staff'),
      rq('admin', 'GET', '/admin/audit-logs?action=admin-orders.status', undefined, { status: 200, equals: { 'meta.total': 1, 'data.0.user.email': 'staff@demo.com' }, truthy: ['data.0.entityId'] }),
    ],
  },
  {
    id: 'AT-R37-03', scope: 'R37', level: 'api', polarity: 'negative', title: 'GET và request lỗi không ghi; nhân viên không xem',
    when: 'Admin GET /admin/coupons; tạo danh mục trùng (409); STAFF xem nhật ký', then: 'Tổng không đổi; 403',
    steps: [
      rq('admin', 'GET', '/admin/audit-logs', undefined, { status: 200 }, { before: 'meta.total' }),
      rq('admin', 'GET', '/admin/coupons', undefined, { status: 200 }),
      rq('admin', 'POST', '/admin/categories', { name: 'Áo', slug: 'ao-3' }, { status: 409 }),
      rq('admin', 'GET', '/admin/audit-logs', undefined, { status: 200, equals: { 'meta.total': '{{before}}' } }),
      rq('staff', 'GET', '/admin/audit-logs', undefined, { status: 403 }),
    ],
  },
  {
    id: 'AT-R37-04', scope: 'R37', level: 'e2e', polarity: 'happy', title: 'Trang nhật ký',
    when: 'Sau khi admin tạo danh mục, mở /admin/audit-logs', then: '1 dòng chứa admin-categories.create',
    steps: [
      rq('admin', 'POST', '/admin/categories', { name: 'Mỹ phẩm', slug: 'my-pham' }, { status: 201 }),
      { do: 'login', as: 'admin' },
      { do: 'goto', path: '/admin/audit-logs' },
      { do: 'expectCount', testid: 'audit-row', count: 1 },
      { do: 'expectContains', testid: 'audit-row', text: 'admin-categories.create' },
    ],
  },
  /* ---------------- R38 */
  {
    id: 'AT-R38-01', scope: 'R38', level: 'api', polarity: 'happy', title: 'Nhân viên làm được việc vận hành',
    when: 'STAFF đăng nhập, xem đơn, xác nhận đơn, xem sản phẩm', then: 'role STAFF; 200 các thao tác',
    steps: [
      rq('none', 'POST', '/auth/login', { email: 'staff@demo.com', password: 'Staff@123' }, { status: 200, equals: { 'user.role': 'STAFF' } }),
      addCart('SP001', 1),
      placeOrder(),
      setStatus('CONFIRMED', 'staff'),
      rq('staff', 'GET', '/admin/orders', undefined, { status: 200 }),
      rq('staff', 'GET', '/admin/orders/{{orderId}}', undefined, { status: 200, equals: { status: 'CONFIRMED' } }),
      rq('staff', 'GET', '/admin/products', undefined, { status: 200 }),
    ],
  },
  {
    id: 'AT-R38-02', scope: 'R38', level: 'api', polarity: 'negative', title: 'Nhân viên không làm được việc của quản trị',
    when: 'STAFF gọi users, coupons, categories, stats, settings', then: '403 tất cả',
    steps: [
      rq('staff', 'GET', '/admin/users', undefined, { status: 403 }),
      rq('staff', 'POST', '/admin/coupons', { code: 'STAFF10', type: 'PERCENT', value: 10 }, { status: 403 }),
      rq('staff', 'POST', '/admin/categories', { name: 'X', slug: 'x' }, { status: 403 }),
      rq('staff', 'GET', '/admin/stats', undefined, { status: 403 }),
      rq('staff', 'PUT', '/admin/settings', { shopName: 'X', hotline: '0900000000', email: 'a@a.vn', address: 'X', lowStockThreshold: 1, freeShippingThreshold: 0 }, { status: 403 }),
    ],
  },
  {
    id: 'AT-R38-03', scope: 'R38', level: 'api', polarity: 'happy', title: 'Admin tạo tài khoản nhân viên',
    when: 'Tạo nhân viên mới; đăng nhập; tạo trùng email; tạo role ADMIN', then: '201 STAFF; 200; 409; 400 errors.role',
    steps: [
      rq('admin', 'POST', '/admin/users', { fullName: 'Nhân Viên Mới', email: 'nv_{{uniq}}@test.com', password: 'Nhanvien@1', role: 'STAFF' }, { status: 201, equals: { role: 'STAFF' }, absentKeys: ['passwordHash'] }),
      rq('none', 'POST', '/auth/login', { email: 'nv_{{uniq}}@test.com', password: 'Nhanvien@1' }, { status: 200, equals: { 'user.role': 'STAFF' } }),
      rq('admin', 'POST', '/admin/users', { fullName: 'Trùng', email: 'staff@demo.com', password: 'Nhanvien@1', role: 'STAFF' }, { status: 409, message: 'Email đã được sử dụng' }),
      rq('admin', 'POST', '/admin/users', { fullName: 'Sai Role', email: 'adm_{{uniq}}@test.com', password: 'Nhanvien@1', role: 'ADMIN' }, { status: 400, fieldError: { field: 'role', message: 'Chỉ tạo được tài khoản nhân viên' } }),
    ],
  },
  {
    id: 'AT-R38-04', scope: 'R38', level: 'e2e', polarity: 'happy', title: 'Nhân viên đăng nhập vào trang đơn hàng',
    when: 'staff@demo.com đăng nhập', then: 'Về /admin/orders',
    steps: [
      { do: 'goto', path: '/login' },
      { do: 'fill', testid: 'login-email', value: 'staff@demo.com' },
      { do: 'fill', testid: 'login-password', value: 'Staff@123' },
      { do: 'click', testid: 'login-submit' },
      { do: 'expectUrl', path: '/admin/orders' },
    ],
  },
  {
    id: 'AT-R38-05', scope: 'R38', level: 'e2e', polarity: 'negative', title: 'Nhân viên mở trang quản lý người dùng',
    when: 'STAFF mở /admin/users', then: 'toast-error "Bạn không có quyền truy cập"',
    steps: [
      { do: 'login', as: 'staff' },
      { do: 'goto', path: '/admin/users' },
      { do: 'expectText', testid: 'toast-error', text: 'Bạn không có quyền truy cập' },
    ],
  },
  {
    id: 'AT-R38-06', scope: 'R38', level: 'e2e', polarity: 'happy', title: 'Thêm nhân viên trên giao diện',
    when: 'Admin ở /admin/users bấm Thêm nhân viên', then: 'Toast "Đã tạo tài khoản nhân viên"',
    steps: [
      { do: 'login', as: 'admin' },
      { do: 'goto', path: '/admin/users' },
      { do: 'click', testid: 'admin-user-new-staff' },
      { do: 'fill', testid: 'uf-name', value: 'Nhân Viên UI' },
      { do: 'fill', testid: 'uf-email', value: 'nvui_{{uniq}}@test.com' },
      { do: 'fill', testid: 'uf-password', value: 'Nhanvien@1' },
      { do: 'click', testid: 'uf-submit' },
      { do: 'expectText', testid: 'toast-success', text: 'Đã tạo tài khoản nhân viên' },
    ],
  },
  /* ---------------- R39 */
  {
    id: 'AT-R39-01', scope: 'R39', level: 'api', polarity: 'happy', title: 'Cài đặt công khai',
    when: 'GET /settings', then: 'ShopVN, hotline, ngưỡng miễn phí giao',
    steps: [rq('none', 'GET', '/settings', undefined, { status: 200, equals: { shopName: 'ShopVN', hotline: '0900000000', freeShippingThreshold: 1000000 } })],
  },
  {
    id: 'AT-R39-02', scope: 'R39', level: 'api', polarity: 'happy', title: 'Đổi cài đặt có hiệu lực ngay',
    when: 'Đổi tên + ngưỡng sắp hết hàng 3', then: 'GET /settings tên mới; thống kê còn 3 sản phẩm sắp hết',
    steps: [
      rq('admin', 'PUT', '/admin/settings', { shopName: 'ShopVN Store', hotline: '0911111111', email: 'hotro@shopvn.vn', address: '1 Lê Lợi, Quận 1, TP.HCM', lowStockThreshold: 3, freeShippingThreshold: 1000000 }, { status: 200, equals: { lowStockThreshold: 3 } }),
      rq('none', 'GET', '/settings', undefined, { status: 200, equals: { shopName: 'ShopVN Store', hotline: '0911111111' } }),
      rq('admin', 'GET', '/admin/stats', undefined, { status: 200, length: { lowStockProducts: 3 } }),
      rq('admin', 'GET', '/admin/settings', undefined, { status: 200, equals: { lowStockThreshold: 3 } }),
    ],
  },
  {
    id: 'AT-R39-03', scope: 'R39', level: 'api', polarity: 'negative', title: 'Cài đặt sai dữ liệu',
    when: 'Hotline "abc"; ngưỡng −1', then: '400 errors.hotline; 400 errors.lowStockThreshold',
    steps: [
      rq('admin', 'PUT', '/admin/settings', { shopName: 'ShopVN', hotline: 'abc', email: 'hotro@shopvn.vn', address: 'X', lowStockThreshold: 5, freeShippingThreshold: 0 }, { status: 400, fieldError: { field: 'hotline', message: 'Số điện thoại không hợp lệ' } }),
      rq('admin', 'PUT', '/admin/settings', { shopName: 'ShopVN', hotline: '0900000000', email: 'hotro@shopvn.vn', address: 'X', lowStockThreshold: -1, freeShippingThreshold: 0 }, { status: 400, fieldError: { field: 'lowStockThreshold', message: 'Ngưỡng sắp hết hàng không được âm' } }),
    ],
  },
  {
    id: 'AT-R39-04', scope: 'R39', level: 'e2e', polarity: 'happy', title: 'Footer hiển thị cài đặt; đổi tên trên giao diện',
    when: 'Mở /; admin đổi tên ở /admin/settings', then: 'Footer "ShopVN", hotline; sau khi lưu footer tên mới',
    steps: [
      { do: 'goto', path: '/' },
      { do: 'expectContains', testid: 'footer-shop-name', text: 'ShopVN' },
      { do: 'expectContains', testid: 'footer-hotline', text: '0900000000' },
      { do: 'login', as: 'admin' },
      { do: 'goto', path: '/admin/settings' },
      { do: 'fill', testid: 'set-shop-name', value: 'ShopVN Mới' },
      { do: 'click', testid: 'set-submit' },
      { do: 'expectText', testid: 'toast-success', text: 'Đã lưu cài đặt' },
      { do: 'goto', path: '/' },
      { do: 'expectContains', testid: 'footer-shop-name', text: 'ShopVN Mới' },
    ],
  },
  {
    id: 'AT-R39-05', scope: 'R39', level: 'e2e', polarity: 'negative', title: 'Hotline sai trên form',
    when: 'Nhập hotline "123"', then: 'set-hotline-error "Số điện thoại không hợp lệ"',
    steps: [
      { do: 'login', as: 'admin' },
      { do: 'goto', path: '/admin/settings' },
      { do: 'fill', testid: 'set-hotline', value: '123' },
      { do: 'click', testid: 'set-submit' },
      { do: 'expectText', testid: 'set-hotline-error', text: 'Số điện thoại không hợp lệ' },
    ],
  },
  /* ---------------- R40 */
  {
    id: 'AT-R40-01', scope: 'R40', level: 'api', polarity: 'happy', title: 'Báo cáo 7 ngày gần nhất',
    when: 'GET /admin/reports/revenue (mặc định)', then: '7 ngày; doanh thu 320000; 1 đơn; top SP002',
    steps: [rq('admin', 'GET', '/admin/reports/revenue', undefined, { status: 200, length: { days: 7, topProducts: 1 }, equals: { totalRevenue: 320000, totalOrders: 1, 'topProducts.0.code': 'SP002', 'topProducts.0.quantity': 1 } })],
  },
  {
    id: 'AT-R40-02', scope: 'R40', level: 'api', polarity: 'happy', title: 'Báo cáo cập nhật theo đơn đã thanh toán',
    when: 'Khách mới đặt SP001×2 MOCK_CARD; thêm 1 đơn COD chưa thanh toán', then: 'Doanh thu 620000, 2 đơn, top SP001 (2)',
    steps: [
      addCart('SP001', 2),
      placeOrder({ paymentMethod: 'MOCK_CARD' }),
      addCart('SP006', 1),
      placeOrder({ paymentMethod: 'COD' }),
      rq('admin', 'GET', '/admin/reports/revenue', undefined, { status: 200, equals: { totalRevenue: 620000, totalOrders: 2, 'topProducts.0.code': 'SP001', 'topProducts.0.quantity': 2 } }),
    ],
  },
  {
    id: 'AT-R40-03', scope: 'R40', level: 'api', polarity: 'negative', title: 'Khoảng ngày sai / quá dài / nhân viên',
    when: 'from > to; 365 ngày; STAFF gọi', then: '400; 400; 403',
    steps: [
      rq('admin', 'GET', '/admin/reports/revenue?from=2026-02-01&to=2026-01-01', undefined, { status: 400, message: 'Khoảng ngày không hợp lệ' }),
      rq('admin', 'GET', '/admin/reports/revenue?from=2026-01-01&to=2026-12-31', undefined, { status: 400, message: 'Khoảng ngày tối đa 92 ngày' }),
      rq('staff', 'GET', '/admin/reports/revenue', undefined, { status: 403 }),
    ],
  },
  {
    id: 'AT-R40-04', scope: 'R40', level: 'e2e', polarity: 'happy', title: 'Trang báo cáo',
    when: 'Admin mở /admin/reports', then: 'Tổng 320.000 ₫; 7 cột; 1 top sản phẩm',
    steps: [
      { do: 'login', as: 'admin' },
      { do: 'goto', path: '/admin/reports' },
      { do: 'expectText', testid: 'report-total-revenue', text: '320.000 ₫' },
      { do: 'expectCount', testid: 'report-day-bar', count: 7 },
      { do: 'expectCount', testid: 'report-top-product', count: 1 },
    ],
  },
  /* ---------------- R41 */
  {
    id: 'AT-R41-01', scope: 'R41', level: 'api', polarity: 'happy', title: 'Danh sách đánh giá quản trị',
    when: 'GET /admin/reviews', then: '1 đánh giá SP002, chưa ẩn, không lộ mật khẩu',
    steps: [rq('admin', 'GET', '/admin/reviews', undefined, { status: 200, equals: { 'meta.total': 1, 'data.0.product.code': 'SP002', 'data.0.isHidden': false }, absentKeys: ['passwordHash'] })],
  },
  {
    id: 'AT-R41-02', scope: 'R41', level: 'api', polarity: 'happy', title: 'Ẩn đánh giá',
    when: 'Ẩn đánh giá 1', then: 'Công khai 0 đánh giá; SP002 ratingCount 0, ratingAvg null; user2 vẫn không đánh giá lại được',
    steps: [
      rq('admin', 'PATCH', '/admin/reviews/1', { isHidden: true }, { status: 200, equals: { isHidden: true } }),
      rq('none', 'GET', '/products/SP002/reviews', undefined, { status: 200, equals: { 'meta.total': 0 } }),
      rq('none', 'GET', '/products/SP002', undefined, { status: 200, equals: { ratingCount: 0, ratingAvg: null } }),
      rq('customer2', 'POST', '/products/SP002/reviews', { rating: 5 }, { status: 409, message: 'Bạn đã đánh giá sản phẩm này' }),
    ],
  },
  {
    id: 'AT-R41-03', scope: 'R41', level: 'api', polarity: 'negative', title: 'Id lạ / không quyền',
    when: 'PATCH id 999; CUSTOMER; STAFF', then: '404; 403; 403',
    steps: [
      rq('admin', 'PATCH', '/admin/reviews/999', { isHidden: true }, { status: 404, message: 'Đánh giá không tồn tại' }),
      rq('customer', 'GET', '/admin/reviews', undefined, { status: 403 }),
      rq('staff', 'GET', '/admin/reviews', undefined, { status: 403 }),
    ],
  },
  {
    id: 'AT-R41-04', scope: 'R41', level: 'e2e', polarity: 'happy', title: 'Ẩn đánh giá trên giao diện',
    when: 'Admin bấm Ẩn ở /admin/reviews', then: 'Toast "Đã cập nhật đánh giá", nhãn "Đã ẩn"; trang SP002 "Chưa có đánh giá"',
    steps: [
      { do: 'login', as: 'admin' },
      { do: 'goto', path: '/admin/reviews' },
      { do: 'click', testid: 'admin-review-toggle' },
      { do: 'expectText', testid: 'toast-success', text: 'Đã cập nhật đánh giá' },
      { do: 'expectText', testid: 'admin-review-status', text: 'Đã ẩn' },
      { do: 'goto', path: '/products/SP002' },
      { do: 'expectText', testid: 'product-rating', text: 'Chưa có đánh giá' },
    ],
  },
];

import type { z } from 'zod';
import type { TestPlan } from '../../partials';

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
const placeOrder = (paymentMethod: 'COD' | 'MOCK_CARD' = 'COD'): Step =>
  rq('new', 'POST', '/orders', { shippingName: 'Khách AT', shippingPhone: '0912345678', shippingAddress: '1 Nguyễn Huệ, Quận 1', paymentMethod }, { status: 201 }, { orderId: 'id' });
const setStatus = (status: string): Step => rq('admin', 'PATCH', '/admin/orders/{{orderId}}/status', { status }, { status: 200 });
const deliver = (): Step[] => [setStatus('CONFIRMED'), setStatus('SHIPPING'), setStatus('DELIVERED')];
const ship = { shippingName: 'Khách AT', shippingPhone: '0912345678', shippingAddress: '1 Nguyễn Huệ, Quận 1' };
const addr = (n: number) => ({ recipientName: `Người nhận ${n}`, phone: '0912345678', address: `${n} Lê Lợi, Quận 1` });

export const ecommerceTests: Plan = {
  tests: [
    /* ---------------- R01 */
    {
      id: 'AT-R01-01', scope: 'R01', level: 'e2e', polarity: 'happy', title: 'Đăng ký email mới hợp lệ',
      when: 'Đăng ký email mới hợp lệ', then: 'Về /, header-user-name = họ tên, toast "Đăng ký thành công"',
      steps: [
        { do: 'goto', path: '/register' },
        { do: 'fill', testid: 'register-fullname', value: 'Khách Mới' },
        { do: 'fill', testid: 'register-email', value: 'at_{{uniq}}@test.com' },
        { do: 'fill', testid: 'register-password', value: 'Matkhau@123' },
        { do: 'fill', testid: 'register-confirm', value: 'Matkhau@123' },
        { do: 'click', testid: 'register-submit' },
        { do: 'expectText', testid: 'toast-success', text: 'Đăng ký thành công' },
        { do: 'expectUrl', path: '/' },
        { do: 'expectText', testid: 'header-user-name', text: 'Khách Mới' },
      ],
    },
    {
      id: 'AT-R01-02', scope: 'R01', level: 'e2e', polarity: 'negative', title: 'Đăng ký email đã tồn tại',
      when: 'Đăng ký user@demo.com', then: 'register-email-error = "Email đã được sử dụng"',
      steps: [
        { do: 'goto', path: '/register' },
        { do: 'fill', testid: 'register-fullname', value: 'Trùng Email' },
        { do: 'fill', testid: 'register-email', value: 'user@demo.com' },
        { do: 'fill', testid: 'register-password', value: 'Matkhau@123' },
        { do: 'fill', testid: 'register-confirm', value: 'Matkhau@123' },
        { do: 'click', testid: 'register-submit' },
        { do: 'expectText', testid: 'register-email-error', text: 'Email đã được sử dụng' },
      ],
    },
    {
      id: 'AT-R01-03', scope: 'R01', level: 'e2e', polarity: 'negative', title: 'Mật khẩu nhập lại không khớp',
      when: 'Mật khẩu nhập lại khác', then: 'register-confirm-error = "Mật khẩu nhập lại không khớp"',
      steps: [
        { do: 'goto', path: '/register' },
        { do: 'fill', testid: 'register-fullname', value: 'Khách Mới' },
        { do: 'fill', testid: 'register-email', value: 'at_{{uniq}}@test.com' },
        { do: 'fill', testid: 'register-password', value: 'Matkhau@123' },
        { do: 'fill', testid: 'register-confirm', value: 'Khac@1234' },
        { do: 'click', testid: 'register-submit' },
        { do: 'expectText', testid: 'register-confirm-error', text: 'Mật khẩu nhập lại không khớp' },
      ],
    },
    {
      id: 'AT-R01-04', scope: 'R01', level: 'api', polarity: 'negative', title: 'Mật khẩu yếu bị từ chối',
      when: 'POST register mật khẩu "abc"', then: '400, errors.password đúng thông báo',
      steps: [rq('none', 'POST', '/auth/register', { fullName: 'Khách', email: 'at_{{uniq}}@test.com', password: 'abc', confirmPassword: 'abc' }, {
        status: 400, fieldError: { field: 'password', message: 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số' },
      })],
    },
    {
      id: 'AT-R01-05', scope: 'R01', level: 'api', polarity: 'negative', title: 'Không tự đăng ký thành ADMIN',
      when: 'POST register kèm role ADMIN', then: '201, user.role = CUSTOMER',
      steps: [rq('none', 'POST', '/auth/register', { fullName: 'Khách', email: 'at_{{uniq}}@test.com', password: 'Matkhau@123', confirmPassword: 'Matkhau@123', role: 'ADMIN' }, {
        status: 201, equals: { 'user.role': 'CUSTOMER' },
      })],
    },
    /* ---------------- R02 */
    {
      id: 'AT-R02-01', scope: 'R02', level: 'e2e', polarity: 'happy', title: 'Khách hàng đăng nhập',
      when: 'user@demo.com / User@123', then: 'Về /, header-user-name = "Demo User"',
      steps: [
        { do: 'goto', path: '/login' },
        { do: 'fill', testid: 'login-email', value: 'user@demo.com' },
        { do: 'fill', testid: 'login-password', value: 'User@123' },
        { do: 'click', testid: 'login-submit' },
        { do: 'expectUrl', path: '/' },
        { do: 'expectText', testid: 'header-user-name', text: 'Demo User' },
      ],
    },
    {
      id: 'AT-R02-02', scope: 'R02', level: 'e2e', polarity: 'negative', title: 'Sai mật khẩu',
      when: 'Sai mật khẩu', then: 'login-error = "Email hoặc mật khẩu không đúng", vẫn ở /login',
      steps: [
        { do: 'goto', path: '/login' },
        { do: 'fill', testid: 'login-email', value: 'user@demo.com' },
        { do: 'fill', testid: 'login-password', value: 'SaiMatKhau1' },
        { do: 'click', testid: 'login-submit' },
        { do: 'expectText', testid: 'login-error', text: 'Email hoặc mật khẩu không đúng' },
        { do: 'expectUrl', path: '/login' },
      ],
    },
    {
      id: 'AT-R02-03', scope: 'R02', level: 'api', polarity: 'happy', title: 'Đăng nhập trả token, không lộ mật khẩu',
      when: 'POST login đúng', then: '200, có accessToken, role CUSTOMER, không có password/passwordHash',
      steps: [rq('none', 'POST', '/auth/login', { email: 'user@demo.com', password: 'User@123' }, {
        status: 200, truthy: ['accessToken', 'refreshToken'], equals: { 'user.role': 'CUSTOMER', 'user.email': 'user@demo.com' }, absentKeys: ['password', 'passwordHash'],
      })],
    },
    {
      id: 'AT-R02-04', scope: 'R02', level: 'api', polarity: 'negative', title: 'Đăng nhập sai trả 401',
      when: 'POST login sai', then: '401, message đúng',
      steps: [rq('none', 'POST', '/auth/login', { email: 'user@demo.com', password: 'sai' }, { status: 401, message: 'Email hoặc mật khẩu không đúng' })],
    },
    {
      id: 'AT-R02-05', scope: 'R02', level: 'e2e', polarity: 'happy', title: 'Admin đăng nhập vào trang quản trị',
      when: 'admin@demo.com đăng nhập', then: 'Về /admin/products',
      steps: [
        { do: 'goto', path: '/login' },
        { do: 'fill', testid: 'login-email', value: 'admin@demo.com' },
        { do: 'fill', testid: 'login-password', value: 'Admin@123' },
        { do: 'click', testid: 'login-submit' },
        { do: 'expectUrl', path: '/admin/products' },
      ],
    },
    {
      id: 'AT-R02-06', scope: 'R02', level: 'e2e', polarity: 'happy', title: 'Đăng xuất',
      when: 'Đăng xuất rồi vào /cart', then: 'header-login hiển thị; /cart chuyển /login',
      steps: [
        { do: 'login', as: 'customer' },
        { do: 'click', testid: 'header-logout' },
        { do: 'expectVisible', testid: 'header-login' },
        { do: 'goto', path: '/cart' },
        { do: 'expectUrl', path: '/login' },
      ],
    },
    {
      id: 'AT-R02-07', scope: 'R02', level: 'api', polarity: 'happy', title: 'Làm mới token',
      when: 'POST /auth/refresh với refreshToken vừa nhận', then: '200, có accessToken mới',
      steps: [
        rq('none', 'POST', '/auth/login', { email: 'user@demo.com', password: 'User@123' }, { status: 200 }, { refreshToken: 'refreshToken' }),
        rq('none', 'POST', '/auth/refresh', { refreshToken: '{{refreshToken}}' }, { status: 200, truthy: ['accessToken', 'refreshToken'] }),
        rq('none', 'POST', '/auth/refresh', { refreshToken: 'sai' }, { status: 401, message: 'Phiên đăng nhập hết hạn' }),
      ],
    },
    /* ---------------- R03 */
    {
      id: 'AT-R03-01', scope: 'R03', level: 'e2e', polarity: 'happy', title: 'Trang danh sách phân trang 12',
      when: 'Mở /', then: '12 product-card, pagination-info = "Trang 1/2"',
      steps: [
        { do: 'goto', path: '/' },
        { do: 'expectCount', testid: 'product-card', count: 12 },
        { do: 'expectText', testid: 'pagination-info', text: 'Trang 1/2' },
      ],
    },
    {
      id: 'AT-R03-02', scope: 'R03', level: 'e2e', polarity: 'happy', title: 'Tìm "Áo"',
      when: 'Mở /?q=Áo', then: 'Mọi tên chứa "Áo", đúng 2 sản phẩm (không có SP005 đã ẩn)',
      steps: [
        { do: 'goto', path: '/?q=Áo' },
        { do: 'expectCount', testid: 'product-card', count: 2 },
        { do: 'expectEveryContains', testid: 'product-card-name', text: 'Áo' },
      ],
    },
    {
      id: 'AT-R03-03', scope: 'R03', level: 'e2e', polarity: 'negative', title: 'Không có kết quả',
      when: 'Mở /?q=zzzz', then: 'empty-state chứa "Không tìm thấy sản phẩm"',
      steps: [
        { do: 'goto', path: '/?q=zzzz' },
        { do: 'expectContains', testid: 'empty-state', text: 'Không tìm thấy sản phẩm' },
      ],
    },
    {
      id: 'AT-R03-04', scope: 'R03', level: 'api', polarity: 'happy', title: 'Sắp xếp giá tăng',
      when: 'GET /products?sort=price_asc&limit=50', then: '19 sản phẩm, giá không giảm',
      steps: [rq('none', 'GET', '/products?sort=price_asc&limit=50', undefined, {
        status: 200, length: { data: 19 }, equals: { 'meta.total': 19 }, sorted: { path: 'data', field: 'price', order: 'asc' },
      })],
    },
    {
      id: 'AT-R03-05', scope: 'R03', level: 'api', polarity: 'negative', title: 'Sản phẩm ẩn không xem được',
      when: 'GET /products/SP005', then: '404 "Sản phẩm không tồn tại"',
      steps: [rq('none', 'GET', '/products/SP005', undefined, { status: 404, message: 'Sản phẩm không tồn tại' })],
    },
    {
      id: 'AT-R03-06', scope: 'R03', level: 'e2e', polarity: 'negative', title: 'Sản phẩm hết hàng',
      when: 'Mở /products/SP003', then: 'product-stock = "Hết hàng", nút thêm giỏ disabled',
      steps: [
        { do: 'goto', path: '/products/SP003' },
        { do: 'expectText', testid: 'product-stock', text: 'Hết hàng' },
        { do: 'expectDisabled', testid: 'product-add-to-cart' },
      ],
    },
    {
      id: 'AT-R03-07', scope: 'R03', level: 'api', polarity: 'happy', title: 'Tìm không phân biệt hoa thường',
      when: 'GET /products?q=THUN', then: 'Đúng 1 kết quả SP001',
      steps: [rq('none', 'GET', '/products?q=THUN', undefined, { status: 200, length: { data: 1 }, equals: { 'data.0.code': 'SP001' } })],
    },
    {
      id: 'AT-R03-08', scope: 'R03', level: 'api', polarity: 'happy', title: 'Danh sách danh mục',
      when: 'GET /categories', then: '5 danh mục seed, danh mục đầu là "Áo"',
      steps: [rq('none', 'GET', '/categories', undefined, { status: 200, length: { '': 5 }, equals: { '0.name': 'Áo', '0.slug': 'ao' } })],
    },
    /* ---------------- R04 */
    {
      id: 'AT-R04-01', scope: 'R04', level: 'e2e', polarity: 'happy', title: 'Admin thêm sản phẩm',
      when: 'Admin thêm SP101 hợp lệ', then: 'Toast "Đã lưu sản phẩm", GET /products/SP101 trả 200',
      steps: [
        { do: 'login', as: 'admin' },
        { do: 'goto', path: '/admin/products' },
        { do: 'click', testid: 'admin-product-new' },
        { do: 'fill', testid: 'pf-code', value: 'SP101' },
        { do: 'fill', testid: 'pf-name', value: 'Áo len xám' },
        { do: 'fill', testid: 'pf-price', value: '250000' },
        { do: 'fill', testid: 'pf-stock', value: '5' },
        { do: 'select', testid: 'pf-category', value: '1' },
        { do: 'click', testid: 'pf-submit' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã lưu sản phẩm' },
        rq('none', 'GET', '/products/SP101', undefined, { status: 200, equals: { name: 'Áo len xám', price: 250000 } }),
      ],
    },
    {
      id: 'AT-R04-02', scope: 'R04', level: 'api', polarity: 'negative', title: 'Trùng mã sản phẩm',
      when: 'POST /admin/products mã SP001', then: '409 "Mã sản phẩm đã tồn tại"',
      steps: [rq('admin', 'POST', '/admin/products', { code: 'SP001', name: 'Trùng', price: 1000, stock: 1, categoryId: 1 }, { status: 409, message: 'Mã sản phẩm đã tồn tại' })],
    },
    {
      id: 'AT-R04-03', scope: 'R04', level: 'api', polarity: 'negative', title: 'Giá bằng 0',
      when: 'POST /admin/products price 0', then: '400 errors.price',
      steps: [rq('admin', 'POST', '/admin/products', { code: 'SP102', name: 'Giá 0', price: 0, stock: 1, categoryId: 1 }, {
        status: 400, fieldError: { field: 'price', message: 'Giá phải lớn hơn 0' },
      })],
    },
    {
      id: 'AT-R04-04', scope: 'R04', level: 'api', polarity: 'negative', title: 'Không xóa sản phẩm đã có đơn',
      when: 'DELETE /admin/products/SP002', then: '409 "Sản phẩm đã có đơn hàng, chỉ có thể ẩn"',
      steps: [rq('admin', 'DELETE', '/admin/products/SP002', undefined, { status: 409, message: 'Sản phẩm đã có đơn hàng, chỉ có thể ẩn' })],
    },
    {
      id: 'AT-R04-05', scope: 'R04', level: 'api', polarity: 'happy', title: 'Ẩn sản phẩm',
      when: 'PUT SP004 isActive=false', then: 'GET /products/SP004 công khai trả 404',
      steps: [
        rq('admin', 'PUT', '/admin/products/SP004', { name: 'Giày sneaker trắng', price: 890000, stock: 3, categoryId: 3, isActive: false }, { status: 200, equals: { isActive: false } }),
        rq('none', 'GET', '/products/SP004', undefined, { status: 404, message: 'Sản phẩm không tồn tại' }),
      ],
    },
    {
      id: 'AT-R04-06', scope: 'R04', level: 'api', polarity: 'happy', title: 'Admin thấy cả sản phẩm ẩn',
      when: 'GET /admin/products?limit=50', then: '20 sản phẩm (gồm SP005 đã ẩn)',
      steps: [rq('admin', 'GET', '/admin/products?limit=50', undefined, { status: 200, equals: { 'meta.total': 20 }, length: { data: 20 } })],
    },
    /* ---------------- R05 */
    {
      id: 'AT-R05-01', scope: 'R05', level: 'e2e', polarity: 'happy', title: 'Thêm sản phẩm vào giỏ',
      when: 'Khách mới thêm SP001 × 1', then: 'header-cart-count = 1; /cart 1 dòng, tạm tính 150.000 ₫',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/products/SP001' },
        { do: 'click', testid: 'product-add-to-cart' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã thêm vào giỏ hàng' },
        { do: 'expectText', testid: 'header-cart-count', text: '1' },
        { do: 'goto', path: '/cart' },
        { do: 'expectCount', testid: 'cart-item', count: 1 },
        { do: 'expectText', testid: 'cart-total', text: '150.000 ₫' },
      ],
    },
    {
      id: 'AT-R05-02', scope: 'R05', level: 'api', polarity: 'happy', title: 'Cộng dồn số lượng',
      when: 'Thêm SP001 × 2 hai lần', then: 'quantity 4, subtotal 600000',
      steps: [
        addCart('SP001', 2),
        rq('new', 'POST', '/cart/items', { productCode: 'SP001', quantity: 2 }, { status: 200, equals: { 'items.0.quantity': 4, totalQuantity: 4, subtotal: 600000 } }),
      ],
    },
    {
      id: 'AT-R05-03', scope: 'R05', level: 'e2e', polarity: 'negative', title: 'Vượt tồn kho',
      when: 'Thêm SP001 × 11 (tồn 10)', then: 'toast-error "Số lượng vượt quá tồn kho"',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/products/SP001' },
        { do: 'fill', testid: 'product-qty', value: '11' },
        { do: 'click', testid: 'product-add-to-cart' },
        { do: 'expectText', testid: 'toast-error', text: 'Số lượng vượt quá tồn kho' },
      ],
    },
    {
      id: 'AT-R05-04', scope: 'R05', level: 'api', polarity: 'negative', title: 'Số lượng 0',
      when: 'POST /cart/items quantity 0', then: '400 "Số lượng phải lớn hơn 0"',
      steps: [rq('new', 'POST', '/cart/items', { productCode: 'SP001', quantity: 0 }, { status: 400, message: 'Số lượng phải lớn hơn 0' })],
    },
    {
      id: 'AT-R05-05', scope: 'R05', level: 'e2e', polarity: 'negative', title: 'Khách chưa đăng nhập thêm giỏ',
      when: 'GUEST bấm thêm giỏ ở SP001', then: 'Chuyển /login',
      steps: [
        { do: 'goto', path: '/products/SP001' },
        { do: 'click', testid: 'product-add-to-cart' },
        { do: 'expectUrl', path: '/login' },
      ],
    },
    {
      id: 'AT-R05-06', scope: 'R05', level: 'e2e', polarity: 'happy', title: 'Xóa dòng cuối',
      when: 'Xóa dòng duy nhất trong giỏ', then: 'empty-state chứa "Giỏ hàng trống"',
      steps: [
        addCart('SP001', 1),
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/cart' },
        { do: 'click', testid: 'cart-item-remove' },
        { do: 'expectContains', testid: 'empty-state', text: 'Giỏ hàng trống' },
      ],
    },
    {
      id: 'AT-R05-07', scope: 'R05', level: 'api', polarity: 'happy', title: 'Sửa số lượng và xóa dòng',
      when: 'PATCH quantity 3 rồi DELETE dòng', then: 'quantity 3, subtotal 450000; sau xóa totalQuantity 0',
      steps: [
        rq('new', 'POST', '/cart/items', { productCode: 'SP001', quantity: 1 }, { status: 200 }, { itemId: 'items.0.id' }),
        rq('new', 'PATCH', '/cart/items/{{itemId}}', { quantity: 3 }, { status: 200, equals: { 'items.0.quantity': 3, subtotal: 450000 } }),
        rq('new', 'DELETE', '/cart/items/{{itemId}}', undefined, { status: 200, equals: { totalQuantity: 0 } }),
      ],
    },
    {
      id: 'AT-R05-08', scope: 'R05', level: 'api', polarity: 'negative', title: 'Không sửa dòng giỏ của người khác',
      when: 'Khách mới PATCH dòng giỏ của user@demo.com', then: '404 "Không tìm thấy sản phẩm trong giỏ"',
      steps: [
        rq('customer', 'POST', '/cart/items', { productCode: 'SP002', quantity: 1 }, { status: 200 }, { otherItemId: 'items.0.id' }),
        rq('new', 'PATCH', '/cart/items/{{otherItemId}}', { quantity: 2 }, { status: 404, message: 'Không tìm thấy sản phẩm trong giỏ' }),
      ],
    },
    /* ---------------- R06 */
    {
      id: 'AT-R06-01', scope: 'R06', level: 'e2e', polarity: 'happy', title: 'Đặt hàng COD',
      when: 'Giỏ SP001×2, COD, thông tin hợp lệ', then: 'Về /orders/:id, "Chờ xác nhận", tổng 300.000 ₫',
      steps: [
        addCart('SP001', 2),
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/checkout' },
        { do: 'fill', testid: 'checkout-name', value: 'Khách AT' },
        { do: 'fill', testid: 'checkout-phone', value: '0912345678' },
        { do: 'fill', testid: 'checkout-address', value: '1 Nguyễn Huệ, Quận 1' },
        { do: 'click', testid: 'checkout-submit' },
        { do: 'expectText', testid: 'toast-success', text: 'Đặt hàng thành công' },
        { do: 'expectText', testid: 'order-status', text: 'Chờ xác nhận' },
        { do: 'expectText', testid: 'order-total', text: '300.000 ₫' },
      ],
    },
    {
      id: 'AT-R06-02', scope: 'R06', level: 'api', polarity: 'happy', title: 'Thanh toán thẻ mock, trừ kho, xóa giỏ',
      when: 'Đặt SP001×1 bằng MOCK_CARD', then: 'PAID, PENDING, 150000; stock SP001 = 9; giỏ rỗng',
      steps: [
        addCart('SP001', 1),
        rq('new', 'POST', '/orders', { shippingName: 'Khách AT', shippingPhone: '0912345678', shippingAddress: '1 Nguyễn Huệ, Quận 1', paymentMethod: 'MOCK_CARD' }, {
          status: 201, equals: { paymentStatus: 'PAID', status: 'PENDING', totalAmount: 150000 },
        }),
        rq('none', 'GET', '/products/SP001', undefined, { status: 200, equals: { stock: 9 } }),
        rq('new', 'GET', '/cart', undefined, { status: 200, equals: { totalQuantity: 0 } }),
      ],
    },
    {
      id: 'AT-R06-03', scope: 'R06', level: 'api', polarity: 'negative', title: 'Giỏ rỗng không đặt được',
      when: 'POST /orders với giỏ rỗng', then: '400 "Giỏ hàng trống"',
      steps: [rq('new', 'POST', '/orders', { shippingName: 'Khách AT', shippingPhone: '0912345678', shippingAddress: '1 Nguyễn Huệ', paymentMethod: 'COD' }, { status: 400, message: 'Giỏ hàng trống' })],
    },
    {
      id: 'AT-R06-04', scope: 'R06', level: 'api', polarity: 'negative', title: 'Số điện thoại sai',
      when: 'Phone 12345', then: '400 errors.shippingPhone',
      steps: [
        addCart('SP001', 1),
        rq('new', 'POST', '/orders', { shippingName: 'Khách AT', shippingPhone: '12345', shippingAddress: '1 Nguyễn Huệ', paymentMethod: 'COD' }, {
          status: 400, fieldError: { field: 'shippingPhone', message: 'Số điện thoại không hợp lệ' },
        }),
      ],
    },
    {
      id: 'AT-R06-05', scope: 'R06', level: 'api', polarity: 'negative', title: 'Tồn kho thiếu lúc đặt',
      when: 'Khách thêm SP004×2, admin hạ tồn kho về 1, khách đặt', then: '400 "Sản phẩm Giày sneaker trắng không đủ hàng", không tạo đơn',
      steps: [
        addCart('SP004', 2),
        rq('admin', 'PUT', '/admin/products/SP004', { name: 'Giày sneaker trắng', price: 890000, stock: 1, categoryId: 3, isActive: true }, { status: 200 }),
        rq('new', 'POST', '/orders', { shippingName: 'Khách AT', shippingPhone: '0912345678', shippingAddress: '1 Nguyễn Huệ', paymentMethod: 'COD' }, {
          status: 400, message: 'Sản phẩm Giày sneaker trắng không đủ hàng',
        }),
        rq('new', 'GET', '/orders', undefined, { status: 200, equals: { 'meta.total': 0 } }),
      ],
    },
    {
      id: 'AT-R06-06', scope: 'R06', level: 'e2e', polarity: 'negative', title: 'Giỏ rỗng mở checkout',
      when: 'Giỏ rỗng mở /checkout', then: 'Chuyển /cart',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/checkout' },
        { do: 'expectUrl', path: '/cart' },
      ],
    },
    /* ---------------- R07 */
    {
      id: 'AT-R07-01', scope: 'R07', level: 'e2e', polarity: 'negative', title: 'Chưa có đơn',
      when: 'Khách mới mở /orders', then: 'empty-state chứa "Bạn chưa có đơn hàng"',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/orders' },
        { do: 'expectContains', testid: 'empty-state', text: 'Bạn chưa có đơn hàng' },
      ],
    },
    {
      id: 'AT-R07-02', scope: 'R07', level: 'api', polarity: 'negative', title: 'Không xem được đơn người khác',
      when: 'user@demo.com GET /orders/1 (của user2)', then: '404 "Đơn hàng không tồn tại"',
      steps: [rq('customer', 'GET', '/orders/1', undefined, { status: 404, message: 'Đơn hàng không tồn tại' })],
    },
    {
      id: 'AT-R07-03', scope: 'R07', level: 'api', polarity: 'happy', title: 'Xem đơn của mình',
      when: 'user2 GET /orders', then: '1 đơn DELIVERED',
      steps: [rq('customer2', 'GET', '/orders', undefined, { status: 200, equals: { 'meta.total': 1, 'data.0.status': 'DELIVERED', 'data.0.id': 1 } })],
    },
    /* ---------------- R08 */
    {
      id: 'AT-R08-01', scope: 'R08', level: 'e2e', polarity: 'happy', title: 'Admin xác nhận đơn',
      when: 'Admin chuyển đơn mới nhất PENDING → CONFIRMED', then: 'Toast "Đã cập nhật trạng thái", đơn thành CONFIRMED',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        { do: 'login', as: 'admin' },
        { do: 'goto', path: '/admin/orders' },
        { do: 'select', testid: 'admin-order-status-select', value: 'CONFIRMED' },
        { do: 'click', testid: 'admin-order-status-save' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã cập nhật trạng thái' },
        rq('new', 'GET', '/orders/{{orderId}}', undefined, { status: 200, equals: { status: 'CONFIRMED' } }),
      ],
    },
    {
      id: 'AT-R08-02', scope: 'R08', level: 'api', polarity: 'negative', title: 'Chuyển sai luồng',
      when: 'PENDING → DELIVERED', then: '400 "Không thể chuyển trạng thái"',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        rq('admin', 'PATCH', '/admin/orders/{{orderId}}/status', { status: 'DELIVERED' }, { status: 400, message: 'Không thể chuyển trạng thái' }),
      ],
    },
    {
      id: 'AT-R08-03', scope: 'R08', level: 'api', polarity: 'happy', title: 'COD giao xong thì đã thanh toán',
      when: 'Đơn COD chuyển tới DELIVERED', then: 'paymentStatus = PAID',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        setStatus('CONFIRMED'),
        setStatus('SHIPPING'),
        rq('admin', 'PATCH', '/admin/orders/{{orderId}}/status', { status: 'DELIVERED' }, { status: 200, equals: { status: 'DELIVERED', paymentStatus: 'PAID' } }),
      ],
    },
    /* ---------------- R09 */
    {
      id: 'AT-R09-01', scope: 'R09', level: 'e2e', polarity: 'happy', title: 'Hủy đơn đang chờ',
      when: 'Hủy đơn PENDING', then: 'order-status = "Đã hủy", tồn kho SP001 hoàn về 10',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/orders/{{orderId}}' },
        { do: 'click', testid: 'order-cancel' },
        { do: 'click', testid: 'confirm-ok' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã hủy đơn hàng' },
        { do: 'expectText', testid: 'order-status', text: 'Đã hủy' },
        rq('none', 'GET', '/products/SP001', undefined, { status: 200, equals: { stock: 10 } }),
      ],
    },
    {
      id: 'AT-R09-02', scope: 'R09', level: 'api', polarity: 'negative', title: 'Không hủy đơn đã xác nhận',
      when: 'Hủy đơn CONFIRMED', then: '400 "Chỉ có thể hủy đơn đang chờ xác nhận"',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        setStatus('CONFIRMED'),
        rq('new', 'POST', '/orders/{{orderId}}/cancel', undefined, { status: 400, message: 'Chỉ có thể hủy đơn đang chờ xác nhận' }),
      ],
    },
    {
      id: 'AT-R09-03', scope: 'R09', level: 'e2e', polarity: 'negative', title: 'Đơn đã xác nhận không có nút hủy',
      when: 'Mở đơn CONFIRMED', then: 'Nhãn "Đã xác nhận", không có order-cancel',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        setStatus('CONFIRMED'),
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/orders/{{orderId}}' },
        { do: 'expectText', testid: 'order-status', text: 'Đã xác nhận' },
        { do: 'expectHidden', testid: 'order-cancel' },
      ],
    },
    /* ---------------- R10 */
    {
      id: 'AT-R10-01', scope: 'R10', level: 'api', polarity: 'happy', title: 'Sửa họ tên',
      when: 'PATCH /me fullName mới', then: '200; GET /auth/me trả họ tên mới',
      steps: [
        rq('new', 'PATCH', '/me', { fullName: 'Khách Đổi Tên' }, { status: 200, equals: { fullName: 'Khách Đổi Tên' }, absentKeys: ['passwordHash', 'password'] }),
        rq('new', 'GET', '/auth/me', undefined, { status: 200, equals: { fullName: 'Khách Đổi Tên' } }),
      ],
    },
    {
      id: 'AT-R10-02', scope: 'R10', level: 'api', polarity: 'negative', title: 'Họ tên quá ngắn',
      when: 'PATCH /me fullName "A"', then: '400 errors.fullName',
      steps: [rq('new', 'PATCH', '/me', { fullName: 'A' }, { status: 400, fieldError: { field: 'fullName', message: 'Họ tên từ 2 đến 50 ký tự' } })],
    },
    {
      id: 'AT-R10-03', scope: 'R10', level: 'api', polarity: 'happy', title: 'Đổi mật khẩu',
      when: 'Đổi Matkhau@123 → Moi@12345', then: '204; đăng nhập mật khẩu mới 200, mật khẩu cũ 401',
      steps: [
        rq('new', 'POST', '/me/password', { currentPassword: 'Matkhau@123', newPassword: 'Moi@12345', confirmPassword: 'Moi@12345' }, { status: 204 }),
        rq('none', 'POST', '/auth/login', { email: '{{new.email}}', password: 'Moi@12345' }, { status: 200 }),
        rq('none', 'POST', '/auth/login', { email: '{{new.email}}', password: 'Matkhau@123' }, { status: 401, message: 'Email hoặc mật khẩu không đúng' }),
      ],
    },
    {
      id: 'AT-R10-04', scope: 'R10', level: 'api', polarity: 'negative', title: 'Sai mật khẩu hiện tại / mật khẩu mới yếu',
      when: 'currentPassword sai; newPassword "abc"', then: '400 "Mật khẩu hiện tại không đúng"; 400 errors.newPassword',
      steps: [
        rq('new', 'POST', '/me/password', { currentPassword: 'Sai@12345', newPassword: 'Moi@12345', confirmPassword: 'Moi@12345' }, { status: 400, message: 'Mật khẩu hiện tại không đúng' }),
        rq('new', 'POST', '/me/password', { currentPassword: 'Matkhau@123', newPassword: 'abc', confirmPassword: 'abc' }, {
          status: 400, fieldError: { field: 'newPassword', message: 'Mật khẩu tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và số' },
        }),
      ],
    },
    {
      id: 'AT-R10-05', scope: 'R10', level: 'e2e', polarity: 'happy', title: 'Sửa họ tên trên giao diện',
      when: 'Mở /account, đổi họ tên, Lưu', then: 'Toast "Đã cập nhật hồ sơ", header đổi tên ngay',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/account' },
        { do: 'fill', testid: 'account-fullname', value: 'Tên Mới AT' },
        { do: 'click', testid: 'account-save' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã cập nhật hồ sơ' },
        { do: 'expectText', testid: 'header-user-name', text: 'Tên Mới AT' },
      ],
    },
    {
      id: 'AT-R10-06', scope: 'R10', level: 'e2e', polarity: 'negative', title: 'Đổi mật khẩu sai mật khẩu hiện tại',
      when: 'Nhập sai mật khẩu hiện tại', then: 'toast-error "Mật khẩu hiện tại không đúng"',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/account' },
        { do: 'fill', testid: 'pw-current', value: 'Sai@12345' },
        { do: 'fill', testid: 'pw-new', value: 'Moi@12345' },
        { do: 'fill', testid: 'pw-confirm', value: 'Moi@12345' },
        { do: 'click', testid: 'pw-submit' },
        { do: 'expectText', testid: 'toast-error', text: 'Mật khẩu hiện tại không đúng' },
      ],
    },
    /* ---------------- R11 */
    {
      id: 'AT-R11-01', scope: 'R11', level: 'api', polarity: 'happy', title: 'Địa chỉ đầu tiên là mặc định, đổi mặc định',
      when: 'Thêm 2 địa chỉ rồi đặt địa chỉ 2 mặc định', then: 'Địa chỉ 1 isDefault; sau khi đổi, phần tử đầu là địa chỉ 2 và chỉ 1 mặc định',
      steps: [
        rq('new', 'POST', '/me/addresses', addr(1), { status: 201, equals: { isDefault: true } }),
        rq('new', 'POST', '/me/addresses', addr(2), { status: 201, equals: { isDefault: false } }, { a2: 'id' }),
        rq('new', 'POST', '/me/addresses/{{a2}}/default', undefined, { status: 200, length: { '': 2 }, equals: { '0.address': '2 Lê Lợi, Quận 1', '0.isDefault': true, '1.isDefault': false } }),
        rq('new', 'PUT', '/me/addresses/{{a2}}', { ...addr(2), recipientName: 'Người nhận sửa' }, { status: 200, equals: { recipientName: 'Người nhận sửa', isDefault: true } }),
      ],
    },
    {
      id: 'AT-R11-02', scope: 'R11', level: 'api', polarity: 'negative', title: 'Số điện thoại sai',
      when: 'POST /me/addresses phone 12345', then: '400 errors.phone',
      steps: [rq('new', 'POST', '/me/addresses', { ...addr(1), phone: '12345' }, { status: 400, fieldError: { field: 'phone', message: 'Số điện thoại không hợp lệ' } })],
    },
    {
      id: 'AT-R11-03', scope: 'R11', level: 'api', polarity: 'negative', title: 'Tối đa 5 địa chỉ',
      when: 'Thêm địa chỉ thứ 6', then: '400 "Tối đa 5 địa chỉ"',
      steps: [
        ...[1, 2, 3, 4, 5].map((n) => rq('new', 'POST', '/me/addresses', addr(n), { status: 201 })),
        rq('new', 'POST', '/me/addresses', addr(6), { status: 400, message: 'Tối đa 5 địa chỉ' }),
      ],
    },
    {
      id: 'AT-R11-04', scope: 'R11', level: 'api', polarity: 'negative', title: 'Không sửa địa chỉ của người khác',
      when: 'Khách mới PUT/DELETE địa chỉ của user@demo.com', then: '404 "Địa chỉ không tồn tại"',
      steps: [
        rq('customer', 'POST', '/me/addresses', addr(7), { status: 201 }, { otherAddr: 'id' }),
        rq('new', 'PUT', '/me/addresses/{{otherAddr}}', addr(8), { status: 404, message: 'Địa chỉ không tồn tại' }),
        rq('new', 'DELETE', '/me/addresses/{{otherAddr}}', undefined, { status: 404, message: 'Địa chỉ không tồn tại' }),
      ],
    },
    {
      id: 'AT-R11-05', scope: 'R11', level: 'api', polarity: 'happy', title: 'Xóa địa chỉ mặc định',
      when: 'Có 2 địa chỉ, xóa địa chỉ mặc định', then: '204; địa chỉ còn lại thành mặc định',
      steps: [
        rq('new', 'POST', '/me/addresses', addr(1), { status: 201 }, { a1: 'id' }),
        rq('new', 'POST', '/me/addresses', addr(2), { status: 201 }),
        rq('new', 'DELETE', '/me/addresses/{{a1}}', undefined, { status: 204 }),
        rq('new', 'GET', '/me/addresses', undefined, { status: 200, length: { '': 1 }, equals: { '0.isDefault': true, '0.address': '2 Lê Lợi, Quận 1' } }),
      ],
    },
    {
      id: 'AT-R11-06', scope: 'R11', level: 'e2e', polarity: 'happy', title: 'Thêm địa chỉ trên giao diện',
      when: 'Sổ trống, thêm 1 địa chỉ', then: 'empty-state trước; sau đó 1 address-row có badge Mặc định',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/account/addresses' },
        { do: 'expectContains', testid: 'empty-state', text: 'Bạn chưa có địa chỉ nào' },
        { do: 'click', testid: 'address-new' },
        { do: 'fill', testid: 'af-name', value: 'Người Nhận UI' },
        { do: 'fill', testid: 'af-phone', value: '0987654321' },
        { do: 'fill', testid: 'af-address', value: '5 Pasteur, Quận 3' },
        { do: 'click', testid: 'af-submit' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã lưu địa chỉ' },
        { do: 'expectCount', testid: 'address-row', count: 1 },
        { do: 'expectVisible', testid: 'address-default-badge' },
      ],
    },
    {
      id: 'AT-R11-07', scope: 'R11', level: 'e2e', polarity: 'happy', title: 'Checkout tự điền địa chỉ mặc định',
      when: 'Có địa chỉ mặc định, giỏ SP001, bấm Đặt hàng ngay', then: 'Đặt thành công, đơn dùng đúng người nhận mặc định',
      steps: [
        rq('new', 'POST', '/me/addresses', { recipientName: 'Người Nhận Mặc Định', phone: '0987654321', address: '9 Hai Bà Trưng, Quận 1' }, { status: 201 }),
        addCart('SP001', 1),
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/checkout' },
        { do: 'expectVisible', testid: 'checkout-address-select' },
        { do: 'click', testid: 'checkout-submit' },
        { do: 'expectText', testid: 'toast-success', text: 'Đặt hàng thành công' },
        rq('new', 'GET', '/orders', undefined, { status: 200, equals: { 'data.0.shippingName': 'Người Nhận Mặc Định', 'data.0.shippingPhone': '0987654321' } }),
      ],
    },
    {
      id: 'AT-R11-08', scope: 'R11', level: 'e2e', polarity: 'negative', title: 'Form địa chỉ báo số điện thoại sai',
      when: 'Nhập số điện thoại 12345', then: 'af-phone-error = "Số điện thoại không hợp lệ"',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/account/addresses' },
        { do: 'click', testid: 'address-new' },
        { do: 'fill', testid: 'af-name', value: 'Người Nhận' },
        { do: 'fill', testid: 'af-phone', value: '12345' },
        { do: 'fill', testid: 'af-address', value: '5 Pasteur' },
        { do: 'click', testid: 'af-submit' },
        { do: 'expectText', testid: 'af-phone-error', text: 'Số điện thoại không hợp lệ' },
      ],
    },
    /* ---------------- R12 */
    {
      id: 'AT-R12-01', scope: 'R12', level: 'api', polarity: 'happy', title: 'Tạo, sửa, xóa danh mục trống',
      when: 'Tạo "Đồng hồ", sửa tên, xóa', then: '201 id 6; GET /categories có 6; sửa 200; xóa 204, còn 5',
      steps: [
        rq('admin', 'POST', '/admin/categories', { name: 'Đồng hồ', slug: 'dong-ho' }, { status: 201, equals: { id: 6, slug: 'dong-ho' } }, { catId: 'id' }),
        rq('none', 'GET', '/categories', undefined, { status: 200, length: { '': 6 } }),
        rq('admin', 'PUT', '/admin/categories/{{catId}}', { name: 'Đồng hồ nam', slug: 'dong-ho-nam' }, { status: 200, equals: { name: 'Đồng hồ nam' } }),
        rq('admin', 'DELETE', '/admin/categories/{{catId}}', undefined, { status: 204 }),
        rq('none', 'GET', '/categories', undefined, { status: 200, length: { '': 5 } }),
      ],
    },
    {
      id: 'AT-R12-02', scope: 'R12', level: 'api', polarity: 'negative', title: 'Trùng tên, slug sai, danh mục không tồn tại',
      when: 'Tạo "Áo"; slug "Dong Ho"; sửa id 999', then: '409; 400 errors.slug; 404',
      steps: [
        rq('admin', 'POST', '/admin/categories', { name: 'Áo', slug: 'ao-2' }, { status: 409, message: 'Tên danh mục đã tồn tại' }),
        rq('admin', 'POST', '/admin/categories', { name: 'Đồng hồ', slug: 'Dong Ho' }, { status: 400, fieldError: { field: 'slug', message: 'Slug chỉ gồm chữ thường, số và dấu gạch ngang' } }),
        rq('admin', 'PUT', '/admin/categories/999', { name: 'Không có', slug: 'khong-co' }, { status: 404, message: 'Danh mục không tồn tại' }),
      ],
    },
    {
      id: 'AT-R12-03', scope: 'R12', level: 'api', polarity: 'negative', title: 'Không xóa danh mục còn sản phẩm',
      when: 'DELETE /admin/categories/1', then: '409 "Danh mục đang có sản phẩm"',
      steps: [rq('admin', 'DELETE', '/admin/categories/1', undefined, { status: 409, message: 'Danh mục đang có sản phẩm' })],
    },
    {
      id: 'AT-R12-04', scope: 'R12', level: 'api', polarity: 'negative', title: 'Customer không quản lý được danh mục',
      when: 'CUSTOMER POST /admin/categories', then: '403',
      steps: [rq('customer', 'POST', '/admin/categories', { name: 'Hack', slug: 'hack' }, { status: 403 })],
    },
    {
      id: 'AT-R12-05', scope: 'R12', level: 'e2e', polarity: 'happy', title: 'Thêm danh mục trên giao diện',
      when: 'Admin thêm "Mỹ phẩm"', then: 'Toast "Đã lưu danh mục", 6 dòng',
      steps: [
        { do: 'login', as: 'admin' },
        { do: 'goto', path: '/admin/categories' },
        { do: 'expectCount', testid: 'admin-category-row', count: 5 },
        { do: 'click', testid: 'admin-category-new' },
        { do: 'fill', testid: 'cf-name', value: 'Mỹ phẩm' },
        { do: 'fill', testid: 'cf-slug', value: 'my-pham' },
        { do: 'click', testid: 'cf-submit' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã lưu danh mục' },
        { do: 'expectCount', testid: 'admin-category-row', count: 6 },
      ],
    },
    /* ---------------- R13 */
    {
      id: 'AT-R13-01', scope: 'R13', level: 'api', polarity: 'happy', title: 'Xem đánh giá seed',
      when: 'GET /products/SP002/reviews và /products/SP002', then: '1 đánh giá 5 sao của "Demo User 2"; ratingAvg 5, ratingCount 1',
      steps: [
        rq('none', 'GET', '/products/SP002/reviews', undefined, { status: 200, equals: { 'meta.total': 1, 'data.0.rating': 5, 'data.0.user.fullName': 'Demo User 2' }, absentKeys: ['passwordHash', 'email'] }),
        rq('none', 'GET', '/products/SP002', undefined, { status: 200, equals: { ratingAvg: 5, ratingCount: 1 } }),
      ],
    },
    {
      id: 'AT-R13-02', scope: 'R13', level: 'api', polarity: 'negative', title: 'Chưa nhận hàng không đánh giá được',
      when: 'Chưa mua; rồi có đơn nhưng mới PENDING', then: 'Cả 2 lần 403',
      steps: [
        rq('new', 'POST', '/products/SP001/reviews', { rating: 5 }, { status: 403, message: 'Bạn chỉ có thể đánh giá sản phẩm đã mua' }),
        addCart('SP001', 1),
        placeOrder('COD'),
        rq('new', 'POST', '/products/SP001/reviews', { rating: 5 }, { status: 403, message: 'Bạn chỉ có thể đánh giá sản phẩm đã mua' }),
      ],
    },
    {
      id: 'AT-R13-03', scope: 'R13', level: 'api', polarity: 'negative', title: 'Đánh giá lần 2 / số sao sai',
      when: 'user2 đánh giá lại SP002; rating 6', then: '409; 400 errors.rating',
      steps: [
        rq('customer2', 'POST', '/products/SP002/reviews', { rating: 4 }, { status: 409, message: 'Bạn đã đánh giá sản phẩm này' }),
        rq('customer2', 'POST', '/products/SP002/reviews', { rating: 6 }, { status: 400, fieldError: { field: 'rating', message: 'Số sao từ 1 đến 5' } }),
      ],
    },
    {
      id: 'AT-R13-04', scope: 'R13', level: 'api', polarity: 'happy', title: 'Đánh giá sau khi nhận hàng',
      when: 'Đơn SP001 DELIVERED rồi đánh giá 4 sao', then: '201; SP001 ratingAvg 4, ratingCount 1',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        ...deliver(),
        rq('new', 'POST', '/products/SP001/reviews', { rating: 4, comment: 'Vải tốt' }, { status: 201, equals: { rating: 4, comment: 'Vải tốt' } }),
        rq('none', 'GET', '/products/SP001', undefined, { status: 200, equals: { ratingAvg: 4, ratingCount: 1 } }),
      ],
    },
    {
      id: 'AT-R13-05', scope: 'R13', level: 'e2e', polarity: 'happy', title: 'Xem đánh giá; khách chưa đăng nhập không thấy form',
      when: 'GUEST mở /products/SP002', then: '1 review-item, product-rating chứa "1 đánh giá", không có form',
      steps: [
        { do: 'goto', path: '/products/SP002' },
        { do: 'expectCount', testid: 'review-item', count: 1 },
        { do: 'expectContains', testid: 'product-rating', text: '1 đánh giá' },
        { do: 'expectHidden', testid: 'review-form-submit' },
      ],
    },
    {
      id: 'AT-R13-06', scope: 'R13', level: 'e2e', polarity: 'happy', title: 'Gửi đánh giá trên giao diện',
      when: 'Khách đã nhận SP001, gửi 4 sao', then: 'Toast "Cảm ơn bạn đã đánh giá", 1 review-item',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        ...deliver(),
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/products/SP001' },
        { do: 'expectText', testid: 'product-rating', text: 'Chưa có đánh giá' },
        { do: 'select', testid: 'review-form-rating', value: '4' },
        { do: 'fill', testid: 'review-form-comment', value: 'Rất ưng' },
        { do: 'click', testid: 'review-form-submit' },
        { do: 'expectText', testid: 'toast-success', text: 'Cảm ơn bạn đã đánh giá' },
        { do: 'expectCount', testid: 'review-item', count: 1 },
      ],
    },
    {
      id: 'AT-R13-07', scope: 'R13', level: 'e2e', polarity: 'negative', title: 'Gửi đánh giá khi chưa mua',
      when: 'Khách mới gửi đánh giá SP009', then: 'toast-error "Bạn chỉ có thể đánh giá sản phẩm đã mua"',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/products/SP009' },
        { do: 'select', testid: 'review-form-rating', value: '5' },
        { do: 'click', testid: 'review-form-submit' },
        { do: 'expectText', testid: 'toast-error', text: 'Bạn chỉ có thể đánh giá sản phẩm đã mua' },
      ],
    },
    /* ---------------- R14 */
    {
      id: 'AT-R14-01', scope: 'R14', level: 'api', polarity: 'happy', title: 'Thêm yêu thích, không trùng, mới nhất lên đầu',
      when: 'Thêm SP001 hai lần rồi SP002', then: 'Lần 2 vẫn 1 sản phẩm; sau SP002 có 2, đầu là SP002',
      steps: [
        rq('new', 'POST', '/wishlist', { productCode: 'SP001' }, { status: 200, length: { '': 1 }, equals: { '0.code': 'SP001' } }),
        rq('new', 'POST', '/wishlist', { productCode: 'SP001' }, { status: 200, length: { '': 1 } }),
        rq('new', 'POST', '/wishlist', { productCode: 'SP002' }, { status: 200, length: { '': 2 }, equals: { '0.code': 'SP002' } }),
        rq('new', 'GET', '/wishlist', undefined, { status: 200, length: { '': 2 } }),
      ],
    },
    {
      id: 'AT-R14-02', scope: 'R14', level: 'api', polarity: 'happy', title: 'Bỏ yêu thích',
      when: 'Thêm SP001 rồi DELETE /wishlist/SP001', then: 'Danh sách rỗng',
      steps: [
        rq('new', 'POST', '/wishlist', { productCode: 'SP001' }, { status: 200 }),
        rq('new', 'DELETE', '/wishlist/SP001', undefined, { status: 200, length: { '': 0 } }),
      ],
    },
    {
      id: 'AT-R14-03', scope: 'R14', level: 'api', polarity: 'negative', title: 'Sản phẩm ẩn / chưa đăng nhập',
      when: 'Thêm SP005 (ẩn); GET /wishlist không token', then: '404 "Sản phẩm không tồn tại"; 401',
      steps: [
        rq('new', 'POST', '/wishlist', { productCode: 'SP005' }, { status: 404, message: 'Sản phẩm không tồn tại' }),
        rq('none', 'GET', '/wishlist', undefined, { status: 401 }),
      ],
    },
    {
      id: 'AT-R14-04', scope: 'R14', level: 'e2e', polarity: 'happy', title: 'Yêu thích trên giao diện',
      when: 'Bấm Yêu thích ở SP001, mở /wishlist, bỏ', then: '1 wishlist-item rồi empty-state "Danh sách yêu thích trống"',
      steps: [
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/products/SP001' },
        { do: 'click', testid: 'product-wishlist' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã thêm vào yêu thích' },
        { do: 'goto', path: '/wishlist' },
        { do: 'expectCount', testid: 'wishlist-item', count: 1 },
        { do: 'click', testid: 'wishlist-remove' },
        { do: 'expectContains', testid: 'empty-state', text: 'Danh sách yêu thích trống' },
      ],
    },
    {
      id: 'AT-R14-05', scope: 'R14', level: 'e2e', polarity: 'negative', title: 'Khách chưa đăng nhập mở /wishlist',
      when: 'GUEST mở /wishlist', then: 'Chuyển /login',
      steps: [
        { do: 'goto', path: '/wishlist' },
        { do: 'expectUrl', path: '/login' },
      ],
    },
    /* ---------------- R15 */
    {
      id: 'AT-R15-01', scope: 'R15', level: 'api', polarity: 'happy', title: 'Kiểm tra mã % (không phân biệt hoa thường)',
      when: 'Giỏ SP002×1 (320.000), mã "giam10"', then: 'discountAmount 32000, total 288000, code GIAM10',
      steps: [
        addCart('SP002', 1),
        rq('new', 'POST', '/coupons/check', { code: 'giam10' }, { status: 200, equals: { code: 'GIAM10', subtotal: 320000, discountAmount: 32000, total: 288000 } }),
      ],
    },
    {
      id: 'AT-R15-02', scope: 'R15', level: 'api', polarity: 'happy', title: 'Đặt hàng kèm mã cố định, tăng lượt dùng',
      when: 'Giỏ SP002×1, đặt với GIAM50K', then: 'Đơn discountAmount 50000, totalAmount 270000; GIAM50K usedCount 1',
      steps: [
        addCart('SP002', 1),
        rq('new', 'POST', '/orders', { ...ship, paymentMethod: 'COD', couponCode: 'GIAM50K' }, { status: 201, equals: { couponCode: 'GIAM50K', discountAmount: 50000, totalAmount: 270000 } }),
        rq('admin', 'GET', '/admin/coupons', undefined, { status: 200, length: { '': 4 }, equals: { '1.code': 'GIAM50K', '1.usedCount': 1 } }),
      ],
    },
    {
      id: 'AT-R15-03', scope: 'R15', level: 'api', polarity: 'negative', title: 'Mã không dùng được',
      when: 'Giỏ SP001×1 (150.000): GIAM10, HETHAN, KHONGCO, HETLUOT', then: 'Lần lượt: chưa đạt tối thiểu, không hợp lệ ×2, hết lượt',
      steps: [
        addCart('SP001', 1),
        rq('new', 'POST', '/coupons/check', { code: 'GIAM10' }, { status: 400, message: 'Đơn hàng chưa đạt giá trị tối thiểu' }),
        rq('new', 'POST', '/coupons/check', { code: 'HETHAN' }, { status: 400, message: 'Mã giảm giá không hợp lệ' }),
        rq('new', 'POST', '/coupons/check', { code: 'KHONGCO' }, { status: 400, message: 'Mã giảm giá không hợp lệ' }),
        rq('new', 'POST', '/coupons/check', { code: 'HETLUOT' }, { status: 400, message: 'Mã giảm giá đã hết lượt sử dụng' }),
        rq('new', 'POST', '/orders', { ...ship, paymentMethod: 'COD', couponCode: 'HETHAN' }, { status: 400, message: 'Mã giảm giá không hợp lệ' }),
      ],
    },
    {
      id: 'AT-R15-04', scope: 'R15', level: 'api', polarity: 'happy', title: 'Admin tạo và tắt mã',
      when: 'Tạo TET2027 15%, rồi tắt', then: '201; sau khi tắt, khách kiểm mã → không hợp lệ',
      steps: [
        rq('admin', 'POST', '/admin/coupons', { code: 'tet2027', type: 'PERCENT', value: 15, minOrder: 0 }, { status: 201, equals: { code: 'TET2027', usedCount: 0, isActive: true } }),
        addCart('SP002', 1),
        rq('new', 'POST', '/coupons/check', { code: 'TET2027' }, { status: 200, equals: { discountAmount: 48000 } }),
        rq('admin', 'PUT', '/admin/coupons/TET2027', { type: 'PERCENT', value: 15, minOrder: 0, isActive: false }, { status: 200, equals: { isActive: false } }),
        rq('new', 'POST', '/coupons/check', { code: 'TET2027' }, { status: 400, message: 'Mã giảm giá không hợp lệ' }),
      ],
    },
    {
      id: 'AT-R15-05', scope: 'R15', level: 'api', polarity: 'negative', title: 'Admin tạo mã sai',
      when: 'Trùng GIAM10; PERCENT 150; code "ab"; CUSTOMER gọi', then: '409; 400 errors.value; 400 errors.code; 403',
      steps: [
        rq('admin', 'POST', '/admin/coupons', { code: 'GIAM10', type: 'FIXED', value: 1000 }, { status: 409, message: 'Mã giảm giá đã tồn tại' }),
        rq('admin', 'POST', '/admin/coupons', { code: 'SIEUGIAM', type: 'PERCENT', value: 150 }, { status: 400, fieldError: { field: 'value', message: 'Giá trị phần trăm từ 1 đến 100' } }),
        rq('admin', 'POST', '/admin/coupons', { code: 'ab', type: 'FIXED', value: 1000 }, { status: 400, fieldError: { field: 'code', message: 'Mã gồm 4–20 chữ in hoa hoặc số' } }),
        rq('admin', 'PUT', '/admin/coupons/KHONGCO', { type: 'FIXED', value: 1000 }, { status: 404, message: 'Mã giảm giá không tồn tại' }),
        rq('customer', 'GET', '/admin/coupons', undefined, { status: 403 }),
      ],
    },
    {
      id: 'AT-R15-06', scope: 'R15', level: 'e2e', polarity: 'happy', title: 'Áp mã ở checkout',
      when: 'Giỏ SP002×1, nhập GIAM50K, Áp dụng, đặt hàng', then: 'checkout-discount "-50.000 ₫", tổng 270.000 ₫, đơn tổng 270.000 ₫',
      steps: [
        addCart('SP002', 1),
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/checkout' },
        { do: 'fill', testid: 'checkout-coupon', value: 'GIAM50K' },
        { do: 'click', testid: 'checkout-coupon-apply' },
        { do: 'expectText', testid: 'checkout-discount', text: '-50.000 ₫' },
        { do: 'expectText', testid: 'checkout-summary-total', text: '270.000 ₫' },
        { do: 'fill', testid: 'checkout-name', value: 'Khách AT' },
        { do: 'fill', testid: 'checkout-phone', value: '0912345678' },
        { do: 'fill', testid: 'checkout-address', value: '1 Nguyễn Huệ, Quận 1' },
        { do: 'click', testid: 'checkout-submit' },
        { do: 'expectText', testid: 'toast-success', text: 'Đặt hàng thành công' },
        { do: 'expectText', testid: 'order-total', text: '270.000 ₫' },
      ],
    },
    {
      id: 'AT-R15-07', scope: 'R15', level: 'e2e', polarity: 'negative', title: 'Mã chưa đạt tối thiểu ở checkout',
      when: 'Giỏ SP001×1, nhập GIAM10', then: 'checkout-coupon-error "Đơn hàng chưa đạt giá trị tối thiểu", tổng giữ 150.000 ₫',
      steps: [
        addCart('SP001', 1),
        { do: 'login', as: 'new' },
        { do: 'goto', path: '/checkout' },
        { do: 'fill', testid: 'checkout-coupon', value: 'GIAM10' },
        { do: 'click', testid: 'checkout-coupon-apply' },
        { do: 'expectText', testid: 'checkout-coupon-error', text: 'Đơn hàng chưa đạt giá trị tối thiểu' },
        { do: 'expectHidden', testid: 'checkout-discount' },
        { do: 'expectText', testid: 'checkout-summary-total', text: '150.000 ₫' },
      ],
    },
    {
      id: 'AT-R15-08', scope: 'R15', level: 'e2e', polarity: 'happy', title: 'Admin thêm mã trên giao diện',
      when: 'Admin thêm HE2027 FIXED 30.000', then: 'Toast "Đã lưu mã giảm giá", 5 dòng',
      steps: [
        { do: 'login', as: 'admin' },
        { do: 'goto', path: '/admin/coupons' },
        { do: 'expectCount', testid: 'admin-coupon-row', count: 4 },
        { do: 'click', testid: 'admin-coupon-new' },
        { do: 'fill', testid: 'cpf-code', value: 'HE2027' },
        { do: 'select', testid: 'cpf-type', value: 'FIXED' },
        { do: 'fill', testid: 'cpf-value', value: '30000' },
        { do: 'click', testid: 'cpf-submit' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã lưu mã giảm giá' },
        { do: 'expectCount', testid: 'admin-coupon-row', count: 5 },
      ],
    },
    /* ---------------- R16 */
    {
      id: 'AT-R16-01', scope: 'R16', level: 'api', polarity: 'happy', title: 'Số liệu từ dữ liệu seed',
      when: 'GET /admin/stats trên DB seed', then: '1 đơn, doanh thu 320000, 0 chờ, 2 khách; 6 sản phẩm sắp hết, đầu là SP003',
      steps: [rq('admin', 'GET', '/admin/stats', undefined, {
        status: 200,
        equals: { totalOrders: 1, totalRevenue: 320000, pendingOrders: 0, totalCustomers: 2, 'lowStockProducts.0.code': 'SP003', 'lowStockProducts.0.stock': 0, 'lowStockProducts.1.code': 'SP019' },
        length: { lowStockProducts: 6 },
      })],
    },
    {
      id: 'AT-R16-02', scope: 'R16', level: 'api', polarity: 'happy', title: 'Số liệu cập nhật sau đơn mới',
      when: 'Khách mới đặt SP001 bằng MOCK_CARD', then: '2 đơn, doanh thu 470000, 1 chờ, 3 khách',
      steps: [
        addCart('SP001', 1),
        placeOrder('MOCK_CARD'),
        rq('admin', 'GET', '/admin/stats', undefined, { status: 200, equals: { totalOrders: 2, totalRevenue: 470000, pendingOrders: 1, totalCustomers: 3 } }),
      ],
    },
    {
      id: 'AT-R16-03', scope: 'R16', level: 'api', polarity: 'negative', title: 'Đơn hủy không tính doanh thu; customer bị chặn',
      when: 'Đơn MOCK_CARD bị hủy; CUSTOMER gọi stats', then: 'Doanh thu không đổi; 403',
      steps: [
        rq('admin', 'GET', '/admin/stats', undefined, { status: 200 }, { revenueBefore: 'totalRevenue' }),
        addCart('SP001', 1),
        placeOrder('MOCK_CARD'),
        rq('new', 'POST', '/orders/{{orderId}}/cancel', undefined, { status: 200 }),
        rq('admin', 'GET', '/admin/stats', undefined, { status: 200, equals: { totalRevenue: '{{revenueBefore}}' } }),
        rq('customer', 'GET', '/admin/stats', undefined, { status: 403 }),
      ],
    },
    {
      id: 'AT-R16-04', scope: 'R16', level: 'e2e', polarity: 'happy', title: 'Trang tổng quan',
      when: 'Admin mở /admin/dashboard', then: 'stat-revenue "320.000 ₫", stat-total-orders "1", 6 low-stock-row',
      steps: [
        { do: 'login', as: 'admin' },
        { do: 'goto', path: '/admin/dashboard' },
        { do: 'expectText', testid: 'stat-revenue', text: '320.000 ₫' },
        { do: 'expectText', testid: 'stat-total-orders', text: '1' },
        { do: 'expectText', testid: 'stat-customers', text: '2' },
        { do: 'expectCount', testid: 'low-stock-row', count: 6 },
      ],
    },
    {
      id: 'AT-R16-05', scope: 'R16', level: 'e2e', polarity: 'negative', title: 'Customer mở trang tổng quan',
      when: 'CUSTOMER mở /admin/dashboard', then: 'Về /, toast "Bạn không có quyền truy cập"',
      steps: [
        { do: 'login', as: 'customer' },
        { do: 'goto', path: '/admin/dashboard' },
        { do: 'expectText', testid: 'toast-error', text: 'Bạn không có quyền truy cập' },
        { do: 'expectUrl', path: '/' },
      ],
    },
    /* ---------------- R17 */
    {
      id: 'AT-R17-01', scope: 'R17', level: 'api', polarity: 'happy', title: 'Danh sách, tìm và lọc người dùng',
      when: 'GET /admin/users; ?q=USER2; ?role=ADMIN', then: '4 người (gồm nhân viên), không lộ mật khẩu; 1 kết quả user2; 1 admin',
      steps: [
        rq('admin', 'GET', '/admin/users', undefined, { status: 200, equals: { 'meta.total': 4, 'data.0.email': 'admin@demo.com', 'data.0.isActive': true }, absentKeys: ['passwordHash', 'password'] }),
        rq('admin', 'GET', '/admin/users?q=USER2', undefined, { status: 200, length: { data: 1 }, equals: { 'data.0.email': 'user2@demo.com' } }),
        rq('admin', 'GET', '/admin/users?role=ADMIN', undefined, { status: 200, equals: { 'meta.total': 1 } }),
      ],
    },
    {
      id: 'AT-R17-02', scope: 'R17', level: 'api', polarity: 'happy', title: 'Khóa rồi mở khóa tài khoản',
      when: 'Admin khóa khách mới, khách gọi API và đăng nhập; mở khóa', then: '403 "Tài khoản đã bị khóa" cả 2; mở khóa xong đăng nhập 200',
      steps: [
        rq('new', 'GET', '/auth/me', undefined, { status: 200 }, { uid: 'id' }),
        rq('admin', 'PATCH', '/admin/users/{{uid}}/status', { isActive: false }, { status: 200, equals: { isActive: false } }),
        rq('new', 'GET', '/auth/me', undefined, { status: 403, message: 'Tài khoản đã bị khóa' }),
        rq('none', 'POST', '/auth/login', { email: '{{new.email}}', password: 'Matkhau@123' }, { status: 403, message: 'Tài khoản đã bị khóa' }),
        rq('admin', 'PATCH', '/admin/users/{{uid}}/status', { isActive: true }, { status: 200, equals: { isActive: true } }),
        rq('none', 'POST', '/auth/login', { email: '{{new.email}}', password: 'Matkhau@123' }, { status: 200 }),
      ],
    },
    {
      id: 'AT-R17-03', scope: 'R17', level: 'api', polarity: 'negative', title: 'Không tự khóa, id lạ, customer bị chặn',
      when: 'Admin khóa id 1 (chính mình); id 999; CUSTOMER gọi', then: '400; 404; 403',
      steps: [
        rq('admin', 'PATCH', '/admin/users/1/status', { isActive: false }, { status: 400, message: 'Không thể khóa tài khoản của chính mình' }),
        rq('admin', 'PATCH', '/admin/users/999/status', { isActive: false }, { status: 404, message: 'Người dùng không tồn tại' }),
        rq('customer', 'GET', '/admin/users', undefined, { status: 403 }),
      ],
    },
    {
      id: 'AT-R17-04', scope: 'R17', level: 'e2e', polarity: 'happy', title: 'Khóa tài khoản trên giao diện',
      when: 'Admin tìm "user2", bấm Khóa', then: 'Toast "Đã cập nhật tài khoản", nhãn "Đã khóa"; user2 đăng nhập bị 403',
      steps: [
        { do: 'login', as: 'admin' },
        { do: 'goto', path: '/admin/users' },
        { do: 'fill', testid: 'admin-user-search', value: 'user2' },
        { do: 'press', testid: 'admin-user-search', key: 'Enter' },
        { do: 'expectCount', testid: 'admin-user-row', count: 1 },
        { do: 'click', testid: 'admin-user-toggle' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã cập nhật tài khoản' },
        { do: 'expectText', testid: 'admin-user-status', text: 'Đã khóa' },
        rq('none', 'POST', '/auth/login', { email: 'user2@demo.com', password: 'User@123' }, { status: 403, message: 'Tài khoản đã bị khóa' }),
      ],
    },
    {
      id: 'AT-R17-05', scope: 'R17', level: 'e2e', polarity: 'negative', title: 'Đăng nhập tài khoản bị khóa',
      when: 'Khóa user2 rồi đăng nhập trên giao diện', then: 'login-error "Tài khoản đã bị khóa"',
      steps: [
        rq('admin', 'PATCH', '/admin/users/3/status', { isActive: false }, { status: 200 }),
        { do: 'goto', path: '/login' },
        { do: 'fill', testid: 'login-email', value: 'user2@demo.com' },
        { do: 'fill', testid: 'login-password', value: 'User@123' },
        { do: 'click', testid: 'login-submit' },
        { do: 'expectText', testid: 'login-error', text: 'Tài khoản đã bị khóa' },
      ],
    },
    /* ---------------- R18 */
    {
      id: 'AT-R18-01', scope: 'R18', level: 'api', polarity: 'happy', title: 'Lịch sử ghi theo mỗi lần đổi trạng thái',
      when: 'Đặt đơn rồi admin xác nhận', then: 'history 1 dòng PENDING → 2 dòng, dòng 2 CONFIRMED',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        rq('new', 'GET', '/orders/{{orderId}}', undefined, { status: 200, length: { history: 1 }, equals: { 'history.0.status': 'PENDING' }, truthy: ['history.0.createdAt'] }),
        setStatus('CONFIRMED'),
        rq('new', 'GET', '/orders/{{orderId}}', undefined, { status: 200, length: { history: 2 }, equals: { 'history.1.status': 'CONFIRMED' } }),
      ],
    },
    {
      id: 'AT-R18-02', scope: 'R18', level: 'api', polarity: 'happy', title: 'Hủy đơn ghi lịch sử; đơn seed có 4 dòng',
      when: 'Hủy đơn mới; user2 xem đơn 1', then: 'history.1 = CANCELLED; đơn 1 có 4 dòng, cuối DELIVERED',
      steps: [
        addCart('SP001', 1),
        placeOrder('COD'),
        rq('new', 'POST', '/orders/{{orderId}}/cancel', undefined, { status: 200, length: { history: 2 }, equals: { 'history.1.status': 'CANCELLED' } }),
        rq('customer2', 'GET', '/orders/1', undefined, { status: 200, length: { history: 4 }, equals: { 'history.3.status': 'DELIVERED' } }),
      ],
    },
    {
      id: 'AT-R18-03', scope: 'R18', level: 'api', polarity: 'negative', title: 'Không xem lịch sử đơn người khác',
      when: 'Khách mới GET /orders/1', then: '404 "Đơn hàng không tồn tại"',
      steps: [rq('new', 'GET', '/orders/1', undefined, { status: 404, message: 'Đơn hàng không tồn tại' })],
    },
    {
      id: 'AT-R18-04', scope: 'R18', level: 'e2e', polarity: 'happy', title: 'Dòng thời gian trên chi tiết đơn',
      when: 'user2 mở /orders/1', then: '4 order-history-item',
      steps: [
        { do: 'login', as: 'customer2' },
        { do: 'goto', path: '/orders/1' },
        { do: 'expectCount', testid: 'order-history-item', count: 4 },
      ],
    },
    /* ---------------- R19 */
    {
      id: 'AT-R19-01', scope: 'R19', level: 'api', polarity: 'happy', title: 'Admin xem chi tiết đơn',
      when: 'GET /admin/orders/1', then: 'user.email user2@demo.com, 1 sản phẩm Áo sơ mi xanh, 4 dòng lịch sử, không lộ mật khẩu',
      steps: [rq('admin', 'GET', '/admin/orders/1', undefined, {
        status: 200, equals: { 'user.email': 'user2@demo.com', 'items.0.productName': 'Áo sơ mi xanh' }, length: { items: 1, history: 4 }, absentKeys: ['passwordHash'],
      })],
    },
    {
      id: 'AT-R19-02', scope: 'R19', level: 'api', polarity: 'negative', title: 'Đơn không tồn tại / customer bị chặn',
      when: 'GET /admin/orders/999; CUSTOMER GET /admin/orders/1', then: '404; 403',
      steps: [
        rq('admin', 'GET', '/admin/orders/999', undefined, { status: 404, message: 'Đơn hàng không tồn tại' }),
        rq('customer', 'GET', '/admin/orders/1', undefined, { status: 403 }),
      ],
    },
    {
      id: 'AT-R19-03', scope: 'R19', level: 'e2e', polarity: 'happy', title: 'Mở chi tiết đơn từ bảng',
      when: 'Admin bấm Xem ở đơn seed', then: '/admin/orders/1, khối khách hàng chứa email, 1 dòng sản phẩm',
      steps: [
        { do: 'login', as: 'admin' },
        { do: 'goto', path: '/admin/orders' },
        { do: 'click', testid: 'admin-order-view' },
        { do: 'expectUrl', path: '/admin/orders/1' },
        { do: 'expectContains', testid: 'admin-order-detail-customer', text: 'user2@demo.com' },
        { do: 'expectCount', testid: 'admin-order-detail-item', count: 1 },
        { do: 'expectText', testid: 'admin-order-detail-total', text: '320.000 ₫' },
      ],
    },
    {
      id: 'AT-R19-04', scope: 'R19', level: 'e2e', polarity: 'negative', title: 'Mở chi tiết đơn không tồn tại',
      when: 'Admin mở /admin/orders/999', then: 'not-found "Đơn hàng không tồn tại"',
      steps: [
        { do: 'login', as: 'admin' },
        { do: 'goto', path: '/admin/orders/999' },
        { do: 'expectContains', testid: 'not-found', text: 'Đơn hàng không tồn tại' },
      ],
    },
    /* ---------------- R20 */
    {
      id: 'AT-R20-01', scope: 'R20', level: 'api', polarity: 'happy', title: 'Mua lại đơn cũ',
      when: 'user2 mua lại đơn 1', then: 'Giỏ có SP002 × 1, không có sản phẩm bị bỏ qua',
      steps: [rq('customer2', 'POST', '/orders/1/reorder', undefined, {
        status: 200, equals: { 'cart.totalQuantity': 1, 'cart.items.0.product.code': 'SP002', 'cart.subtotal': 320000 }, length: { skipped: 0 },
      })],
    },
    {
      id: 'AT-R20-02', scope: 'R20', level: 'api', polarity: 'negative', title: 'Bỏ qua sản phẩm đã ẩn',
      when: 'Đơn SP004×2, admin ẩn SP004, khách mua lại', then: 'skipped = ["SP004"], giỏ rỗng',
      steps: [
        addCart('SP004', 2),
        placeOrder('COD'),
        rq('admin', 'PUT', '/admin/products/SP004', { name: 'Giày sneaker trắng', price: 890000, stock: 1, categoryId: 3, isActive: false }, { status: 200 }),
        rq('new', 'POST', '/orders/{{orderId}}/reorder', undefined, { status: 200, equals: { 'skipped.0': 'SP004', 'cart.totalQuantity': 0 }, length: { skipped: 1 } }),
      ],
    },
    {
      id: 'AT-R20-03', scope: 'R20', level: 'api', polarity: 'negative', title: 'Không mua lại đơn người khác',
      when: 'user@demo.com mua lại đơn 1 (của user2)', then: '404 "Đơn hàng không tồn tại"',
      steps: [rq('customer', 'POST', '/orders/1/reorder', undefined, { status: 404, message: 'Đơn hàng không tồn tại' })],
    },
    {
      id: 'AT-R20-04', scope: 'R20', level: 'e2e', polarity: 'happy', title: 'Mua lại trên giao diện',
      when: 'user2 bấm "Mua lại" ở /orders/1', then: 'Toast "Đã thêm sản phẩm vào giỏ hàng", về /cart, 1 dòng',
      steps: [
        { do: 'login', as: 'customer2' },
        { do: 'goto', path: '/orders/1' },
        { do: 'click', testid: 'order-reorder' },
        { do: 'expectText', testid: 'toast-success', text: 'Đã thêm sản phẩm vào giỏ hàng' },
        { do: 'expectUrl', path: '/cart' },
        { do: 'expectCount', testid: 'cart-item', count: 1 },
      ],
    },
    /* ---------------- SEC */
    {
      id: 'AT-SEC-01', scope: 'SEC', level: 'security', polarity: 'negative', title: 'Không token không xem được đơn',
      when: 'GET /orders không token', then: '401',
      steps: [rq('none', 'GET', '/orders', undefined, { status: 401 })],
    },
    {
      id: 'AT-SEC-02', scope: 'SEC', level: 'security', polarity: 'negative', title: 'Customer không tạo được sản phẩm',
      when: 'CUSTOMER POST /admin/products', then: '403',
      steps: [rq('customer', 'POST', '/admin/products', { code: 'SP999', name: 'X', price: 1000, stock: 1, categoryId: 1 }, { status: 403 })],
    },
    {
      id: 'AT-SEC-03', scope: 'SEC', level: 'security', polarity: 'negative', title: 'Customer không xem được đơn quản trị',
      when: 'CUSTOMER GET /admin/orders', then: '403',
      steps: [rq('customer', 'GET', '/admin/orders', undefined, { status: 403 })],
    },
    {
      id: 'AT-SEC-04', scope: 'SEC', level: 'security', polarity: 'negative', title: 'Token giả',
      when: 'GET /auth/me với Bearer abc', then: '401',
      steps: [rq('invalid', 'GET', '/auth/me', undefined, { status: 401 })],
    },
    {
      id: 'AT-SEC-05', scope: 'SEC', level: 'security', polarity: 'negative', title: 'Không lộ mật khẩu',
      when: 'Gọi me, đăng ký, danh sách đơn quản trị', then: 'Không response nào có password/passwordHash',
      steps: [
        rq('customer', 'GET', '/auth/me', undefined, { status: 200, absentKeys: ['password', 'passwordHash'] }),
        rq('none', 'POST', '/auth/register', { fullName: 'Khách', email: 'at_{{uniq}}@test.com', password: 'Matkhau@123', confirmPassword: 'Matkhau@123' }, { status: 201, absentKeys: ['password', 'passwordHash'] }),
        rq('admin', 'GET', '/admin/orders', undefined, { status: 200, absentKeys: ['password', 'passwordHash'] }),
      ],
    },
    {
      id: 'AT-SEC-06', scope: 'SEC', level: 'security', polarity: 'negative', title: 'Chuỗi SQL injection',
      when: "GET /products?q=' OR 1=1--", then: '200, data rỗng',
      steps: [rq('none', 'GET', "/products?q=' OR 1=1--", undefined, { status: 200, length: { data: 0 } })],
    },
    {
      id: 'AT-SEC-07', scope: 'SEC', level: 'security', polarity: 'negative', title: 'CORS từ chối origin lạ',
      when: 'Gọi API với Origin lạ', then: 'Không cho phép origin đó',
      steps: [{ do: 'request', as: 'none', method: 'GET', path: '/products', headers: { Origin: 'http://evil.example' }, expect: { status: 200, corsRejected: 'http://evil.example' } }],
    },
    {
      id: 'AT-SEC-08', scope: 'SEC', level: 'e2e', polarity: 'negative', title: 'Customer vào trang quản trị',
      when: 'CUSTOMER mở /admin/products', then: 'Về /, toast "Bạn không có quyền truy cập"',
      steps: [
        { do: 'login', as: 'customer' },
        { do: 'goto', path: '/admin/products' },
        { do: 'expectText', testid: 'toast-error', text: 'Bạn không có quyền truy cập' },
        { do: 'expectUrl', path: '/' },
      ],
    },
  ],
};

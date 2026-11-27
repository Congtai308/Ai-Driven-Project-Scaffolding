import type { z } from 'zod';
import type { DataDesign } from '../../partials';

const img = (code: string) => `https://placehold.co/600x600?text=${code}`;

/** Sản phẩm seed: id tăng dần theo thứ tự này (reseed RESTART IDENTITY). */
const products: Array<[string, string, number, number, number, boolean]> = [
  // code, name, price, stock, categoryId, isActive
  ['SP001', 'Áo thun basic trắng', 150000, 10, 1, true],
  ['SP002', 'Áo sơ mi xanh', 320000, 5, 1, true],
  ['SP003', 'Quần jean slim', 450000, 0, 2, true],
  ['SP004', 'Giày sneaker trắng', 890000, 3, 3, true],
  ['SP005', 'Áo khoác ẩn', 600000, 7, 1, false],
  ['SP006', 'Quần kaki be', 380000, 12, 2, true],
  ['SP007', 'Quần short thể thao', 190000, 25, 2, true],
  ['SP008', 'Giày lười da nâu', 1250000, 4, 3, true],
  ['SP009', 'Giày chạy bộ xám', 1490000, 8, 3, true],
  ['SP010', 'Dép quai ngang đen', 120000, 40, 3, true],
  ['SP011', 'Thắt lưng da bò', 290000, 15, 4, true],
  ['SP012', 'Mũ lưỡi trai xanh navy', 160000, 30, 4, true],
  ['SP013', 'Kính râm gọng tròn', 350000, 9, 4, true],
  ['SP014', 'Vớ cotton combo 5 đôi', 99000, 50, 4, true],
  ['SP015', 'Ví da mini', 420000, 11, 4, true],
  ['SP016', 'Túi tote canvas', 210000, 20, 5, true],
  ['SP017', 'Balo laptop 15 inch', 790000, 6, 5, true],
  ['SP018', 'Túi đeo chéo nhỏ', 340000, 14, 5, true],
  ['SP019', 'Vali kéo 20 inch', 1990000, 2, 5, true],
  ['SP020', 'Túi xách da nữ', 1590000, 5, 5, true],
];

export const ecommerceData: z.input<typeof DataDesign> = {
  enums: [
    { name: 'Role', values: ['ADMIN', 'STAFF', 'CUSTOMER'], labels: { ADMIN: 'Quản trị viên', STAFF: 'Nhân viên', CUSTOMER: 'Khách hàng' } },
    {
      name: 'OrderStatus',
      values: ['PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'CANCELLED'],
      labels: { PENDING: 'Chờ xác nhận', CONFIRMED: 'Đã xác nhận', SHIPPING: 'Đang giao', DELIVERED: 'Đã giao', CANCELLED: 'Đã hủy' },
    },
    { name: 'PaymentMethod', values: ['COD', 'MOCK_CARD'], labels: { COD: 'Thanh toán khi nhận hàng', MOCK_CARD: 'Thẻ (mô phỏng)' } },
    { name: 'PaymentStatus', values: ['UNPAID', 'PAID'], labels: { UNPAID: 'Chưa thanh toán', PAID: 'Đã thanh toán' } },
    { name: 'CouponType', values: ['PERCENT', 'FIXED'], labels: { PERCENT: 'Giảm theo %', FIXED: 'Giảm số tiền' } },
  ],
  entities: [
    {
      name: 'User', table: 'users', description: 'Tài khoản đăng nhập',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'email', type: 'string', max: 255, unique: true, note: 'lưu chữ thường' },
        { name: 'passwordHash', type: 'string', max: 255, note: 'bcrypt 10 rounds' },
        { name: 'fullName', type: 'string', max: 50 },
        { name: 'role', type: 'enum', enum: 'Role', default: 'CUSTOMER' },
        { name: 'isActive', type: 'bool', default: true, note: 'false = bị khóa (R17)' },
      ],
    },
    {
      name: 'Address', table: 'addresses', description: 'Sổ địa chỉ (tối đa 5 / người)',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'cascade' }, index: true },
        { name: 'recipientName', type: 'string', max: 50 },
        { name: 'phone', type: 'string', max: 10, pattern: '^0\\d{9}$' },
        { name: 'address', type: 'string', max: 255 },
        { name: 'isDefault', type: 'bool', default: false, note: 'đúng 1 bản ghi true mỗi user khi sổ không rỗng' },
      ],
    },
    {
      name: 'Category', table: 'categories',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'name', type: 'string', max: 50, unique: true },
        { name: 'slug', type: 'string', max: 60, unique: true },
      ],
    },
    {
      name: 'Product', table: 'products',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'code', type: 'string', max: 10, unique: true, pattern: '^SP\\d{3}$' },
        { name: 'name', type: 'string', max: 120, index: true },
        { name: 'description', type: 'text', nullable: true },
        { name: 'price', type: 'money', min: 1, note: 'VND, > 0' },
        { name: 'stock', type: 'int', min: 0, default: 0 },
        { name: 'imageUrl', type: 'string', max: 500, nullable: true },
        { name: 'isActive', type: 'bool', default: true },
        { name: 'isFeatured', type: 'bool', default: false, note: 'nổi bật trang chủ (R24)' },
        { name: 'categoryId', type: 'ref', ref: { entity: 'Category', onDelete: 'restrict' }, index: true },
      ],
    },
    {
      name: 'CartItem', table: 'cart_items',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'cascade' } },
        { name: 'productId', type: 'ref', ref: { entity: 'Product', onDelete: 'cascade' } },
        { name: 'quantity', type: 'int', min: 1, default: 1 },
      ],
      uniques: [['userId', 'productId']],
    },
    {
      name: 'Order', table: 'orders',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'restrict' }, index: true },
        { name: 'status', type: 'enum', enum: 'OrderStatus', default: 'PENDING', index: true },
        { name: 'paymentMethod', type: 'enum', enum: 'PaymentMethod' },
        { name: 'paymentStatus', type: 'enum', enum: 'PaymentStatus', default: 'UNPAID' },
        { name: 'totalAmount', type: 'money', note: 'Σ order_items' },
        { name: 'shippingName', type: 'string', max: 50 },
        { name: 'shippingPhone', type: 'string', max: 10, pattern: '^0\\d{9}$' },
        { name: 'shippingAddress', type: 'string', max: 255 },
        { name: 'couponCode', type: 'string', max: 20, nullable: true },
        { name: 'discountAmount', type: 'money', default: 0 },
        { name: 'deliveryMethod', type: 'enum', enum: 'DeliveryMethod', default: 'PICKUP' },
        { name: 'province', type: 'string', max: 50, nullable: true, note: 'bắt buộc khi DELIVERY' },
        { name: 'shippingFee', type: 'money', default: 0, note: 'totalAmount = Σ order_items − discountAmount + shippingFee' },
      ],
    },
    {
      name: 'OrderStatusHistory', table: 'order_status_history', description: 'Mỗi lần đổi trạng thái 1 dòng (R18)',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'orderId', type: 'ref', ref: { entity: 'Order', onDelete: 'cascade' }, index: true },
        { name: 'status', type: 'enum', enum: 'OrderStatus' },
      ],
    },
    {
      name: 'OrderItem', table: 'order_items', timestamps: false,
      fields: [
        { name: 'id', type: 'id' },
        { name: 'orderId', type: 'ref', ref: { entity: 'Order', onDelete: 'cascade' } },
        { name: 'productId', type: 'ref', ref: { entity: 'Product', onDelete: 'restrict' } },
        { name: 'productName', type: 'string', max: 120, note: 'chụp tại thời điểm đặt' },
        { name: 'unitPrice', type: 'money', note: 'chụp tại thời điểm đặt' },
        { name: 'quantity', type: 'int', min: 1 },
      ],
    },
    {
      name: 'Review', table: 'reviews',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'productId', type: 'ref', ref: { entity: 'Product', onDelete: 'cascade' }, index: true },
        { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'cascade' } },
        { name: 'rating', type: 'int', min: 1, note: '1–5' },
        { name: 'comment', type: 'string', max: 500, nullable: true },
        { name: 'isHidden', type: 'bool', default: false, note: 'ẩn bởi quản trị (R41) – không tính vào danh sách và điểm trung bình' },
      ],
      uniques: [['productId', 'userId']],
    },
    {
      name: 'WishlistItem', table: 'wishlist_items',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'userId', type: 'ref', ref: { entity: 'User', onDelete: 'cascade' } },
        { name: 'productId', type: 'ref', ref: { entity: 'Product', onDelete: 'cascade' } },
      ],
      uniques: [['userId', 'productId']],
    },
    {
      name: 'Coupon', table: 'coupons',
      fields: [
        { name: 'id', type: 'id' },
        { name: 'code', type: 'string', max: 20, unique: true, pattern: '^[A-Z0-9]{4,20}$', note: 'lưu chữ in hoa' },
        { name: 'type', type: 'enum', enum: 'CouponType' },
        { name: 'value', type: 'int', min: 1, note: 'PERCENT: 1–100; FIXED: số tiền VND' },
        { name: 'minOrder', type: 'money', default: 0 },
        { name: 'maxUses', type: 'int', nullable: true, note: 'null = không giới hạn' },
        { name: 'usedCount', type: 'int', default: 0 },
        { name: 'expiresAt', type: 'datetime', nullable: true },
        { name: 'isActive', type: 'bool', default: true },
      ],
    },
  ],
  seed: {
    accounts: [
      { email: 'admin@demo.com', password: 'Admin@123', fullName: 'Demo Admin', role: 'ADMIN' },
      { email: 'user@demo.com', password: 'User@123', fullName: 'Demo User', role: 'CUSTOMER' },
      { email: 'user2@demo.com', password: 'User@123', fullName: 'Demo User 2', role: 'CUSTOMER' },
      { email: 'staff@demo.com', password: 'Staff@123', fullName: 'Demo Staff', role: 'STAFF' },
    ],
    records: [
      {
        entity: 'Category',
        rows: [
          { id: 1, name: 'Áo', slug: 'ao' },
          { id: 2, name: 'Quần', slug: 'quan' },
          { id: 3, name: 'Giày', slug: 'giay' },
          { id: 4, name: 'Phụ kiện', slug: 'phu-kien' },
          { id: 5, name: 'Túi', slug: 'tui' },
        ],
      },
      {
        entity: 'Product',
        rows: products.map(([code, name, price, stock, categoryId, isActive], i) => ({
          id: i + 1, code, name, price, stock, categoryId, isActive, imageUrl: img(code), isFeatured: ['SP001', 'SP004', 'SP009'].includes(code),
        })),
      },
      {
        entity: 'Order',
        rows: [{ id: 1, user: 'user2@demo.com', status: 'DELIVERED', paymentMethod: 'COD', paymentStatus: 'PAID', deliveryMethod: 'PICKUP', shippingFee: 0, totalAmount: 320000, shippingName: 'Demo User 2', shippingPhone: '0900000002', shippingAddress: '2 Lê Lợi, Quận 1, TP.HCM' }],
      },
      {
        entity: 'OrderItem',
        rows: [{ id: 1, orderId: 1, productCode: 'SP002', productName: 'Áo sơ mi xanh', unitPrice: 320000, quantity: 1 }],
      },
      {
        entity: 'OrderStatusHistory',
        rows: ['PENDING', 'CONFIRMED', 'SHIPPING', 'DELIVERED'].map((status, i) => ({ id: i + 1, orderId: 1, status })),
      },
      {
        entity: 'Review',
        rows: [{ id: 1, productCode: 'SP002', user: 'user2@demo.com', rating: 5, comment: 'Áo đẹp, vải mát' }],
      },
      {
        entity: 'Coupon',
        rows: [
          { id: 1, code: 'GIAM10', type: 'PERCENT', value: 10, minOrder: 200000, maxUses: null, usedCount: 0, expiresAt: null, isActive: true },
          { id: 2, code: 'GIAM50K', type: 'FIXED', value: 50000, minOrder: 300000, maxUses: 100, usedCount: 0, expiresAt: null, isActive: true },
          { id: 3, code: 'HETHAN', type: 'PERCENT', value: 20, minOrder: 0, maxUses: null, usedCount: 0, expiresAt: '2025-01-01T00:00:00Z', isActive: true },
          { id: 4, code: 'HETLUOT', type: 'FIXED', value: 20000, minOrder: 0, maxUses: 1, usedCount: 1, expiresAt: null, isActive: true },
        ],
      },
    ],
    rules: [
      'Thứ tự tạo bản ghi đúng như bảng (id bắt đầu từ 1, tăng dần) – test phụ thuộc id',
      'Insert kèm id thì phải đặt lại sequence = MAX(id) sau seed (bản ghi tạo mới tiếp theo nhận id kế tiếp, vd danh mục mới = 6)',
      'createdAt sản phẩm tăng dần theo mã (SP001 cũ nhất) – sắp xếp "mới nhất" ra SP020 trước',
      'Đơn seed của user2 không trừ tồn kho (tồn kho SP002 giữ nguyên 5)',
      'Mật khẩu băm bằng đúng hàm của AuthService',
      'Đơn seed discountAmount = 0, couponCode = null; lịch sử 4 dòng createdAt tăng dần',
      'Không seed địa chỉ, yêu thích',
    ],
  },
};

import { DataDesign } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { actorsFrom, dataMatchesDomain, domainToData, enumValue } from './data';
import { sample } from './fixtures';

describe('thiết kế dữ liệu lấy spec/domain.json làm nguồn, không thiết kế lại entity', () => {
  it('giá trị enum ASCII viết HOA, giữ nhãn tiếng Việt', () => {
    expect(enumValue('Chờ pha')).toBe('CHO_PHA');
    expect(enumValue('Đã giao (COD)')).toBe('DA_GIAO_COD');
    expect(enumValue('CUSTOMER')).toBe('CUSTOMER');
  });

  it('mỗi entity, trường của Mô hình nghiệp vụ có đúng một bản trong thiết kế dữ liệu', () => {
    const s = sample();
    s.domain.roles.push({ code: 'ROLE-BARISTA', name: 'Pha chế', kind: 'staff', description: '' });
    const { data, lifecycles } = domainToData(s.domain);
    expect(DataDesign.safeParse(data).success).toBe(true);
    expect(data.entities.map((e) => e.name)).toEqual(['User', 'Order']);

    const order = data.entities.find((e) => e.name === 'Order')!;
    // Bảng đặt theo tên thực thể của đề ("Đơn" → don), không theo tên tiếng Anh.
    expect(order.table).toBe('don');
    expect(order.fields.map((f) => f.name)).toEqual(['id', 'customerId', 'status']);
    expect(order.fields[1]).toMatchObject({ type: 'ref', ref: { entity: 'User', onDelete: 'restrict' }, index: true, nullable: false });
    // Trạng thái lấy từ vòng đời ST-ORDER, nhãn tiếng Việt giữ nguyên.
    expect(order.fields[2]).toMatchObject({ type: 'enum', enum: 'OrderStatus' });
    expect(data.enums.find((e) => e.name === 'OrderStatus')).toEqual({ name: 'OrderStatus', values: ['CHO_PHA', 'DA_XONG'], labels: { CHO_PHA: 'Chờ pha', DA_XONG: 'Đã xong' } });
    expect(lifecycles).toEqual([
      { code: 'ST-ORDER', entity: 'Order', field: 'status', enum: 'OrderStatus', module: 'orders', transitions: [{ from: 'CHO_PHA', to: 'DA_XONG', by: 'STAFF', requirement: 'R02' }] },
    ]);

    // User: trường của Mô hình nghiệp vụ + phần bắt buộc để đăng nhập; độ dài lấy từ rule.
    const user = data.entities.find((e) => e.name === 'User')!;
    expect(user.fields.map((f) => f.name)).toEqual(['id', 'email', 'passwordHash', 'fullName', 'role']);
    expect(user.fields[1]).toMatchObject({ type: 'string', max: 120, unique: true });
    // Vai trò đúng các vai trò nghiệp vụ có tài khoản, không gộp vào 4 loại cố định.
    expect(data.enums.find((e) => e.name === 'Role')!.values).toEqual(['CUSTOMER', 'STAFF', 'BARISTA']);
    expect(data.seed.accounts.map((a) => [a.role, a.email])).toEqual([
      ['CUSTOMER', 'customer@example.com'],
      ['CUSTOMER', 'customer2@example.com'],
      ['STAFF', 'staff@example.com'],
      ['BARISTA', 'barista@example.com'],
    ]);
    expect(dataMatchesDomain(s.domain, data)).toEqual([]);
  });

  it('cổng kiểm khớp bắt entity, trường thêm bớt so với Mô hình nghiệp vụ', () => {
    const s = sample();
    const { data } = domainToData(s.domain);
    const bad = structuredClone(data);
    bad.entities = bad.entities.filter((e) => e.name !== 'Order');
    bad.entities[0]!.fields.push({ name: 'nickname', type: 'string', max: 40, nullable: true, unique: false, index: false });
    bad.entities.push({ name: 'Coupon', table: 'coupons', timestamps: true, fields: [{ name: 'id', type: 'id', nullable: false, unique: false, index: false }], uniques: [] });
    expect(dataMatchesDomain(s.domain, bad)).toEqual([
      'User.nickname không có trong Mô hình nghiệp vụ (ENT-USER)',
      'ENT-ORDER (Order) có trong Mô hình nghiệp vụ nhưng thiếu trong thiết kế dữ liệu',
      'Coupon không có trong Mô hình nghiệp vụ',
    ]);
  });

  it('đúng từ điển dữ liệu SRS: enum "chỉ nhận", VARCHAR(n), giờ HH:mm, tên bảng/cột theo SRS (đề Cà Phê Mộc)', () => {
    const s = sample();
    s.domain.roles = [
      { code: 'ROLE-GUEST', name: 'Khách hàng', kind: 'guest', description: '' },
      { code: 'ROLE-STAFF', name: 'Nhân viên quầy', kind: 'staff', description: '' },
    ];
    s.domain.states = [];
    s.domain.entities = [
      {
        code: 'ENT-MENU_ITEM', name: 'Món', module: 'ordering', description: '',
        fields: [
          { name: 'maMon', label: 'Mã món', type: 'text', required: true, unique: true, rule: 'VARCHAR(20), khóa chính, không rỗng' },
          { name: 'giaS', label: 'Giá size S', type: 'money', required: true, unique: false, rule: 'DECIMAL(10,0), không âm' },
        ],
      },
      {
        code: 'ENT-ORDER', name: 'Đơn hàng', module: 'ordering', description: '',
        fields: [
          { name: 'maDon', label: 'Mã đơn', type: 'text', required: true, unique: true, rule: 'VARCHAR(20), khóa chính, hệ thống tự sinh' },
          { name: 'soDienThoai', label: 'Số điện thoại', type: 'text', required: true, unique: false, rule: 'VARCHAR(15), chỉ chữ số và dấu +' },
          { name: 'gioLay', label: 'Giờ lấy', type: 'text', required: true, unique: false, rule: 'Kiểu TIME, định dạng HH:mm' },
        ],
      },
      {
        code: 'ENT-ORDER_ITEM', name: 'Dòng đơn', module: 'ordering', description: '',
        fields: [
          { name: 'maDon', label: 'Mã đơn', type: 'ref', required: true, unique: false, rule: 'VARCHAR(20), khóa ngoại tham chiếu ENT-ORDER' },
          { name: 'maMon', label: 'Mã món', type: 'ref', required: true, unique: false, rule: 'VARCHAR(20), khóa ngoại tham chiếu ENT-MENU_ITEM' },
          { name: 'size', label: 'Size', type: 'enum', required: true, unique: false, rule: 'CHAR(1), chỉ nhận S, M, L' },
        ],
      },
      {
        code: 'ENT-ADMIN_ACCOUNT', name: 'Tài khoản quản trị', module: 'order-management', description: '',
        fields: [
          { name: 'tenDangNhap', label: 'Tên đăng nhập', type: 'text', required: true, unique: true, rule: 'Duy nhất, không rỗng' },
          { name: 'matKhauHash', label: 'Mật khẩu băm', type: 'text', required: true, unique: false, rule: 'Băm bcrypt' },
          { name: 'vaiTro', label: 'Vai trò', type: 'enum', required: true, unique: false, rule: 'Chỉ nhận ROLE-STAFF' },
        ],
      },
    ];
    const { data } = domainToData(s.domain);
    expect(DataDesign.safeParse(data).success).toBe(true);
    const ent = (n: string) => data.entities.find((e) => e.name === n)!;
    const field = (e: string, f: string) => ent(e).fields.find((x) => x.name === f)!;

    // Enum đúng S, M, L (trước đây CHAR, CHI_NHAN_S, M, L), không tự đặt mặc định khi SRS không nêu.
    expect(data.enums.find((e) => e.name === 'OrderItemSize')!.values).toEqual(['S', 'M', 'L']);
    expect(field('OrderItem', 'size').default).toBeUndefined();
    // Độ dài lấy từ VARCHAR(n); giờ HH:mm dài 5.
    expect(field('MenuItem', 'maMon').max).toBe(20);
    expect(field('Order', 'soDienThoai').max).toBe(15);
    expect(field('Order', 'gioLay').max).toBe(5);
    // Khóa ngoại theo mã như SRS (ma_don VARCHAR(20) tham chiếu Đơn hàng), không thêm cột maDonId.
    expect(field('OrderItem', 'maDon')).toMatchObject({ type: 'ref', ref: { entity: 'Order', key: 'maDon' }, column: 'ma_don' });
    // Tên bảng, tên cột đúng SRS.
    expect(data.entities.map((e) => e.table)).toEqual(['mon', 'don_hang', 'dong_don', 'tai_khoan_quan_tri']);
    expect(field('MenuItem', 'giaS').column).toBe('gia_S');
    expect(field('Order', 'soDienThoai').column).toBe('so_dien_thoai');

    // Tài khoản quản trị là entity đăng nhập: không thêm bảng User thứ hai, trường đăng nhập ánh xạ đúng cột của đề.
    expect(data.entities.map((e) => e.name)).not.toContain('User');
    const acc = ent('AdminAccount');
    expect(acc.fields.map((f) => [f.name, f.column])).toEqual([
      ['id', undefined], ['email', 'ten_dang_nhap'], ['passwordHash', 'mat_khau_hash'], ['role', 'vai_tro'], ['fullName', 'full_name'],
    ]);
    expect(field('AdminAccount', 'role')).toMatchObject({ type: 'enum', enum: 'Role' });
    expect(data.enums.map((e) => e.name)).not.toContain('AdminAccountVaiTro');
    expect(dataMatchesDomain(s.domain, data)).toEqual([]);
  });

  it('tài khoản thử nghiệm của bộ test lấy đúng từ seed theo loại vai trò', () => {
    const s = sample();
    s.domain.roles.push({ code: 'ROLE-OWNER', name: 'Chủ quán', kind: 'admin', description: '' });
    const { data } = domainToData(s.domain);
    expect(actorsFrom(data.seed.accounts, s.domain.roles)).toEqual({
      admin: { email: 'owner@example.com', password: 'Demo@123' },
      customer: { email: 'customer@example.com', password: 'Demo@123' },
      customer2: { email: 'customer2@example.com', password: 'Demo@123' },
      staff: { email: 'staff@example.com', password: 'Demo@123' },
    });
  });
});

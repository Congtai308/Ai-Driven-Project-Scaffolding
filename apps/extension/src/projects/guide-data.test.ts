import { describe, expect, it } from 'vitest';
import { capturePages, guideFeatures, missingNote, parseHdsd, stepHtml, stepTerms } from './guide-data.js';

const md = `# Hướng dẫn sử dụng

## Cài đặt
1. \`npm ci\`

## Tài khoản dùng thử

| Vai trò | Họ tên | Email | Mật khẩu |
|---|---|---|---|
| Lễ tân | Lễ tân | staff@example.com | Demo@123 |

## Chức năng

### Xem dịch vụ
1. Mở trang chủ \`/\`.
2. Xem thẻ dịch vụ.

### Đặt lịch khám
1. Bấm **Đặt lịch ngay** để cuộn tới phần đặt lịch.
2. Nhập họ tên (2 đến 60 ký tự) và số điện thoại.

### Đăng nhập lễ tân
1. Bấm **Lễ tân**, hoặc mở \`/login\`.
2. Nhập email và mật khẩu, bấm **Đăng nhập**.

### Xác nhận lịch hẹn
1. Tìm dòng **Chờ xác nhận**.
2. Bấm **Xác nhận** một lần.

Đã xác nhận là trạng thái cuối.

## Câu hỏi thường gặp
**Vì sao?** Vì thế.
`;

const bp = {
  roles: [{ id: 'GUEST', name: 'Khách', kind: 'guest' }, { id: 'STAFF', name: 'Lễ tân', kind: 'staff' }],
  pages: [
    { name: 'Đăng nhập', route: '/login', auth: 'guest', testids: [{ element: 'Nút đăng nhập' }] },
    { name: 'Trang chủ', route: '/', auth: 'public', testids: [{ element: 'Nút chính, nhãn "Đặt lịch ngay"' }] },
    { name: 'Bảng lịch hẹn', route: '/staff/appointments', auth: 'STAFF', testids: [{ element: 'Nút Xác nhận' }] },
  ],
};

describe('hướng dẫn sử dụng từ docs/HDSD.md (S2-151)', () => {
  it('đọc tài khoản dùng thử, chức năng, từng bước và câu "Xong"', () => {
    const h = parseHdsd(md);
    expect(h.accounts).toEqual([{ role: 'Lễ tân', email: 'staff@example.com', password: 'Demo@123' }]);
    expect(h.features.map((f) => f.title)).toEqual(['Xem dịch vụ', 'Đặt lịch khám', 'Đăng nhập lễ tân', 'Xác nhận lịch hẹn']);
    expect(h.features[0]!.steps).toHaveLength(2);
    expect(h.features[3]!.done).toBe('Đã xác nhận là trạng thái cuối.');
  });

  it('chức năng viết bằng gạch đầu dòng hoặc đoạn văn cũng lên hướng dẫn, không chỉ bước đánh số', () => {
    const h = parseHdsd('## Chức năng\n\nĐi thử theo thứ tự.\n\n### Hồ sơ\n- **Đăng ký** (`/register`): họ tên,\n  mật khẩu.\n- Đăng nhập (`/login`).\n\n### Kho key\n`/admin/inventory`: chọn gói, dán key.\n\n```bash\nnpm run x\n```\n\n### Trống\n');
    expect(h.features.map((f) => f.title)).toEqual(['Hồ sơ', 'Kho key']);
    expect(h.features[0]!.steps).toEqual(['**Đăng ký** (`/register`): họ tên, mật khẩu.', 'Đăng nhập (`/login`).']);
    expect(h.features[1]).toEqual({ title: 'Kho key', steps: ['`/admin/inventory`: chọn gói, dán key.'], done: '' });
  });

  it('trang chỉ một vai trò vào được thì thắng tên vai trò nằm trong tiêu đề', () => {
    const roles = [{ id: 'GUEST', name: 'Khách', kind: 'guest' }, { id: 'CUSTOMER', name: 'Khách hàng', kind: 'customer' }, { id: 'ADMIN', name: 'Quản trị', kind: 'admin' }];
    const pages = [{ name: 'Quản lý khách hàng', route: '/admin/customers', auth: 'ADMIN' }];
    expect(guideFeatures({ roles, pages }, [{ title: 'Khách hàng', steps: ['`/admin/customers`: xem.'], done: '' }])[0]!.role).toBe('Quản trị');
  });

  it('xếp từng chức năng vào đúng vai trò và trang', () => {
    const f = guideFeatures(bp, parseHdsd(md).features);
    expect(f.map((x) => x.role)).toEqual(['Khách', 'Khách', 'Lễ tân', 'Lễ tân']);
    expect(f[0]!.steps.map((s) => s.route)).toEqual(['/', '/']);
    expect(f[1]!.steps[0]!.route).toBe('/');
    expect(f[2]!.steps.map((s) => s.route)).toEqual(['/login', '/login']);
    expect(f[3]!.steps[1]!.route).toBe('/staff/appointments');
  });

  it('chữ để tìm chỗ bấm: phần in đậm, không có thì tên ô sau Nhập/Chọn', () => {
    expect(stepTerms('Bấm **Đặt lịch ngay** để cuộn.')).toEqual(['Đặt lịch ngay']);
    expect(stepTerms('Nhập họ tên (2 đến 60 ký tự).')).toEqual(['họ tên']);
    expect(stepTerms('Nhập email và mật khẩu.')).toEqual(['email']);
    expect(stepTerms('Chờ một lát.')).toEqual([]);
  });

  it('chữ trong bước được thoát ký tự, giữ in đậm và mã', () => {
    expect(stepHtml('Bấm **<Lưu>** ở `/a`')).toBe('Bấm <b>&lt;Lưu&gt;</b> ở <code>/a</code>');
  });
});

describe('chụp ảnh cho hướng dẫn (S2-151)', () => {
  const pages = ['/', '/products', '/products/:slug', '/orders', '/orders/:code/payment', '/cart'].map((route) => ({ name: `T ${route}`, route }));

  it('trang có tham số thì chụp thêm trang danh sách và trang chủ để lấy liên kết thật', () => {
    expect(capturePages(pages, ['/orders/:code/payment']).map((p) => p.route)).toEqual(['/', '/orders', '/orders/:code/payment']);
    expect(capturePages(pages, ['/cart']).map((p) => p.route)).toEqual(['/cart']);
  });

  it('thiếu ảnh trang nào thì nói tên trang, lý do và cách xử lý; đủ thì im', () => {
    const images = { '/': {} };
    expect(missingNote(pages, ['/'], images, [])).toBeNull();
    const note = missingNote(pages, ['/', '/cart'], images, [{ route: '/cart', why: 'không đăng nhập được bằng a@b.c' }])!;
    expect(note).toContain('1/2');
    expect(note).toContain('T /cart: không đăng nhập được bằng a@b.c');
    expect(note).toContain('Chạy thử');
    expect(missingNote(pages, ['/cart'], {}, [{ route: '/cart', why: 'bị chuyển sang /' }])).not.toContain('Chạy thử');
  });
});

import { describe, expect, it } from 'vitest';
import { guideFeatures, parseHdsd, stepHtml, stepTerms } from './guide-data.js';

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

import { describe, expect, it } from 'vitest';
import { deployGuide, testReport, userGuide } from './handover.js';

const bp = {
  project: { name: 'Nha <Khoa>', summary: 'Đặt lịch' },
  roles: [{ id: 'GUEST', name: 'Khách', kind: 'guest' }, { id: 'STAFF', name: 'Lễ tân', kind: 'staff' }],
  pages: [
    { name: 'Không tìm thấy', route: '*', auth: 'public', description: '', testids: [], behaviors: [], messages: [] },
    { name: 'Bảng lịch', route: '/staff/appointments', auth: 'STAFF', description: 'Xem lịch', testids: [{ element: 'Nút xác nhận' }], behaviors: [], messages: [] },
    { name: 'Trang chủ', route: '/', auth: 'public', description: 'Đặt lịch', testids: [{ element: 'Ô nhập họ tên' }], behaviors: ['Bấm nút thì cuộn xuống'], messages: [{ text: 'Giờ này đã kín', when: 'API trả 409' }] },
  ],
  seed: { accounts: [{ email: 'staff@example.com', password: 'Demo@123', role: 'STAFF' }] },
};

describe('tài liệu bàn giao (S2-150)', () => {
  it('hướng dẫn sử dụng: khách trước, nhân viên sau, có nút chuyển trang, ảnh và thao tác', () => {
    const h = userGuide(bp, { 'Trang chủ': 'data:image/png;base64,AA' });
    expect(h).toContain('Nha &lt;Khoa&gt;');
    expect(h.indexOf('Trang chủ')).toBeLessThan(h.indexOf('Bảng lịch'));
    expect(h).toContain('Nhập họ tên');
    expect(h).toContain('Bấm nút xác nhận');
    expect(h).toContain('Giờ này đã kín');
    expect(h).toContain('src="data:image/png;base64,AA"');
    expect(h).toContain('id="prev"');
    expect(h).toContain('id="next"');
    expect(h).not.toContain('Không tìm thấy');
    expect(h).toContain('staff@example.com');
  });
  it('hướng dẫn deploy: giải thích từng biến môi trường, đủ các mục', () => {
    const h = deployGuide(bp, ['DATABASE_URL', 'JWT_SECRET', 'LA_BIEN']);
    for (const t of ['Máy chủ', 'DATABASE_URL', 'LA_BIEN', 'Cơ sở dữ liệu', 'Tên miền', 'Chi phí', 'Khi gặp lỗi']) expect(h).toContain(t);
    expect(h).not.toContain('Demo@123');
  });
  it('báo cáo kiểm thử: kết luận, căn cứ, ngưỡng, kết quả', () => {
    const h = testReport('Nha Khoa', '2027-01-02T03:00:00.000Z', [{ id: 'a', name: 'G3', basis: 'mã thoát lệnh', threshold: '100%', result: '6/6', pass: true }]);
    expect(h).toContain('ĐẠT');
    expect(h).toContain('mã thoát lệnh');
    expect(h).toContain('6/6');
  });
});

describe('hướng dẫn deploy chạy được thật và ngày báo cáo đúng giờ máy (S2-150)', () => {
  it('đủ lệnh cài, build, chạy nền và cấu hình cổng vào; chặn CSDL ra Internet', () => {
    const h = deployGuide(bp, ['PORT']);
    for (const t of ['npm ci', 'npm run db:migrate', 'npm run build', 'pm2 start', 'reverse_proxy', '127.0.0.1:5432:5432']) expect(h).toContain(t);
  });
  it('ngày lập theo giờ máy, không theo UTC', () => {
    const at = new Date(2027, 0, 2, 1, 30).toISOString();
    expect(testReport('x', at, [])).toContain('2/1/2027');
  });
});

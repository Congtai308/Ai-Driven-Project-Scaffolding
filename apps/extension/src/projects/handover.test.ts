import { describe, expect, it } from 'vitest';
import { guideFeatures, parseHdsd } from './guide-data.js';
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
  it('hướng dẫn sử dụng: ô vai trò tự co giãn, bấm chức năng rồi bấm bước, hình khoanh đúng chỗ', () => {
    const hdsd = parseHdsd('## Tài khoản dùng thử\n| Vai trò | Email | Mật khẩu |\n|---|---|---|\n| Lễ tân | staff@example.com | Demo@123 |\n\n## Chức năng\n### Xác nhận lịch </script>\n1. Bấm **xác nhận**.\n\nDòng chuyển xanh.\n');
    const h = userGuide(bp, hdsd, guideFeatures(bp, hdsd.features), { '/staff/appointments': { src: 'data:image/jpeg;base64,AA', marks: { 'xác nhận': [1, 2, 3, 4] } } });
    for (const t of ['Nha &lt;Khoa&gt;', 'repeat(auto-fit,minmax(180px,1fr))', 'class="roles"', 'class="chips"', 'id="ring"', '<b>Xong:</b>', 'data:image/jpeg;base64,AA', '[1,2,3,4]', 'staff@example.com']) expect(h).toContain(t);
    // Chữ lấy từ tài liệu nằm trong khối dữ liệu của script, không được đóng thẻ script sớm.
    expect(h.match(/<\/script>/g)).toHaveLength(1);
  });
  it('hướng dẫn deploy cho người không rành: 3 bước, hai file soạn sẵn, một nút trong AIPSO, không lệnh kỹ thuật', () => {
    const h = deployGuide(bp, 'D:\\NhaKhoa');
    expect(h.match(/<button type="button" class="big( on)?"/g)).toHaveLength(3);
    expect(h.match(/<svg viewBox="0 0 160 110"/g)).toHaveLength(3);
    expect(h).toContain('D:\\NhaKhoa\\dua-len-mang\\');
    for (const t of ['Thuê VPS', 'Mua tên miền', 'Deploy lên VPS', 'cau-hinh.env', 'cai-dat.sh', 'dua-len-mang', 'Không vào được web?']) expect(h).toContain(t);
    for (const t of ['npm ', 'pm2', 'Demo@123', '.bat']) expect(h).not.toContain(t);
  });
  it('báo cáo kiểm thử: câu hỏi dễ hiểu bấm mới mở, thuật ngữ ở dòng cho hội đồng, nói rõ phần chưa kiểm', () => {
    const h = testReport('<Nha Khoa>', '2027-01-02T03:00:00.000Z', [{ id: 'g3', name: 'G3', basis: 'mã thoát lệnh', threshold: '100%', result: '6/6', pass: true }]);
    for (const t of ['Web đạt 1/1 việc', 'Web có bật lên được không?', 'Kiểm gì', 'Đạt khi nào', 'Dành cho hội đồng', 'Chưa kiểm', '&lt;Nha Khoa&gt;']) expect(h).toContain(t);
    expect(h).toContain('<details class="q" name="q">');
    expect(h).toContain('class="dot ok"');
    expect(h).not.toContain('<table');
  });
});

describe('ngày báo cáo đúng giờ máy (S2-150)', () => {
  it('ngày lập theo giờ máy, không theo UTC', () => {
    const at = new Date(2027, 0, 2, 1, 30).toISOString();
    expect(testReport('x', at, [])).toContain('2/1/2027');
  });
});

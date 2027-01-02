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
  const hdsd = parseHdsd('## Tài khoản dùng thử\n| Vai trò | Email | Mật khẩu |\n|---|---|---|\n| Lễ tân | staff@example.com | Mk / <1> |\n\n## Chức năng\n### Xác nhận lịch </script>\n1. Bấm **xác nhận**.\n\nDòng chuyển xanh.\n');
  const images = { '/staff/appointments': { src: 'data:image/jpeg;base64,AA', marks: { 'xác nhận': [1, 2, 3, 4] } } };
  const guide = () => userGuide(bp, hdsd, guideFeatures(bp, hdsd.features), images);

  it('hướng dẫn sử dụng toàn màn hình: vai trò và việc ở cột trái, ảnh có kính lúp và hai mũi tên, các bước nằm dưới ảnh', () => {
    const h = guide();
    for (const t of ['Nha &lt;Khoa&gt;', 'class="side"', 'id="prev"', 'id="next"', 'id="Z"', 'id="ring"', '<b>Xong:</b>', 'data:image/jpeg;base64,AA', '[1,2,3,4]']) expect(h).toContain(t);
    expect(h.indexOf('id="W"')).toBeLessThan(h.indexOf('id="S"'));
    // Chữ lấy từ tài liệu nằm trong khối dữ liệu của script, không được đóng thẻ script sớm.
    expect(h.match(/<\/script>/g)).toHaveLength(1);
    expect(() => new Function(h.split('<script>')[1]!.split('</script>')[0]!)).not.toThrow();
  });

  it('tài khoản dùng thử: tài khoản và mật khẩu tách riêng, mật khẩu ẩn sẵn, mỗi dòng có nút Chép', () => {
    const h = guide();
    expect(h).toContain('{"u":"staff@example.com","p":"Mk / \\u003c1>"}');
    for (const t of ['••••••••', 'Hiện hoặc ẩn mật khẩu', 'Chép tài khoản', 'Chép mật khẩu']) expect(h).toContain(t);
  });

  it('hướng dẫn deploy cho người không rành: 3 hình, việc cần làm từng bước, hai file soạn sẵn, không lệnh kỹ thuật', () => {
    const h = deployGuide(bp, 'D:\\NhaKhoa');
    expect(h.match(/<button type="button" class="tile( on)?" data-e=/g)).toHaveLength(3);
    expect(h.match(/<ol class="do" data-p=/g)).toHaveLength(3);
    expect(h.match(/<svg viewBox="0 0 160 110"/g)).toHaveLength(3);
    for (const t of ['Thuê VPS', 'Mua tên miền', 'Deploy lên VPS', 'D:\\NhaKhoa\\dua-len-mang\\', 'cau-hinh.env', 'cai-dat.sh', 'Không vào được web?']) expect(h).toContain(t);
    for (const t of ['npm ', 'pm2', 'Demo@123', '.bat']) expect(h).not.toContain(t);
  });

  it('báo cáo kiểm thử: vòng điểm, mỗi câu một thẻ hiện sẵn kết quả và tiêu chí, nói rõ phần chưa thử', () => {
    const c = (id: string, pass: boolean | null, result: string) => ({ id, name: id, basis: 'b', threshold: 't', result, pass });
    const h = testReport('<Nha Khoa>', '2027-01-02T03:00:00.000Z', [c('g3', true, '6/6'), c('now', null, 'chưa chạy'), c('ui', false, 'chưa duyệt')]);
    for (const t of ['<b>1/3</b>', '--p:33', 'Có việc chưa đạt', 'Chạy kiểm thử', 'Kiểm gì', 'Đạt khi nào', 'Dành cho hội đồng', 'Chưa kiểm', '&lt;Nha Khoa&gt;']) expect(h).toContain(t);
    expect(h.match(/<article class="qc( na| bad)?">/g)).toEqual(['<article class="qc">', '<article class="qc na">', '<article class="qc bad">']);
    expect(testReport('x', '2027-01-02T03:00:00.000Z', [c('g3', true, '6/6')])).toContain('Web dùng được');
  });
});

describe('ngày báo cáo đúng giờ máy (S2-150)', () => {
  it('ngày lập theo giờ máy, không theo UTC', () => {
    const at = new Date(2027, 0, 2, 1, 30).toISOString();
    expect(testReport('x', at, [])).toContain('2/1/2027');
  });
});

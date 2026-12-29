import type { ProjectSummary } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { domainGlyph, folderMark, renderProjects } from './projects-view.js';

const p = (over: Partial<ProjectSummary>): ProjectSummary => ({
  id: '7f1c0c0e-3f5b-4f0a-9a43-1d2f3c4b5a61', name: 'Quán Cà Phê Online', dir: 'D:\\projects\\quan-ca-phe', status: 'new',
  steps: { analyze: 'pending', design: 'pending', scaffold: 'pending', build: 'pending' }, lastRun: null, next: 'Đề xuất chức năng',
  updatedAt: '2026-12-04T01:00:00.000Z', hasBackup: false, ...over,
});
const now = new Date('2026-12-04T01:10:00.000Z');

describe('renderProjects', () => {
  it('chưa có dự án → nút Dự án mới', () => {
    const html = renderProjects([], { filter: 'all', query: '' }, now);
    expect(html).toContain('Chưa có dự án AIPSO nào trên máy');
    expect(html).toContain('data-action="new"');
  });

  it('đếm theo trạng thái ở đầu trang và trên chip lọc', () => {
    const list = [p({ status: 'paused', next: 'Chạy tiếp' }), p({ id: 'b', status: 'done', name: 'Đặt lịch' }), p({ id: 'c', status: 'new', name: 'Thư viện' })];
    const html = renderProjects(list, { filter: 'all', query: '' }, now);
    expect(html).toContain('3 dự án trên máy');
    expect(html).toMatch(/data-filter="paused"[^>]*>Tạm dừng <b>1<\/b>/);
    expect(html).toMatch(/data-filter="all"[^>]*aria-pressed="true"/);
  });

  it('lọc theo trạng thái và tìm theo tên (không phân biệt dấu, hoa thường)', () => {
    const list = [p({ name: 'Quán Cà Phê Online' }), p({ id: 'b', name: 'Đặt lịch phòng khám', status: 'paused' })];
    // Danh sách chính chỉ còn thẻ khớp lọc (cột phải "Cần bạn", "Hoạt động" vẫn tóm tắt mọi dự án).
    const cards = (h: string) => [...h.matchAll(/<article class="pcard big[^"]*"[\s\S]*?<\/article>/g)].map((m) => m[0]);
    const paused = cards(renderProjects(list, { filter: 'paused', query: '' }, now));
    expect(paused).toHaveLength(1);
    expect(paused[0]).toContain('Đặt lịch phòng khám');
    const found = cards(renderProjects(list, { filter: 'all', query: 'dat lich' }, now));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('Đặt lịch phòng khám');
  });

  it('dạng bảng, một dòng: tên, thư mục, chip trạng thái, 4 đoạn tiến độ, thời gian tương đối, nút việc tiếp và Mở thư mục', () => {
    const html = renderProjects([p({ status: 'paused', next: 'Chạy tiếp', steps: { analyze: 'done', design: 'paused', scaffold: 'pending', build: 'pending' }, lastRun: { id: 'r', status: 'paused', at: '2026-12-04T01:00:00.000Z', tokens: 26800 } })], { filter: 'all', query: '', layout: 'table' }, now);
    expect(html).toContain('D:\\projects\\quan-ca-phe');
    expect(html).toContain('Tạm dừng');
    expect(html.match(/class="seg /g)).toHaveLength(4);
    expect(html).toContain('10 phút trước');
    expect(html).toContain('26.800 token');
    expect(html).toMatch(/data-action="resume"[^>]*>(<svg[\s\S]*?<\/svg>)?Chạy tiếp/);
    expect(html).toMatch(/data-action="open"[^>]*>Mở thư mục/);
  });

  it('dừng vì còn lỗi Build chưa sửa được: nút việc tiếp là "Sửa lỗi"', () => {
    const html = renderProjects([p({ status: 'paused', pauseReason: 'fix' })], { filter: 'all', query: '', layout: 'table' }, now);
    expect(html).toMatch(/data-action="resume"[^>]*>(<svg[\s\S]*?<\/svg>)?Sửa lỗi/);
  });

  it('thư mục mất: có bản sao → Khôi phục; luôn có Tìm lại và Gỡ khỏi danh sách', () => {
    const html = renderProjects([p({ status: 'missing', steps: null, next: 'Khôi phục', hasBackup: true })], { filter: 'all', query: '' }, now);
    expect(html).toContain('data-action="restore"');
    expect(html).toContain('data-action="relocate"');
    expect(html).toContain('data-action="remove"');
    expect(html).not.toContain('data-action="open"');
  });

  it('menu …: khung dựng xong mới có "Thêm skill cho khung"', () => {
    expect(renderProjects([p({})], { filter: 'all', query: '' }, now)).not.toContain('data-action="addSkill"');
    const done = renderProjects([p({ status: 'done', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'pending' } })], { filter: 'all', query: '' }, now);
    expect(done).toMatch(/data-action="addSkill"[^>]*>Thêm skill cho khung/);
  });

  it('escape tên dự án', () => {
    expect(renderProjects([p({ name: '<img src=x>' })], { filter: 'all', query: '' }, now)).toContain('&lt;img src=x&gt;');
  });

  it('chờ bạn duyệt (M2/M3/M11): chip xanh đúng màn, liên kết mở màn duyệt (không chạy), đếm vào "Chờ bạn"', () => {
    const html = renderProjects([p({ status: 'paused', pauseReason: 'review', pauseScreen: 'M3', steps: { analyze: 'done', design: 'paused', scaffold: 'pending', build: 'pending' } })], { filter: 'all', query: '', layout: 'table' }, now);
    expect(html).toContain('Chờ bạn duyệt kiến trúc');
    expect(html).toMatch(/data-action="review"[^>]*data-review="M3"[^>]*>Duyệt kiến trúc/);
    expect(html).toMatch(/data-filter="waiting"[^>]*>Chờ bạn <b>1<\/b>/);
    expect(html).toContain('Bước 2 · Kiến trúc');
  });

  it('khung giống mockup: tiêu đề, nút Dự án mới, cột Model và 4 nút bàn giao tắt kèm lý do, dòng quy mô, tên mở thư mục', () => {
    const html = renderProjects([p({ detail: '6 module · 18 requirement' })], { filter: 'all', query: '', layout: 'table' }, now);
    expect(html).toContain('<h1>Tất cả dự án</h1>');
    expect(html).toContain('data-action="new"');
    // Tiêu đề bàn giao và 4 nút dùng chung lưới 4 ô: chữ nằm thẳng trên icon.
    expect(html).toContain('<span class="ho-grid ho-head"><span>Web</span><span>GitHub</span><span>ZIP</span><span>HDSD</span></span>');
    expect(html).toContain('Việc tiếp theo');
    expect((html.match(/<button type="button" class="ic sm" disabled title="Chưa có/g) ?? []).length).toBe(4);
    expect(html).toContain('6 module · 18 requirement');
    expect(html).toMatch(/class="name" data-action="open"/);
    expect(html).toMatch(/data-filter="web"[^>]*disabled/);
    expect(html).not.toContain('style=');
  });
  it('dạng thẻ (mặc định): 4 bước có nhãn, nguồn, cách chạy, số liệu tổng, GitHub đã đẩy bấm được; cột phải Cần bạn, Hoạt động, Theo bước; sắp xếp', () => {
    const stats = { createdAt: '2026-12-01T00:00:00.000Z', runs: 4, tokens: 1_133_884, tasksDone: 11, tasksTotal: 11, g4Passed: 4, g4Total: 4, source: { kind: 'knowledge' as const, label: 'Bán hàng <đồ uống>' }, runMode: 'auto' as const, github: 'nhom4/quan-aipso' };
    const list = [p({ status: 'done', stats, lastRun: { id: 'r', status: 'done', at: '2026-12-04T01:00:00.000Z', tokens: 5 } }), p({ id: 'b', name: 'Bé', status: 'paused', pauseReason: 'review', pauseScreen: 'M2' })];
    const html = renderProjects(list, { filter: 'all', query: '' }, now);
    expect(html.match(/<article class="pcard big"/g)).toHaveLength(2);
    expect(html).toContain('<ol class="pstep big"');
    expect(html).toContain('Bán hàng &lt;đồ uống&gt;');
    expect(html).toContain('Agent tự quyết');
    expect(html).toContain('1,1 tr');
    expect(html).toContain('11 / 11');
    expect(html).toMatch(/data-action="github" data-id="[^"]+" title="Đã đẩy: nhom4\/quan-aipso/);
    expect(html).toContain('Cần bạn xử lý');
    expect(html).toContain('Hoạt động gần đây');
    expect(html).toContain('Dự án theo bước');
    expect(html).toMatch(/data-layout="cards" aria-pressed="true"/);
    // Cần bạn trước: dự án chờ duyệt xếp trên dự án đã xong.
    const byStatus = renderProjects(list, { filter: 'all', query: '', sort: 'status' }, now);
    expect(byStatus.indexOf('<article class="pcard big" data-tone="blue"')).toBeLessThan(byStatus.indexOf('<article class="pcard big" data-tone="pos"'));
    expect(html).not.toContain('style=');
  });
});

describe('M0 thẻ lớn (bản 4)', () => {
  const stats = { createdAt: '2026-12-01T00:00:00.000Z', runs: 2, tokens: 3_400_000, tasksDone: 14, tasksTotal: 16, g4Passed: 2, g4Total: 4, source: null, runMode: 'auto' as const, github: null };
  const running = p({ status: 'running', stats, steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'running' } });
  it('thẻ đang chạy có viền nhịp thở và vạch Build sáng theo task', () => {
    const html = renderProjects([running], { filter: 'all', query: '' }, now);
    expect(html).toContain('class="pcard big fx-breath"');
    expect(html).toContain('data-w="88"');
    expect(html).toContain('14/16 task');
    expect(html).toMatch(/<span class="n">✓<\/span><b>Phân tích<\/b>/);
    expect(html).toContain('class="bignums"');
  });
  it('không chạy thì không có fx dù bước còn ghi running', () => {
    const html = renderProjects([p({ status: 'paused', pauseReason: 'user', stats, steps: { analyze: 'done', design: 'running', scaffold: 'pending', build: 'pending' } })], { filter: 'all', query: '' }, now);
    expect(html).not.toContain('fx-');
  });
  it('dừng vì máy chưa sẵn sàng: ghi "Máy chưa sẵn sàng" kèm lời nhắn, không phải "Tạm dừng" hay "chờ duyệt" (L-19)', () => {
    const html = renderProjects([p({ status: 'paused', pauseReason: 'env', pauseDetail: 'Cổng 4000 đang bận.', stats, steps: { analyze: 'done', design: 'done', scaffold: 'paused', build: 'pending' } })], { filter: 'all', query: '' }, now);
    expect(html).toContain('Máy chưa sẵn sàng');
    expect(html).toContain('Cổng 4000 đang bận.');
    expect(html).not.toContain('Tạm dừng ở bước');
  });

  it('steps null: vẫn vẽ thẻ, ghi không đọc được tiến độ', () => {
    expect(renderProjects([p({ status: 'running', steps: null })], { filter: 'all', query: '' }, now)).toContain('Không đọc được tiến độ.');
  });
  it('stats null: không có hàng 3 số', () => {
    expect(renderProjects([p({ status: 'missing', stats: null })], { filter: 'all', query: '' }, now)).not.toContain('bignums');
  });
  it('tên dài cắt một dòng, có title', () => {
    const name = 'Hệ thống quản lý chuỗi cửa hàng đồ uống nhiều chi nhánh toàn quốc phiên bản hai';
    expect(renderProjects([p({ status: 'done', name, stats })], { filter: 'all', query: '' }, now)).toMatch(/class="name ell"[^>]*title="Hệ thống quản lý chuỗi/);
  });
  it('3 số lớn: nhãn <dt> đứng trước giá trị <dd> (đúng cấu trúc dl cho trình đọc màn hình)', () => {
    const html = renderProjects([running], { filter: 'all', query: '' }, now);
    const nums = html.slice(html.indexOf('<dl class="bignums">'), html.indexOf('</dl>', html.indexOf('<dl class="bignums">')));
    for (const cell of nums.split('<div>').slice(1)) expect(cell.indexOf('<dt>')).toBeLessThan(cell.indexOf('<dd'));
  });
  describe('dạng quỹ đạo (R3)', () => {
    const a = p({ id: 'a', name: 'Quán Cà Phê Mộc', status: 'done', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'pending' } });
    const b = p({ id: 'b', name: 'Thư viện sách', status: 'paused', pauseReason: 'review', pauseScreen: 'M3', steps: { analyze: 'done', design: 'paused', scaffold: 'pending', build: 'pending' } });
    const c = p({ id: 'c', name: 'Phòng khám', status: 'running', steps: { analyze: 'running', design: 'pending', scaffold: 'pending', build: 'pending' } });
    const orbit = (sel?: string) => renderProjects([a, b, c], { filter: 'all', query: '', layout: 'orbit', selected: sel }, now);

    it('mỗi dự án một hành tinh bấm được bằng bàn phím, đúng vòng của bước đang ở; không dùng style (CSP)', () => {
      const html = orbit();
      expect(html.match(/<g class="planet[^"]*" role="button" tabindex="0" data-pselect=/g)).toHaveLength(3);
      expect(html).toContain('aria-label="Thư viện sách: Chờ bạn duyệt kiến trúc"');
      expect(html).toMatch(/data-layout="orbit" aria-pressed="true"/);
      expect(html).not.toContain('style=');
      expect(html).not.toContain('class="kband"');
    });

    it('quỹ đạo và danh sách dùng cùng icon thư mục của dự án (màu theo tên, biểu tượng lĩnh vực), không dùng avatar Agent; có góc gốc và vòng để quay, kéo', () => {
      // Biểu tượng lĩnh vực đoán từ tên (bỏ dấu); không đoán được thì là hộp. Không còn chữ viết tắt.
      expect(domainGlyph('Quán Cà Phê Mộc')).toBe(domainGlyph('quancafe'));
      expect(domainGlyph('Thư viện sách')).not.toBe(domainGlyph('Quán Cà Phê Mộc'));
      expect(domainGlyph('Phòng khám nha khoa')).toContain('M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z');
      expect(domainGlyph('xyz')).toContain('M4 8l8-4 8 4v8l-8 4-8-4z');
      expect(folderMark('Cửa hàng hoa', 40)).toMatch(/<svg class="fmark" width="40" height="34" viewBox="0 0 120 100"/);
      const html = orbit();
      expect(html).toMatch(/data-pselect="b"[^>]*data-a="-?\d+\.\d{4}" data-ri="1" transform="translate\(/);
      expect(html).not.toContain('class="pl-ini"');
      expect(html).not.toContain('agents/');
      expect(html).toContain('class="fmark"');
      const done = renderProjects([p({ id: 'd', name: 'Xong', status: 'done', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'done' } })], { filter: 'all', query: '', layout: 'orbit' }, now);
      expect(done).not.toContain('class="pl-band');
      // Cùng một màu thư mục cho một dự án ở quỹ đạo và ở danh sách.
      const color = /<path fill="(#[0-9A-F]{6})"/.exec(folderMark('Thư viện sách', 30))![1];
      const planet = html.slice(html.indexOf('data-pselect="b"'), html.indexOf('</g>', html.indexOf('data-pselect="b"')));
      expect(planet).toContain(`fill="${color}"`);
      // Quỹ đạo kiểu 1: vòng màu theo bước, nhãn số ở đỉnh, chú giải ghi dự án đang ở vòng nào.
      expect(html.match(/class="orb-pill k\d"/g)).toHaveLength(4);
      expect(html).toContain('>2 · KIẾN TRÚC</text>');
      expect(html).toMatch(/<li class="k1">[\s\S]*?Thư viện sách[\s\S]*?<b class="num">1<\/b><\/li>/);
      expect(html).toMatch(/data-pselect="b"[^>]*data-ri="1"/);
      // Xong khung, chưa build: ở vòng Khung, chưa lên vòng Build.
      expect(html).toMatch(/data-pselect="a"[^>]*data-ri="2"/);
      const building = renderProjects([p({ id: 'z', name: 'Z', status: 'running', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'running' } })], { filter: 'all', query: '', layout: 'orbit' }, now);
      expect(building).toMatch(/data-pselect="z"[^>]*data-ri="3"/);
    });

    it('mặc định chọn dự án đang chờ bạn; chọn dự án khác thì bảng chi tiết đổi theo', () => {
      expect(orbit()).toMatch(/<g class="planet k\d sel"[^>]*data-pselect="b"/);
      const html = orbit('a');
      expect(html).toMatch(/<g class="planet k\d sel"[^>]*data-pselect="a"/);
      expect(html).toMatch(/class="od-name ell" title="Quán Cà Phê Mộc"/);
      expect(html).toContain('Khung chạy được. Bấm Build đủ chức năng để ra web.');
    });

    it('danh sách gọn dưới quỹ đạo: bấm tên hoặc icon mở thư mục, việc tiếp theo; cột phải có tổng và số dự án theo vòng', () => {
      const html = orbit();
      expect(html.match(/<div class="orow/g)).toHaveLength(3);
      expect(html).toContain('<button type="button" class="name ell" data-action="open" data-id="c"');
      expect(html).toContain('<button type="button" class="fopen" data-action="open" data-id="c"');
      expect(html).toContain('data-review="M3"');
      expect(html).toContain('<h2>Trên máy này</h2>');
      expect(html).toMatch(/<i class="r0"><\/i><span class="small">Phân tích<\/span><b class="num small">1<\/b>/);
    });
  });
});


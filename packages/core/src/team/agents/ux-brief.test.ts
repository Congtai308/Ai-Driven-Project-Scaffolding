import { describe, expect, it } from 'vitest';
import { stableJson } from '../../util';
import { sample } from './fixtures';
import { uiBriefTask, buildUiBrief, pagesFromDesign, pickPages } from './ux-brief';

const topic = { name: 'Quán cà phê Mộc', uiStyle: 'am-cung' as const };

describe('pickPages (trang chính từ luồng màn hình, không AI)', () => {
  it('lấy bước dạng đường dẫn của luồng, mỗi trang gắn requirement có fe trỏ tới trang đó', () => {
    const s = sample();
    const pages = pickPages(s.acceptance, s.spec, s.domain);
    expect(pages.map((p) => [p.id, p.role, p.requirements])).toEqual([
      ['login', 'ROLE-CUSTOMER', ['R01']],
      ['menu', 'ROLE-CUSTOMER', ['R02']],
    ]);
    expect(pages[1]!.name).toBe('Đặt món tại bàn');
  });

  it('vẽ đủ mọi trang (S2-80 bỏ trần 6); luồng không có đường dẫn thì mỗi vai trò một trang theo requirement đầu', () => {
    const s = sample();
    s.acceptance.flows = [{ role: 'ROLE-CUSTOMER', steps: Array.from({ length: 9 }, (_, i) => `/trang-${'abcdefghi'[i]}`) }];
    expect(pickPages(s.acceptance, s.spec, s.domain)).toHaveLength(9);
    expect(pickPages(s.acceptance, s.spec, s.domain).every((p) => p.kind === 'page')).toBe(true);
    s.acceptance.flows = [];
    expect(pickPages(s.acceptance, s.spec, s.domain).map((p) => p.role)).toEqual(['ROLE-GUEST', 'ROLE-CUSTOMER']);
  });

  it('mã trang giữ chữ Đ viết hoa (trước đây "Đăng nhập…" thành "ang-nhap…")', () => {
    const s = sample();
    s.acceptance.flows = [];
    s.spec.requirements[0]!.title = 'Đăng nhập trang quản trị đơn hàng';
    expect(pickPages(s.acceptance, s.spec, s.domain)[0]!.id).toBe('dang-nhap-trang-quan-tri-don-hang');
  });
});

describe('buildUiBrief', () => {
  it('tên dự án nguyên văn, vai trò, dữ liệu mẫu từ entity (tiền dạng 35.000đ, enum lấy giá trị đầu)', () => {
    const s = sample();
    const b = buildUiBrief(topic, s.proposal, s.spec, s.domain, s.acceptance);
    expect(b.projectName).toBe('Quán cà phê Mộc');
    expect(b.systemType).toBe('Bán hàng');
    expect(b.roles.map((r) => r.code)).toEqual(['ROLE-GUEST', 'ROLE-CUSTOMER', 'ROLE-STAFF']);
    expect(b.sample['ENT-ORDER']).toMatchObject({ status: 'Chờ pha' });
  });

  it('đổi câu chữ requirement không đổi bản tóm tắt (không vẽ lại); thêm bước luồng thì đổi', () => {
    const s = sample();
    const before = stableJson(buildUiBrief(topic, s.proposal, s.spec, s.domain, s.acceptance));
    s.spec.requirements[1]!.description = 'Khách chọn món, chọn số lượng và gửi đơn tới quầy';
    s.spec.requirements[1]!.story = 'Viết lại câu chuyện';
    expect(stableJson(buildUiBrief(topic, s.proposal, s.spec, s.domain, s.acceptance))).toBe(before);
    s.acceptance.flows[0]!.steps.push('/don-cua-toi');
    expect(stableJson(buildUiBrief(topic, s.proposal, s.spec, s.domain, s.acceptance))).not.toBe(before);
  });
});

describe('pagesFromDesign (trang vẽ đúng thiết kế, như FRONTEND.md)', () => {
  const page = (route: string, over: Record<string, unknown> = {}) => ({ route, name: `Trang ${route}`, auth: 'public', group: 'g', requirements: ['R01'], layout: 'shop' as const, description: `Mô tả ${route}`, apis: [], testids: [{ id: 'menu-list', element: 'danh sách món' }], messages: [{ text: 'Đã gửi đơn', when: 'gửi xong' }], behaviors: ['Hết món thì ẩn nút Thêm'], ...over });

  it('vẽ cả trang chỉ gắn yêu cầu bảo mật (SEC) mà có thành phần: trang đăng nhập (L-53)', () => {
    const s = sample();
    const pages = pagesFromDesign([page('/'), page('/login', { layout: 'auth', requirements: ['SEC'] }), page('/chuyen-huong', { requirements: ['SEC'], testids: [] })], s.domain);
    expect(pages.map((p) => p.route)).toEqual(['/', '/login']);
  });

  it('lấy route, đặc tả (testid, thông báo, hành vi); vẽ cả trang chủ và đăng nhập, bỏ 404 và trang không requirement; trang nhiều requirement nhất đứng đầu', () => {
    const s = sample();
    const pages = pagesFromDesign([page('/', { requirements: [] }), page('/login', { layout: 'auth' }), page('/xac-nhan'), page('/menu', { requirements: ['R01', 'R02', 'SEC'] }), page('/quan-tri/don', { auth: 'STAFF', layout: 'admin' }), page('*')], s.domain);
    expect(pages.map((p) => [p.id, p.route, p.requirements, p.kind])).toEqual([
      ['menu', '/menu', ['R01', 'R02'], 'page'],
      ['login', '/login', ['R01'], 'page'],
      ['xac-nhan', '/xac-nhan', ['R01'], 'page'],
      ['quan-tri-don', '/quan-tri/don', ['R01'], 'app'],
    ]);
    expect(pages[0]!.spec).toContain('- menu-list: danh sách món');
    expect(pages[0]!.spec).toContain('"Đã gửi đơn" khi gửi xong');
    expect(pages[0]!.spec).toContain('Hết món thì ẩn nút Thêm');
    expect(pages[3]!.role).toBe(s.domain.roles.find((r) => r.kind === 'staff')?.code ?? s.domain.roles[0]!.code);
  });

  it('buildUiBrief có thiết kế: trang theo thiết kế, routes đủ cho điều hướng; chưa có thiết kế thì theo luồng màn hình', () => {
    const s = sample();
    const b = buildUiBrief(topic, s.proposal, s.spec, s.domain, s.acceptance, { pages: [page('/menu'), page('/login', { layout: 'auth' }), page('*')] });
    expect(b.pages.map((p) => p.route)).toEqual(['/menu', '/login']);
    expect(b.routes.map((r) => r.route)).toEqual(['/menu', '/login']);
    expect(buildUiBrief(topic, s.proposal, s.spec, s.domain, s.acceptance).pages[0]!.route).toBe('');
  });
});

describe('Vẽ thêm trang (C3, S2-79)', () => {
  const page = (route: string) => ({ route, name: `Trang ${route}`, auth: 'public', group: 'g', requirements: ['R01'], layout: 'shop' as const, description: `Mô tả ${route}`, apis: [], testids: [], messages: [], behaviors: [] });
  it('vẽ đủ mọi trang; trang vẽ thêm (dữ liệu cũ) không làm trùng', () => {
    const s = sample();
    const all = Array.from({ length: 10 }, (_, i) => page(`/trang-${'abcdefghij'[i]}`));
    expect(pagesFromDesign(all, s.domain)).toHaveLength(10);
    expect(pagesFromDesign(all, s.domain, ['/trang-i', '/khong-co'])).toHaveLength(10);
  });

  it('có trang chủ thì trang chủ là trang đại diện (vẽ ở bước chia hướng)', () => {
    const s = sample();
    const pages = pagesFromDesign([{ ...page('/menu'), requirements: ['R01', 'R02'] }, page('/')], s.domain);
    expect(pages.map((p) => p.route)).toEqual(['/', '/menu']);
    expect(pages[0]!.id).toBe('trang-chu');
  });
  it('userInput của ui-brief chỉ đổi khi có trang vẽ thêm (dự án cũ giữ mã băm)', () => {
    const topic = { name: 'Quán', uiStyle: 'am-cung' as const };
    expect(uiBriefTask(topic).userInput).toEqual(uiBriefTask(topic, []).userInput);
    expect(uiBriefTask(topic, ['/trang-8']).userInput).toMatchObject({ extraPages: ['/trang-8'] });
  });
});

describe('Vẽ đủ trang hay chỉ trang chính (S2-82, tùy chọn ở M1)', () => {
  const page = (route: string, over: Record<string, unknown> = {}) => ({ route, name: `Trang ${route}`, auth: 'public', group: 'g', requirements: ['R01'], layout: 'shop' as const, description: `Mô tả ${route}`, apis: [], testids: [], messages: [], behaviors: [], ...over });
  const admin = (route: string, reqs = ['R01']) => page(route, { auth: 'ADMIN', layout: 'admin', requirements: reqs });
  it('"main": mọi trang cho khách + tối đa 2 trang quản trị nhiều requirement nhất; "all" vẽ đủ', () => {
    const s = sample();
    const pages = [page('/'), page('/menu'), admin('/quan-tri', ['R01', 'R02']), admin('/quan-tri/don'), admin('/quan-tri/mon', ['R01', 'R02', 'R03']), admin('/quan-tri/cai-dat')];
    expect(pagesFromDesign(pages, s.domain).map((p) => p.route)).toHaveLength(6);
    expect(pagesFromDesign(pages, s.domain, [], 'main').map((p) => p.route)).toEqual(['/', '/menu', '/quan-tri', '/quan-tri/mon']);
  });
  it('userInput của ui-brief chỉ đổi khi chọn "main" (dự án cũ giữ mã băm)', () => {
    const topic = { name: 'Quán', uiStyle: 'am-cung' as const };
    expect(uiBriefTask(topic).userInput).toEqual(uiBriefTask({ ...topic, uiPages: 'all' }).userInput);
    expect(uiBriefTask({ ...topic, uiPages: 'main' }).userInput).toMatchObject({ uiPages: 'main' });
  });
});

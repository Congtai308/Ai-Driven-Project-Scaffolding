import { describe, expect, it } from 'vitest';
import { blockGates } from '../agents/ux-gates';
import { fileURLToPath } from 'node:url';
import { uxSystem } from './prompts';
import { ART } from './ui-art';
import { injectKit, stripKit, UI_KIT_CSS } from './ui-kit';

const SKILLS = fileURLToPath(new URL('../../../../../apps/extension/skills', import.meta.url));

const brief = (spec: string) => ({ pages: [{ id: 'home', spec }, { id: 'cart', spec }] }) as never;
const page = (b: never, i = 0) => (b as unknown as { pages: never[] }).pages[i]!;

describe('bộ CSS dựng sẵn', () => {
  it('chèn một lần vào đầu <head> để CSS của trang đè được', () => {
    const out = injectKit('<html><head><style>body{--k-accent:red}</style></head><body></body></html>');
    expect(out.indexOf('id="ui-kit"')).toBeLessThan(out.indexOf('--k-accent:red'));
    expect(injectKit(out)).toBe(out);
    expect(injectKit('<div></div>')).toBe('<div></div>');
  });
  it('bỏ được bộ CSS khi gửi trang cho AI', () => {
    const html = '<html><head></head><body></body></html>';
    expect(stripKit(injectKit(html))).toBe(html);
  });
  it('không định nghĩa :root (cổng 13 cấm trang đặt lại biến gốc)', () => {
    expect(UI_KIT_CSS).not.toContain(':root');
  });
});

describe('header nhiều tầng kiểu sàn (S2-130)', () => {
  it('có đủ class cho dải tiện ích, ô tìm trắng, màn đầu ba cột, khuyến mãi, tab; chỉ thêm class mới', () => {
    for (const c of ['.k-util', '.k-top.is-rich', '.k-cat', '.k-pill', '.k-home', '.k-side', '.k-stage', '.k-facts', '.k-promos', '.k-promo', '.k-tabs', '.k-deal']) expect(UI_KIT_CSS).toContain(c);
    // Trang đã vẽ được chèn lại bộ CSS khi sửa: luật cũ của thanh trên không được đổi.
    expect(UI_KIT_CSS).toContain('.k-top{position:sticky;top:0;z-index:20;background:var(--k-dark);color:#fff}');
    expect(UI_KIT_CSS).toContain('.k-search{flex:1;min-width:0;');
  });
});

describe('hình bìa dựng sẵn', () => {
  const html = (names: string[]) => `<html><head></head><body>${names.map((n) => `<div class="k-cover" data-art="${n}"></div>`).join('')}</body></html>`;
  it('chỉ chèn hình của loại trang đang dùng', () => {
    const out = injectKit(html(['food', 'food', 'house']));
    expect(out).toContain('[data-art="food"]');
    expect(out).toContain('[data-art="house"]');
    expect(out).not.toContain('[data-art="key"]');
  });
  it('tên lạ vẫn có hình mặc định; bỏ CSS rồi chèn lại thì cập nhật theo trang', () => {
    const out = injectKit(html(['khong-co']));
    expect(out).toContain('mask:var(--art,url(');
    const next = injectKit(stripKit(out).replace('khong-co', 'ticket'));
    expect(next).toContain('[data-art="ticket"]');
  });
  it('mọi hình là SVG hợp lệ, không chữ, đủ nhiều ngành', () => {
    expect(Object.keys(ART).length).toBeGreaterThanOrEqual(16);
    for (const svg of Object.values(ART)) {
      expect(svg.startsWith('<svg ') && svg.endsWith('</svg>')).toBe(true);
      expect(svg).not.toMatch(/<text/);
    }
  });
});

describe('cổng khối trang chủ', () => {
  it('bắt trang chủ thiếu khối mà đặc tả nêu', () => {
    const b = brief('Mã giảm giá đang chạy, đánh giá của khách, các bước mua hàng.');
    const errs = blockGates('<section data-block="reviews"></section>', page(b), b).join(' ');
    expect(errs).toContain('coupons');
    expect(errs).toContain('steps');
    expect(errs).not.toContain('reviews');
  });
  it('đặc tả không nêu thì không ép; trang khác không xét', () => {
    const plain = brief('Ba khối theo thứ tự: cam kết, danh mục, bán chạy.');
    expect(blockGates('', page(plain), plain)).toEqual([]);
    const b = brief('Mã giảm giá đang chạy.');
    expect(blockGates('', page(b, 1), b)).toEqual([]);
  });
});

describe('hướng dẫn bộ CSS', () => {
  it('chỉ gửi ở bước vẽ trang mới; bước dựng bộ nhận diện và bước sửa không nhận', () => {
    const sys = (step: 'page' | 'guide' | 'fix' | 'revise') => uxSystem(step, { skillsDir: SKILLS, kind: 'page', projectName: 'X', kb: '', bare: true });
    expect(sys('page')).toContain('Bộ class dựng sẵn');
    for (const s of ['guide', 'fix', 'revise'] as const) expect(sys(s)).not.toContain('Bộ class dựng sẵn');
  });
});

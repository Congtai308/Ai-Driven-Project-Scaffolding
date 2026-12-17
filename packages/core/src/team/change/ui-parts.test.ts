import { describe, expect, it } from 'vitest';
import { ensureParts, outline, partHtml, replaceParts } from './ui-parts';

const page = `<!doctype html>
<html><head><title>Tin</title><style>main > section { gap: 8px }</style></head>
<body>
<header class="top"><a href="/">Tin Tức</a></header>
<main>
  <section class="hero"><h1>Tin nổi bật</h1><p>Ba bài mới</p></section>
  <section class="list"><h2>Mới nhất</h2><ul><li>Bài 1</li><li>Bài 2</li></ul></section>
  <div class="cta"><button data-primary>Đọc tiếp</button><img src="a.png" alt=""><br></div>
</main>
<footer>© 2026</footer>
</body></html>`;

describe('Khối giao diện (data-part)', () => {
  it('ensureParts gắn mã khối tất định: header, main-1…, footer; chạy lại không đổi', () => {
    const a = ensureParts(page);
    expect(a).toContain('<header data-part="header" class="top">');
    expect(a).toContain('<section data-part="main-1" class="hero">');
    expect(a).toContain('<section data-part="main-2" class="list">');
    expect(a).toContain('<div data-part="main-3" class="cta">');
    expect(a).toContain('<footer data-part="footer">');
    expect(ensureParts(a)).toBe(a);
  });

  it('khối đã có data-part giữ nguyên tên; không có <main> thì lấy con cấp đầu của <body>', () => {
    const own = page.replace('<section class="hero">', '<section data-part="tin-noi-bat" class="hero">');
    expect(ensureParts(own)).toContain('data-part="tin-noi-bat"');
    expect(ensureParts(own)).toContain('<section data-part="main-2" class="list">');
    const flat = '<html><body><nav>x</nav><div>y</div></body></html>';
    expect(ensureParts(flat)).toBe('<html><body><nav data-part="body-1">x</nav><div data-part="body-2">y</div></body></html>');
  });

  it('outline: mã, thẻ, chữ đầu của từng khối', () => {
    const o = outline(ensureParts(page));
    expect(o.map((x) => x.id)).toEqual(['header', 'main-1', 'main-2', 'main-3', 'footer']);
    expect(o[1]).toEqual({ id: 'main-1', tag: 'section', text: 'Tin nổi bật Ba bài mới' });
  });

  it('partHtml lấy đúng HTML một khối; replaceParts chỉ thay khối đó, phần còn lại giữ nguyên từng byte', () => {
    const a = ensureParts(page);
    const old = partHtml(a, 'main-2')!;
    expect(old.startsWith('<section data-part="main-2"')).toBe(true);
    expect(old.endsWith('</section>')).toBe(true);
    const next = replaceParts(a, [{ id: 'main-2', html: '<section data-part="main-2" class="list grid"><h2>Mới nhất</h2></section>' }]);
    const at = a.indexOf(old);
    expect(next.slice(0, at)).toBe(a.slice(0, at));
    expect(next.slice(next.indexOf('</section>', at) + '</section>'.length)).toBe(a.slice(at + old.length));
    expect(next).toContain('class="list grid"');
  });

  it('replaceParts chèn khối mới sau một khối; khối không có thì báo lỗi', () => {
    const a = ensureParts(page);
    const next = replaceParts(a, [{ id: 'main-4', html: '<section data-part="main-4">Bình luận</section>', after: 'main-3' }]);
    expect(outline(next).map((x) => x.id)).toEqual(['header', 'main-1', 'main-2', 'main-3', 'main-4', 'footer']);
    expect(() => replaceParts(a, [{ id: 'khong-co', html: '<div></div>' }])).toThrow(/khong-co/);
  });
});

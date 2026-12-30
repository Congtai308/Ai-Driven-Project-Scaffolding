import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { toSource } from '../sources/index';
import { canonColors, colorize, parseSrsDesign, SRS_VARS } from './srs-design';

const SRS = `# SRS

## 9. Màn hình

| Đường dẫn | Nội dung |
|---|---|
| / | Trang chủ |

## 10. Giao diện

| Thành phần | Giá trị |
|---|---|
| Màu nền | \`#F5F6F8\` |
| Màu mặt thẻ | #ffffff |
| Màu chữ | #0c1a33 |
| Màu chữ phụ | #4a5873 |
| Màu thương hiệu | #15f |
| Màu chữ trên thương hiệu | #ffffff |
| Màu nhấn | #ffcf33 |
| Phông tiêu đề | Be Vietnam Pro |
| Bo góc | 14px |

### 10.1 Thanh trên
Hai tầng: dải tiện ích mảnh, thanh chính màu thương hiệu.

## 11. Yêu cầu phi chức năng
Trang tải dưới 2 giây.
`;

const parse = async (md: string) => parseSrsDesign([await toSource('SRS.md', Buffer.from(md))]);

describe('đọc mục Giao diện của SRS (S2-134)', () => {
  it('lấy đủ màu, phông, bo góc và nguyên văn mục, không lấn sang mục sau', async () => {
    const d = (await parse(SRS))!;
    expect(d.colors).toEqual({ ground: '#f5f6f8', surface: '#ffffff', text: '#0c1a33', muted: '#4a5873', accent: '#1155ff', accentInk: '#ffffff', highlight: '#ffcf33' });
    expect(d.font).toBe('Be Vietnam Pro');
    expect(d.radius).toBe(14);
    expect(d.guide).toContain('Hai tầng: dải tiện ích mảnh');
    expect(d.guide).not.toContain('2 giây');
    expect(d.guide).not.toContain('Trang chủ');
  });

  it('thiếu màu bắt buộc hoặc không có mục thì trả null; màu không bắt buộc được suy ra', async () => {
    expect(await parse('# SRS\n\n## 1. Giới thiệu\nWeb bán hàng.')).toBeNull();
    expect(await parse(SRS.replace('| Màu thương hiệu | #15f |\n', ''))).toBeNull();
    const d = (await parse('## Giao diện\n\n| Thành phần | Giá trị |\n|---|---|\n| Màu nền | #000000 |\n| Màu chữ | #eeeeee |\n| Màu thương hiệu | #ff0000 |\n'))!;
    expect(d.colors).toEqual({ ground: '#000000', surface: '#000000', text: '#eeeeee', muted: '#eeeeee', accent: '#ff0000', accentInk: '#ffffff', highlight: '#ff0000' });
    expect(d).toMatchObject({ font: 'Be Vietnam Pro', radius: 8 });
  });
});

describe('prompt viết SRS khớp bộ đọc (S2-134)', () => {
  it('mục Giao diện mẫu trong prompt đọc ra đủ bảy màu', async () => {
    const doc = readFileSync(join(fileURLToPath(import.meta.url), '../../../../../../docs/PROMPT-VIET-SRS.md'), 'utf8');
    const sample = /# Mẫu mục 10[^\n]*\n([\s\S]*?)\n# /.exec(doc)?.[1] ?? '';
    const d = await parse(sample);
    expect(d).not.toBeNull();
    expect(new Set(Object.values(d!.colors)).size).toBeGreaterThan(5);
    expect(sample).toContain('Màu chữ trên thương hiệu');
    expect(sample).toContain('Phông tiêu đề');
  });
});

describe('gom màu về biến để đổi màu không phải vẽ lại (S2-134)', () => {
  const base = { ground: '#f5f6f8', surface: '#ffffff', text: '#0c1a33', muted: '#4a5873', accent: '#1550ff', accentInk: '#ffffff', highlight: '#ffcf33' };
  const html = '<html><head><style>a{color:#1550FF;border-color:#1550ff22}b{background:#ffffff}</style></head><body><p style="color:#1550ff">Mã #1550ff</p><svg fill="#1550ff"></svg></body></html>';

  it('thay mã màu trong CSS bằng biến, giữ chữ hiển thị, màu trùng hai vai thì để nguyên', () => {
    const out = colorize(html, base);
    expect(out).toContain(`a{color:var(${SRS_VARS.accent});border-color:#1550ff22}`);
    expect(out).toContain('b{background:#ffffff}');
    expect(out).toContain(`<p style="color:var(${SRS_VARS.accent})">Mã #1550ff</p>`);
    expect(out).toContain(`[fill="#1550ff" i]{fill:var(${SRS_VARS.accent})}`);
    expect(out).toMatch(/<style id="srs-colors">[\s\S]*<\/style><\/head>/);
  });

  it('đổi màu chỉ viết lại khối màu; chạy lại không đổi gì; dạng chuẩn không phụ thuộc màu đang dùng', () => {
    const one = colorize(html, base);
    expect(colorize(one, base)).toBe(one);
    const green = colorize(one, base, { accent: '#00aa55' });
    expect(green).toContain(`${SRS_VARS.accent}:#00aa55`);
    expect(green.match(/id="srs-colors"/g)).toHaveLength(1);
    expect(canonColors(green, base)).toBe(canonColors(one, base));
    expect(colorize(green, base)).toBe(one);
  });

  it('file CSS dùng chung cũng đổi được; bản chưa gom và đã gom màu có cùng dạng chuẩn', () => {
    const css = colorize(':root{--a:#1550ff}', base, {}, 'css');
    expect(css).toContain(`--a:var(${SRS_VARS.accent})`);
    expect(css).toContain(`${SRS_VARS.accent}:#1550ff`);
    expect(colorize(css, base, {}, 'css')).toBe(css);
    expect(canonColors(html, base)).toBe(canonColors(colorize(html, base, { accent: '#00aa55' }), base));
    expect(canonColors(':root{--a:#1550ff}', base, 'css')).toBe(canonColors(css, base, 'css'));
  });
});

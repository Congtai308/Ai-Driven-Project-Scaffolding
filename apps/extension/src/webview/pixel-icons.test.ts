import { afterEach, describe, expect, it } from 'vitest';
import { setMediaBase } from './art.js';
import { PIXEL_ICONS, PX_FOR, px } from './pixel-icons.js';

describe('icon pixel art', () => {
  afterEach(() => setMediaBase(null));

  it('mọi icon vẽ được, không dùng style (CSP)', () => {
    for (const n of PIXEL_ICONS) {
      const h = px(n, 24);
      expect(h, n).toMatch(/^<(svg|img) class="px"/);
      expect(h, n).not.toContain('style=');
    }
  });

  it('hình vẽ bằng SVG có vòng tròn và hình bên trong, kích thước theo tham số', () => {
    const h = px('folder', 30, 'hero');
    expect(h).toContain('width="30" height="30"');
    expect(h).toContain('class="px hero"');
    expect(h.match(/<rect /g)!.length).toBeGreaterThan(150);
  });

  it('icon có ảnh dùng media/ khi có, không có thì vẽ hình thay', () => {
    expect(px('shield')).toMatch(/^<svg/);
    setMediaBase('vscode-resource:/media');
    expect(px('shield', 22)).toBe('<img class="px" src="vscode-resource:/media/skills/shield.webp" width="22" height="22" alt="" aria-hidden="true">');
    expect(px('team')).toContain('agents/orchestrator.png');
  });

  it('tên lạ trả chuỗi rỗng; bảng đổi icon nét chỉ trỏ tới icon có thật', () => {
    expect(px('khong-co')).toBe('');
    for (const v of Object.values(PX_FOR)) expect(PIXEL_ICONS).toContain(v);
  });
});

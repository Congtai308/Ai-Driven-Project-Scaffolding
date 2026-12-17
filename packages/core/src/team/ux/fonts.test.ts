import { describe, expect, it } from 'vitest';
import { fontNote, hasVietnamese, VI_FONTS, VI_SUBSTITUTE, viFont } from './fonts';

describe('font có dấu tiếng Việt (S2-80)', () => {
  it('font của taste thiếu tiếng Việt thì nhận ra (tra Fontsource 18/12/2026)', () => {
    for (const f of ['Newsreader', 'Inter', 'Be Vietnam Pro', 'Work Sans', 'Geist']) expect(hasVietnamese(f), f).toBe(true);
    for (const f of ['Switzer', 'Bebas Neue', 'DM Sans', 'Figtree', 'Clash Grotesk']) expect(hasVietnamese(f), f).toBe(false);
    expect(hasVietnamese('inter')).toBe(true);
  });

  it('mọi font thay thế đều có tiếng Việt; font lạ rơi về Be Vietnam Pro', () => {
    for (const [from, to] of Object.entries(VI_SUBSTITUTE)) {
      expect(VI_FONTS.has(to), `${from} → ${to}`).toBe(true);
      expect(VI_FONTS.has(from), from).toBe(false);
    }
    expect(viFont('Switzer')).toBe('Hanken Grotesk');
    expect(viFont('Newsreader')).toBe('Newsreader');
    expect(viFont('Font Chưa Biết')).toBe('Be Vietnam Pro');
  });

  it('ghi chú cho AI chỉ khi có font phải thay, nêu đủ cặp thay', () => {
    expect(fontNote(['Newsreader', 'Inter'])).toBe('');
    const n = fontNote(['Clash Grotesk', 'Inter', 'Clash Grotesk']);
    expect(n).toContain('Clash Grotesk → Bricolage Grotesque');
    expect(n.match(/Clash Grotesk →/g)).toHaveLength(1);
    expect(n).toMatch(/tiếng Việt/);
  });
});

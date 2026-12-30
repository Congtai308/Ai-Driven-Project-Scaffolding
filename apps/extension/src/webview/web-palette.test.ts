import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { WEB_PALETTES, WEB_PALETTE_PATTERN } from '@aipco/contracts';

const css = readFileSync(fileURLToPath(new URL('./style.css', import.meta.url)), 'utf8');
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
};

describe('bộ màu web', () => {
  it('có bốn bộ cho kể chuyện cuộn', () => {
    for (const id of ['dem-cam-xanh', 'hoang-hon', 'dien-anh', 'binh-minh']) expect(WEB_PALETTE_PATTERN.test(id), id).toBe(true);
  });

  it.each(WEB_PALETTES.map((p) => [p.id, p.colors] as const))('%s: chữ đọc rõ và có ô màu ở M1', (id, c) => {
    expect(css).toContain(`.pp-${id} {`);
    for (const [fg, bg] of [[c.text, c.ground], [c.text, c.surface], [c.muted, c.ground], [c.accentInk, c.accent]] as const) expect(ratio(fg, bg), `${fg} trên ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
});

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { kbBrief, loadKb, recommend, search, type KbDomain } from './index';

// Dữ liệu và ca kiểm của skill gốc đã đóng gói ở apps/extension/skills (Task 1); chỉ test đọc từ đó.
const UUPM = join(dirname(fileURLToPath(import.meta.url)), '../../../apps/extension/skills/ui-ux-pro-max');
const kb = loadKb(join(UUPM, 'data'));
const cases = JSON.parse(readFileSync(join(UUPM, 'fixtures/relevance-cases.json'), 'utf8')).cases as { id: string; mode: string; query: string; domain?: string }[];
const baseline = new Map((JSON.parse(readFileSync(join(UUPM, 'fixtures/relevance-baseline.json'), 'utf8')).cases as { id: string; actual: Record<string, string>[] }[]).map((c) => [c.id, c.actual]));

const DOMAINS: KbDomain[] = ['style', 'color', 'typography', 'ux', 'product'];

describe('search khớp bản Python gốc (ca kiểm relevance của ui-ux-pro-max, FR-70)', () => {
  const picked = cases.filter((c) => c.mode === 'domain' && DOMAINS.includes(c.domain as KbDomain));
  it('đủ 10 ca theo loại của 5 loại AIPSO dùng', () => expect(picked).toHaveLength(10));
  for (const c of picked) {
    it(`${c.id}: top 3 giống hệt baseline`, () => {
      const want = baseline.get(c.id)!;
      const got = search(kb, c.query, c.domain as KbDomain, 3);
      expect(got.map((row, i) => Object.fromEntries(Object.keys(want[i] ?? {}).map((k) => [k, row[k]])))).toEqual(want);
    });
  }
});

describe('recommend (bảng ánh xạ uiStyle → từ khóa tiếng Anh)', () => {
  it('quán cà phê ấm cúng: có phong cách, bảng màu, cặp font, quy tắc UX', () => {
    const r = recommend(kb, { systemType: 'Bán hàng', uiStyle: 'am-cung', keywords: ['cafe', 'coffee shop'] });
    expect(r.styles.length).toBeGreaterThan(0);
    expect(r.palettes.length).toBeGreaterThan(0);
    expect(r.fonts.length).toBeGreaterThan(0);
    expect(r.ux.length).toBeGreaterThan(0);
  });

  it('kbBrief gọn (dưới ~2k token) và có mã màu hex', () => {
    const b = kbBrief(recommend(kb, { systemType: 'Bán hàng', uiStyle: 'ban-hang' }));
    expect(b.length / 4).toBeLessThan(2000);
    expect(b).toMatch(/#[0-9a-f]{6}/i);
  });
});

import { readFileSync } from 'node:fs';
import type { ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderParts } from './result-view.js';

describe('ảnh các trang ở Tổng quan (S2-149)', () => {
  it('ảnh về thì vẽ lại cả màn Tổng quan, không chỉ màn Giao diện', () => {
    const main = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');
    const handler = /m\.type === 'ui\.shots'[^]*?\} else if/.exec(main)![0];
    expect(handler).toContain("'M4'");
    expect(handler).toContain("'M11'");
  });
});

describe('Build từng phần thu gọn sẵn (S2-149)', () => {
  const part = (p: string, passed = true) => ({ part: p, tasks: ['T01'], commit: 'abcdef1234567', rounds: 0, g4: { passed, steps: [], hdsdMissing: [] }, mode: 'sequential', branch: null, reverted: [], assumptions: [], tokensIn: 1000, tokensOut: 500 });
  const html = (...parts: ReturnType<typeof part>[]) => renderParts({ build: { request: null, parts, workers: 3 } } as unknown as ProjectView);

  it('đạt hết: một dòng tóm tắt, bấm mới mở bảng', () => {
    const h = html(part('_foundation'), part('cart'));
    expect(h).toContain('<details class="parts-all">');
    expect(h).toContain('2 phần · 2 đạt G4');
    expect(h.indexOf('<details class="parts-all">')).toBeLessThan(h.indexOf('<table'));
  });

  it('có phần trượt thì mở sẵn để thấy ngay', () => {
    expect(html(part('_foundation'), part('cart', false))).toContain('<details class="parts-all" open>');
  });
});

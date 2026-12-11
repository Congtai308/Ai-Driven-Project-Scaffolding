import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fxRun, progressBar, ringAvatar } from './fx.js';

describe('fx', () => {
  it('chỉ gắn lớp khi đang chạy', () => {
    expect(fxRun(true, 'breath', 'shim')).toBe(' fx-breath fx-shim');
    expect(fxRun(false, 'breath')).toBe('');
  });
  it('vạch tiến độ: kẹp 0–100, đầu vạch chỉ khi chạy', () => {
    expect(progressBar(140, true, 'Build 14/16')).toContain('data-w="100"');
    expect(progressBar(62.4, true, 'x')).toContain('class="head fx-pulse" data-l="62"');
    expect(progressBar(62, false, 'x')).not.toContain('head');
    expect(progressBar(-3, false, 'x')).toContain('data-w="0"');
  });
  it('vòng xoay quanh ảnh chỉ khi chạy', () => {
    expect(ringAvatar('build', 28, true)).toMatch(/^<span class="ring fx-ring">/);
    expect(ringAvatar('build', 28, false)).not.toContain('fx-ring');
  });
  it('mọi animation fx nằm trong prefers-reduced-motion: no-preference', () => {
    const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
    const block = css.slice(css.indexOf('/* fx:start */'), css.indexOf('/* fx:end */'));
    expect(block).toContain('@media (prefers-reduced-motion: no-preference)');
    const outside = css.replace(block, '');
    expect(outside).not.toMatch(/\.fx-[a-z]+[^{]*\{[^}]*animation:/);
  });
  it('style.css cân ngoặc: thiếu ")" làm trình duyệt bỏ qua cả quy tắc sau', () => {
    const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    css.split('}').forEach((rule, i) => {
      const open = (rule.match(/\(/g) ?? []).length;
      const close = (rule.match(/\)/g) ?? []).length;
      expect(close, `khối thứ ${i + 1}: ${rule.trim().slice(0, 80)}`).toBe(open);
    });
  });
});

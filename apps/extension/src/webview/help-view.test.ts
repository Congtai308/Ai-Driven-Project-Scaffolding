import { describe, expect, it } from 'vitest';
import { renderHelp } from './help-view.js';

describe('Trợ giúp (M13, S2-160)', () => {
  const h = renderHelp();
  it('năm bước cài đặt theo thứ tự, có nút mở Kiểm tra môi trường và Dự án mới', () => {
    const at = ['Cài AIPSO vào', 'Cài 3 công cụ', 'Cài Docker Desktop', 'Đăng nhập Claude', 'Kiểm tra lại'].map((t) => h.indexOf(t));
    expect(at.every((x) => x >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(h).toContain('data-screen="M9"');
    expect(h).toContain('data-screen="M1"');
    expect(h).toContain('Install from VSIX');
  });
  it('yêu cầu máy là năm thẻ có hình', () => {
    const need = h.slice(h.indexOf('<ul class="hp-need">'), h.indexOf('<ol class="hp-steps">'));
    expect(need.match(/<li>/g)).toHaveLength(5);
    expect(need.match(/class="px/g)).toHaveLength(5);
  });
  it('phần sau khi cài gập sẵn; không style inline, không tải gì ngoài mạng', () => {
    expect(h.match(/<details class="sc-fold">/g)).toHaveLength(3);
    expect(h).not.toMatch(/style=|<script|src="http/);
  });
});

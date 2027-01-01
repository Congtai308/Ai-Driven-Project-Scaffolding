import { describe, expect, it } from 'vitest';
import { addAdvice, dropAdvice } from './advice-pick.js';

describe('đưa gợi ý vào ô yêu cầu (S2-148)', () => {
  it('nối xuống dòng mới, không đưa trùng, bỏ được mà giữ chữ người dùng gõ', () => {
    const two = addAdvice(addAdvice('Tôi tự gõ', 'Thêm A'), 'Thêm B');
    expect(two).toBe('Tôi tự gõ\nThêm A\nThêm B');
    expect(addAdvice(two, 'Thêm A')).toBe(two);
    expect(dropAdvice(two, 'Thêm A')).toBe('Tôi tự gõ\nThêm B');
    expect(dropAdvice('Thêm A', 'Thêm A')).toBe('');
  });
});

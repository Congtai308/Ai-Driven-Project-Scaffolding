import { describe, expect, it } from 'vitest';
import { explainError, renderError } from './explain.js';

describe('lỗi dễ hiểu (S2-150)', () => {
  it.each([
    ['Error: Claude usage limit reached, resets 3am', 'Hết hạn mức', 'run.resume'],
    ['Cannot connect to the Docker daemon', 'Docker', 'M9'],
    ['listen EADDRINUSE: address already in use :::4000', 'Cổng', 'run.resume'],
    ['API Error: 401 authentication_error, please run /login', 'đăng nhập', 'M9'],
    ['ENOSPC: no space left on device', 'Ổ đĩa', 'run.resume'],
    ['fetch failed: ETIMEDOUT', 'mạng', 'run.resume'],
    ['G4 không đạt: typecheck', 'kiểm tra', 'run.resume'],
    ['something odd', 'dừng giữa chừng', 'run.resume'],
  ])('%s', (raw, what, action) => {
    const e = explainError(raw);
    expect(e.what).toContain(what);
    expect(e.impact.length).toBeGreaterThan(10);
    expect(JSON.stringify(e.fix)).toContain(action);
  });
  it('một thanh gọn: lỗi gì, ảnh hưởng, nút sửa, nút Dừng, log thu gọn đã thoát ký tự (S2-151)', () => {
    const h = renderError('<b>Docker daemon</b>');
    expect(h).toMatch(/<section class="ex-bar" role="alert"/);
    expect(h).toContain('<b>Docker chưa chạy.</b>');
    expect(h).toMatch(/data-screen="M9"/);
    expect(h).toContain('data-action="error.close"');
    expect(h).toContain('<details><summary>Chi tiết</summary>');
    expect(h).not.toContain('<b>Docker daemon</b>');
    expect(renderError('usage limit')).toMatch(/class="cta" data-action="run.resume">[^]*?Chạy tiếp/);
    expect(renderError('build lỗi', 'fix')).toMatch(/data-action="run.resume">[^]*?Sửa lỗi/);
  });
});

describe('không đoán nhầm lỗi của web thành lỗi đăng nhập Claude (S2-150)', () => {
  it('còn lỗi Build chưa sửa được thì luôn là "Sửa lỗi", dù dòng lỗi có /login hay 401', () => {
    const e = explainError('AT-R15: trang /login trả 401 thay vì 200', 'fix');
    expect(e.fix.label).toBe('Sửa lỗi');
    expect(e.what).not.toContain('đăng nhập');
  });
});

import { describe, expect, it } from 'vitest';
import { assertTrusted } from './guards.js';

describe('Workspace Trust', () => {
  it('chặn khi thư mục chưa được tin cậy', () => {
    expect(() => assertTrusted(false)).toThrow(/Workspace Trust/);
  });
  it('cho chạy khi thư mục đã được tin cậy', () => {
    expect(() => assertTrusted(true)).not.toThrow();
  });
});

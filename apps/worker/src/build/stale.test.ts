import { describe, expect, it } from 'vitest';
import { staleBuildDirs } from './stale';

describe('staleBuildDirs', () => {
  it('lấy thư mục build cũ (mới nhất trước), không trùng, tối đa 5, chỉ thư mục còn tồn tại', () => {
    const rows = [
      { outDir: 'D:/b/a' }, { outDir: null }, { outDir: 'D:/b/a' }, { outDir: 'D:/b/gone' },
      { outDir: 'D:/b/c' }, { outDir: 'D:/b/d' }, { outDir: 'D:/b/e' }, { outDir: 'D:/b/f' }, { outDir: 'D:/b/g' },
    ];
    const exists = (p: string) => p !== 'D:/b/gone';
    expect(staleBuildDirs(rows, exists)).toEqual(['D:/b/a', 'D:/b/c', 'D:/b/d', 'D:/b/e', 'D:/b/f']);
  });

  it('gồm cả thư mục sắp build tiếp (resume) – DB của nó cũng phải dừng để cổng trống, doctor sẽ bật lại', () => {
    expect(staleBuildDirs([{ outDir: 'D:/b/a' }, { outDir: 'D:/b/x' }], () => true)).toEqual(['D:/b/a', 'D:/b/x']);
  });
});

import { describe, expect, it } from 'vitest';
import { mapLimit } from './limit';

describe('mapLimit (giới hạn số trang vẽ/chụp cùng lúc)', () => {
  it('không quá `limit` việc cùng lúc, giữ thứ tự kết quả', async () => {
    let now = 0;
    let max = 0;
    const r = await mapLimit([1, 2, 3, 4, 5], 2, async (x) => {
      max = Math.max(max, ++now);
      await new Promise((ok) => setTimeout(ok, 5));
      now--;
      return x * 10;
    });
    expect(r).toEqual([10, 20, 30, 40, 50]);
    expect(max).toBe(2);
  });

  it('một việc lỗi thì chờ các việc đang chạy xong rồi mới báo lỗi (không để việc chạy ngầm ghi đè file)', async () => {
    const done: number[] = [];
    await expect(
      mapLimit([1, 2, 3], 3, async (x) => {
        if (x === 1) throw new Error('Edge không khởi động');
        await new Promise((ok) => setTimeout(ok, 20));
        done.push(x);
        return x;
      }),
    ).rejects.toThrow('Edge không khởi động');
    expect(done.sort()).toEqual([2, 3]);
  });

  it('lỗi thì không bắt đầu thêm việc mới', async () => {
    const started: number[] = [];
    await expect(mapLimit([1, 2, 3, 4], 1, async (x) => { started.push(x); if (x === 2) throw new Error('x'); return x; })).rejects.toThrow();
    expect(started).toEqual([1, 2]);
  });
});

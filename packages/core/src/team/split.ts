import { OutputTruncatedError } from './types';

/**
 * Hỏi AI cho một lô; đầu ra bị cắt vì lô quá lớn thì chia đôi rồi hỏi từng nửa, tới khi vừa (L-46). Gửi lại y nguyên lô đó chỉ
 * tốn token mà vẫn bị cắt. `canSplit` = true thì `ask` phải đặt `split: true` ở lời gọi để cầu nối báo ngay, không nới trần;
 * lô một phần tử không chia được nữa nên cầu nối nới trần như thường. Kết quả giữ thứ tự của `items`.
 */
export async function askSplit<T, R>(items: T[], ask: (items: T[], canSplit: boolean) => Promise<R>, onSplit?: (from: number) => void): Promise<R[]> {
  if (items.length <= 1) return [await ask(items, false)];
  try {
    return [await ask(items, true)];
  } catch (e) {
    if (!(e instanceof OutputTruncatedError)) throw e;
    onSplit?.(items.length);
    const half = Math.ceil(items.length / 2);
    // Chờ cả hai nửa xong rồi mới báo lỗi, để không còn lời gọi chạy ngầm khi Agent tổng làm lại.
    const parts = await Promise.allSettled([askSplit(items.slice(0, half), ask, onSplit), askSplit(items.slice(half), ask, onSplit)]);
    return parts.flatMap((p) => {
      if (p.status === 'rejected') throw p.reason;
      return p.value;
    });
  }
}

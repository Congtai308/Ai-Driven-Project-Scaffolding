import { describe, expect, it } from 'vitest';
import { countTasks } from './tasks';

describe('countTasks', () => {
  it('đếm ô tick có mã T\\d+', () => {
    expect(countTasks('- [x] T01 a\n- [ ] T02 b\n- [x] T03 c\nkhác')).toEqual({ done: 2, total: 3 });
  });

  it('nhận [X] hoa, thụt lề, CRLF; bỏ checkbox không có mã task', () => {
    expect(countTasks('  - [X] **T10** x\r\n- [ ] ghi chú\r\n* [ ] T11 y')).toEqual({ done: 1, total: 2 });
  });

  it('file rỗng → 0/0', () => {
    expect(countTasks('')).toEqual({ done: 0, total: 0 });
  });
});

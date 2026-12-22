import { describe, expect, it } from 'vitest';
import { AMBIGUOUS } from './validate';
import { BANNED_WORDS, VAGUE_WORDS, findWords, multiAction } from './quality-words';

describe('một danh sách từ chất lượng cho mọi cổng (S2-93 T1)', () => {
  it('từ bị cấm nằm trong từ mơ hồ; mức banned chỉ bắt từ bị cấm, mức vague bắt cả hai', () => {
    for (const w of BANNED_WORDS) expect(VAGUE_WORDS).toContain(w);
    expect(findWords('Hiển thị nhanh, TODO', 'banned')).toEqual(['TODO']);
    expect(findWords('Hiển thị nhanh, TODO', 'vague')).toEqual(['nhanh', 'TODO']);
  });

  it('so khớp theo ranh giới chữ Unicode, không phân biệt hoa thường', () => {
    // "khoảng" là từ mơ hồ, nhưng "khoảngcách" dính chữ (sau đó là chữ) thì không; "phù hợp" trong "phù hợpđồng" cũng không.
    expect(findWords('khoảngcách, phù hợpđồng', 'vague')).toEqual([]);
    expect(findWords('Xếp đẹp mắt', 'vague')).toEqual(['đẹp']);
    expect(findWords('Ađẹp', 'vague')).toEqual([]);
    expect(findWords('Nhanh-chóng hơn', 'vague')).toEqual(['nhanh']);
    expect(findWords('các loại khác v.v.', 'banned')).toEqual(['v.v']);
    expect(findWords('Tùy chọn giao hàng', 'banned')).toEqual(['tùy chọn']);
  });

  it('AMBIGUOUS của Validator dựng từ cùng danh sách: cùng kết quả với findWords mức banned', () => {
    for (const s of ['TBD', 'ghi chú TODO', 'nếu cần thì', 'v.v.', 'tùy chọn', 'không có gì', 'TODOS', 'thanh toán']) {
      expect(AMBIGUOUS.test(s)).toBe(findWords(s, 'banned').length > 0);
    }
  });

  it('đơn nhất: chỉ "và", "hoặc", ";" là gộp hành vi; "/" và "," không phải', () => {
    expect(multiAction('Đăng nhập / đăng xuất')).toBe(false);
    expect(multiAction('Thêm sản phẩm, danh mục')).toBe(false);
    expect(multiAction('Thêm và xóa sản phẩm')).toBe(true);
    expect(multiAction('Hủy hoặc đổi đơn')).toBe(true);
    expect(multiAction('Xem; sửa')).toBe(true);
  });
});

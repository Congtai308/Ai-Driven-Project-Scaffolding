import type { AcceptanceTest, Blueprint } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { MAX_FIXED_SHARE, capFixes, guardFix, receivedOf } from './test-guard';

const bp = {
  requirements: [{ id: 'R24', title: 'Sản phẩm nổi bật', description: 'Trang chủ hiển thị 4 sản phẩm nổi bật mới nhất.', errors: [{ case: 'hết hàng', message: 'Sản phẩm đã hết hàng' }] }],
  businessRules: [{ code: 'BR-03', statement: 'Đơn trên 500.000đ được miễn phí giao hàng.', requirements: ['R06'] }],
  endpoints: [{ id: 'orders.cancel', method: 'POST', path: '/orders/:id/cancel', requirements: ['R09'], errors: [{ status: 409, message: 'Đơn đã giao không thể hủy' }] }],
  seed: { accounts: [], records: [{ entity: 'Product', rows: [{ code: 'P1', featured: true }, { code: 'P2', featured: true }, { code: 'P3', featured: false }] }], rules: [] },
} as unknown as Blueprint;

const api = (expect: Record<string, unknown>, path = '/products/featured'): AcceptanceTest => ({
  id: 'AT-R24-01', scope: 'R24', level: 'api', polarity: 'happy', title: 't', when: 'w', then: 't',
  steps: [{ do: 'request', as: 'none', method: 'GET', path, headers: {}, save: {}, expect: { status: 200, ...expect } as never }],
});
const ui = (count: number, testid = 'product-card'): AcceptanceTest => ({
  id: 'AT-R24-02', scope: 'R24', level: 'e2e', polarity: 'happy', title: 't', when: 'w', then: 't',
  steps: [{ do: 'goto', path: '/' }, { do: 'expectCount', testid, count }],
});

describe('chốt chặn Agent Test sửa test (S2-93 T2)', () => {
  it('chỉ được đổi phần kỳ vọng: đổi đường dẫn, testid, thêm bớt bước đều bị từ chối', () => {
    const basis = { source: 'requirement' as const, ref: 'R24', quote: 'hiển thị 4 sản phẩm nổi bật' };
    expect(guardFix(api({ length: { '': 3 } }), api({ length: { '': 4 } }, '/products'), basis, { bp })).toMatchObject({ ok: false, reason: expect.stringContaining('hành động') });
    expect(guardFix(ui(3), ui(4, 'card'), basis, { bp })).toMatchObject({ ok: false });
    expect(guardFix(ui(3), { ...ui(4), steps: [{ do: 'expectCount', testid: 'product-card', count: 4 }] }, basis, { bp })).toMatchObject({ ok: false });
  });

  it('giá trị mới có trong câu căn cứ trích nguyên văn từ đặc tả: nhận', () => {
    expect(guardFix(ui(3), ui(4), { source: 'requirement', ref: 'R24', quote: 'hiển thị 4 sản phẩm nổi bật' }, { bp })).toEqual({ ok: true });
    expect(guardFix(api({ status: 400 }, '/orders/1/cancel'), api({ status: 409 }, '/orders/1/cancel'), { source: 'api', ref: 'orders.cancel', quote: '"status":409' }, { bp })).toEqual({ ok: true });
  });

  it('câu căn cứ có trong đặc tả nhưng không chứa giá trị mới: từ chối (không lọt qua kiểm chuỗi con)', () => {
    const r = guardFix(ui(3), ui(5), { source: 'requirement', ref: 'R24', quote: 'sản phẩm nổi bật mới nhất' }, { bp });
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining('5') });
  });

  it('câu căn cứ không có nguyên văn trong mục được dẫn: từ chối', () => {
    expect(guardFix(ui(3), ui(4), { source: 'requirement', ref: 'R24', quote: 'hiển thị 4 sản phẩm bán chạy' }, { bp })).toMatchObject({ ok: false, reason: expect.stringContaining('nguyên văn') });
    expect(guardFix(ui(3), ui(4), { source: 'rule', ref: 'BR-99', quote: '4' }, { bp })).toMatchObject({ ok: false });
  });

  it('căn cứ seed: số đếm bằng số bản ghi seed của entity thì nhận (seed không có câu chứa con số)', () => {
    expect(guardFix(ui(3), ui(2), { source: 'seed', ref: 'Product', quote: '"featured":true' }, { bp })).toEqual({ ok: true });
    expect(guardFix(ui(3), ui(7), { source: 'seed', ref: 'Product', quote: '"featured":true' }, { bp })).toMatchObject({ ok: false });
  });

  it('giá trị mới trùng đúng giá trị code trả về mà không có căn cứ: lý do là chép theo code', () => {
    const err = 'Error: expect(locator).toHaveCount(expected)\nExpected: 3\nReceived: 6';
    expect(receivedOf(err)).toEqual(['6']);
    const r = guardFix(ui(3), ui(6), { source: 'requirement', ref: 'R24', quote: 'sản phẩm nổi bật' }, { bp, received: receivedOf(err) });
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining('chép theo code') });
  });

  it(`trần sửa test: cộng dồn cả dự án, quá ${MAX_FIXED_SHARE * 100}% tổng số test thì phần vượt không được sửa`, () => {
    expect(capFixes(['a', 'b'], { alreadyFixed: 0, total: 10 })).toEqual({ keep: ['a', 'b'], over: [] });
    expect(capFixes(['a', 'b'], { alreadyFixed: 1, total: 10 })).toEqual({ keep: ['a'], over: ['b'] });
    // Test đã sửa lần trước sửa lại không tính thêm.
    expect(capFixes(['a'], { alreadyFixed: 2, total: 10, previous: ['a'] })).toEqual({ keep: ['a'], over: [] });
    // Đề ít test vẫn được sửa ít nhất 1.
    expect(capFixes(['a', 'b'], { alreadyFixed: 0, total: 3 })).toEqual({ keep: ['a'], over: ['b'] });
  });
});

import { assembleBlueprint, ecommerceFixture, type AcceptanceTest } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { seedIssues } from './seed-oracle';

const bp = assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' });
const get = (id: string, as: string, path: string, expect: Record<string, unknown>, extra: AcceptanceTest['steps'] = []): AcceptanceTest => ({
  id, scope: id.split('-')[1]!, level: 'api', polarity: 'happy', title: 't', when: 'w', then: 't',
  steps: [...extra, { do: 'request', as, method: 'GET', path, headers: {}, save: {}, expect: { status: 200, equals: {}, truthy: [], absentKeys: [], length: {}, ...expect } } as never],
});

describe('máy tính seed: kiểm số kỳ vọng từ seed lúc sinh test (S2-93 T3)', () => {
  it('208 test mẫu ShopVN (đã đúng): không báo nhầm test nào', () => {
    expect(seedIssues(bp, bp.tests)).toEqual([]);
  });

  it('admin xem danh sách không lọc: số lượng phải bằng số bản ghi seed (Product: 20)', () => {
    const r = seedIssues(bp, [get('AT-R04-90', 'admin', '/admin/products?limit=50', { length: { data: 21 }, equals: { 'meta.total': 21 } })]);
    expect(r).toEqual([
      { id: 'AT-R04-90', message: expect.stringContaining('seed có 20 Product') },
      { id: 'AT-R04-90', message: expect.stringContaining('meta.total') },
    ]);
    expect(seedIssues(bp, [get('AT-R04-91', 'admin', '/admin/products?limit=50', { length: { data: 20 } })])).toEqual([]);
  });

  it('danh sách công khai (có thể lọc): chỉ chặn trên, không vượt số bản ghi seed', () => {
    expect(seedIssues(bp, [get('AT-R03-90', 'none', '/categories', { length: { '': 4 } })])).toEqual([]);
    expect(seedIssues(bp, [get('AT-R03-91', 'none', '/categories', { length: { '': 9 } })])).toEqual([{ id: 'AT-R03-91', message: expect.stringContaining('seed chỉ có 5 Category') }]);
  });

  it('giá trị một trường có trong seed phải có thật; mã trong đường dẫn chi tiết phải có trong seed', () => {
    expect(seedIssues(bp, [get('AT-R03-92', 'none', '/categories', { equals: { '0.slug': 'khong-co' } })])).toEqual([{ id: 'AT-R03-92', message: expect.stringContaining('"khong-co"') }]);
    expect(seedIssues(bp, [get('AT-R03-93', 'none', '/products/SP999', {})])).toEqual([{ id: 'AT-R03-93', message: expect.stringContaining('SP999') }]);
    // Test luồng lỗi cố ý dùng mã không có: không kiểm.
    expect(seedIssues(bp, [{ ...get('AT-R03-94', 'none', '/products/SP999', { status: 404 }), polarity: 'negative' }])).toEqual([]);
  });

  it('có thao tác ghi trước đó (cùng test, hay test trước cùng file): dữ liệu đã đổi, không kiểm', () => {
    const post = { do: 'request', as: 'admin', method: 'POST', path: '/admin/categories', body: { name: 'Mới' }, headers: {}, save: {} } as never;
    expect(seedIssues(bp, [get('AT-R12-90', 'none', '/categories', { length: { '': 6 } }, [post])])).toEqual([]);
    const first = { ...get('AT-R12-91', 'admin', '/categories', {}), steps: [post] };
    expect(seedIssues(bp, [first, get('AT-R12-92', 'none', '/categories', { length: { '': 6 } })])).toEqual([]);
    // Tạo qua giao diện (bấm lưu) rồi gọi API: cũng là dữ liệu đã đổi.
    const viaUi = { ...get('AT-R04-92', 'none', '/products/SP101', { equals: { name: 'Áo len xám' } }), level: 'e2e' as const };
    viaUi.steps = [{ do: 'goto', path: '/admin/products' }, { do: 'click', testid: 'pf-submit' }, ...viaUi.steps] as never;
    expect(seedIssues(bp, [viaUi])).toEqual([]);
    // Test ở file khác (scope khác) có ghi thì không ảnh hưởng: mỗi file reset DB về seed.
    expect(seedIssues(bp, [{ ...first, id: 'AT-R05-91', scope: 'R05' }, get('AT-R12-93', 'none', '/categories', { length: { '': 9 } })])).toHaveLength(1);
  });
});

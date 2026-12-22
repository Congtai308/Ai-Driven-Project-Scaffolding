import { assembleBlueprint, ecommerceFixture, RuntimeConfig, type Blueprint } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { validateBlueprint } from '../validate';
import { nfrTests } from './nfr-tests';

const base = assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' });
const withNfr = (pageSize: number, pageSizeMax: number): Blueprint => ({
  ...base,
  runtimeConfig: RuntimeConfig.parse({ ...base.runtimeConfig, pageSize, pageSizeMax }),
  nfrTrace: [{ id: 'NFR-02', statement: 'Danh sách sản phẩm mỗi trang 12, tối đa 48', metric: '12 / 48', setting: 'PAGE_SIZE, PAGE_SIZE_MAX', value: '12 · tối đa 48', reason: '' }],
});

describe('test NFR có số đo, sinh bằng code (S2-95)', () => {
  it('NFR phân trang: GET danh sách công khai có phân trang, không limit → meta.limit = PAGE_SIZE; limit vượt tối đa → meta.limit = PAGE_SIZE_MAX', () => {
    const bp = withNfr(12, 48);
    const ts = nfrTests(bp, bp.tests);
    expect(ts).toHaveLength(1);
    const t = ts[0]!;
    expect(t).toMatchObject({ scope: 'R03', level: 'api', polarity: 'happy', title: expect.stringMatching(/^NFR-02 /) });
    expect(t.id).toMatch(/^AT-R03-9\d$/);
    expect(t.steps).toEqual([
      expect.objectContaining({ method: 'GET', path: '/products', expect: expect.objectContaining({ status: 200, equals: { 'meta.limit': 12 } }) }),
      expect.objectContaining({ method: 'GET', path: '/products?limit=49', expect: expect.objectContaining({ status: 200, equals: { 'meta.limit': 48 } }) }),
    ]);
    // Test sinh ra khớp thiết kế (Validator không báo lỗi test này).
    expect(validateBlueprint({ ...bp, tests: [...bp.tests, t] }).filter((x) => x.severity === 'error' && x.message.includes(t.id))).toEqual([]);
  });

  it('không có NFR phân trang (cấu hình mặc định) hay thiết kế không trả meta.limit: không sinh test (không đoán)', () => {
    expect(nfrTests(base, base.tests)).toEqual([]);
    const noMeta = { ...withNfr(12, 48), api: { ...base.api, pagination: '?page=1 → { items: [...], total }' } };
    expect(nfrTests(noMeta, noMeta.tests)).toEqual([]);
  });

  it('id không trùng test có sẵn: lấy số 9x còn trống của requirement', () => {
    const bp = withNfr(12, 48);
    const taken = [...bp.tests, { ...bp.tests.find((x) => x.scope === 'R03')!, id: 'AT-R03-90' }];
    expect(nfrTests(bp, taken)[0]!.id).toBe('AT-R03-91');
  });
});

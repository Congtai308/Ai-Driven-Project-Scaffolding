import type { AcceptanceTest } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { acceptanceGrep, regressionSet, SHARED_FILES } from './regression';

const bp = {
  modules: [
    { id: 'catalog', requirements: ['R03', 'R04'] },
    { id: 'cart', requirements: ['R05'] },
    { id: 'orders', requirements: ['R06', 'R07'] },
  ],
} as never;
const t = (id: string, level: 'api' | 'e2e', polarity: 'happy' | 'negative' = 'happy') => ({ id, scope: id.slice(3, 6), level, polarity }) as AcceptanceTest;
const tests = [t('AT-R03-01', 'api', 'negative'), t('AT-R03-02', 'api'), t('AT-R03-03', 'e2e'), t('AT-R04-01', 'api'), t('AT-R05-01', 'api'), t('AT-R05-02', 'api'), t('AT-R06-01', 'api')];

describe('bộ hồi quy ở G4 module (S2-93 T4)', () => {
  it('module đầu tiên (chưa module nào xong): chỉ test của module hiện tại', () => {
    expect(regressionSet(bp, tests, { done: [], changed: [], current: 'catalog' })).toEqual({ scopes: ['R03', 'R04'], ids: [] });
  });

  it('module đã xong, không sửa file chung: thêm test luồng đúng đứng đầu file của mỗi module đã xong (chạy riêng trên seed sạch)', () => {
    // catalog: AT-R03-01 đầu file api nhưng là luồng lỗi; AT-R03-03 đầu file e2e, luồng đúng → chọn. cart: AT-R05-01.
    expect(regressionSet(bp, tests, { done: ['catalog', 'cart'], changed: ['backend/src/modules/orders/orders.service.ts'], current: 'orders' })).toEqual({ scopes: ['R06', 'R07'], ids: ['AT-R03-03', 'AT-R05-01'] });
  });

  it('sửa file chung (schema, app.module, router): chạy mọi test của các module đã xong', () => {
    for (const f of SHARED_FILES) {
      expect(regressionSet(bp, tests, { done: ['catalog', 'cart'], changed: [f], current: 'orders' })).toEqual({ scopes: ['R06', 'R07', 'R03', 'R04', 'R05'], ids: [] });
    }
  });

  it('biểu thức --grep gộp tag requirement và id test', () => {
    expect(acceptanceGrep({ scopes: ['R06', 'R07'], ids: ['AT-R03-03'] })).toBe('@(R06|R07)\\b|(AT-R03-03) ');
    expect(acceptanceGrep({ scopes: ['R06'], ids: [] })).toBe('@(R06)\\b');
    expect(acceptanceGrep({ scopes: [], ids: [] })).toBeNull();
  });
});

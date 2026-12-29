import type { AcceptanceTest } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { capTests } from './test-cap';

let n = 0;
const t = (level: string, polarity: string, path = '/categories', scope = 'R39') =>
  ({ id: `AT-${scope}-${++n}`, scope, level, polarity, steps: level === 'e2e' ? [{ do: 'goto', path: '/admin/categories' }] : [{ do: 'request', method: 'POST', path }] }) as unknown as AcceptanceTest;
const many = (k: number, level: string, polarity: string) => Array.from({ length: k }, () => t(level, polarity));
const count = (a: AcceptanceTest[], level: string, polarity: string) => a.filter((x) => x.level === level && x.polarity === polarity).length;

describe('capTests (S2-120)', () => {
  const all = [...many(3, 'api', 'happy'), ...many(9, 'api', 'negative'), ...many(3, 'e2e', 'happy'), ...many(7, 'e2e', 'negative'), ...many(2, 'security', 'negative')];

  it('có ca biên: API tối đa 2 thuận + 4 lỗi, giao diện 1 + 1, bảo mật 1', () => {
    const got = capTests(all, true);
    expect([count(got, 'api', 'happy'), count(got, 'api', 'negative'), count(got, 'e2e', 'happy'), count(got, 'e2e', 'negative'), count(got, 'security', 'negative')]).toEqual([2, 4, 1, 1, 1]);
  });

  it('không chọn ca biên: API 1 thuận + 1 lỗi', () => {
    const got = capTests(all, false);
    expect([count(got, 'api', 'happy'), count(got, 'api', 'negative')]).toEqual([1, 1]);
  });

  it('quá trần vẫn giữ test gọi endpoint chưa test nào gọi', () => {
    const extra = t('api', 'happy', '/categories/{{id}}/hide');
    expect(capTests([t('api', 'happy'), t('api', 'happy'), t('api', 'happy'), extra], false)).toContain(extra);
  });

  it('phạm vi SEC không bị cắt; trần tính riêng từng requirement', () => {
    const sec = [t('security', 'negative', '/a', 'SEC'), t('security', 'negative', '/a', 'SEC'), t('security', 'negative', '/a', 'SEC')];
    expect(capTests(sec, false)).toHaveLength(3);
    expect(capTests([t('api', 'happy', '/a', 'R01'), t('api', 'happy', '/a', 'R02')], false)).toHaveLength(2);
  });
});

import { describe, expect, it } from 'vitest';
import { projectPricing } from './pricing.js';

const reader = (values: Record<string, unknown>) => ({ get: <T>(k: string) => values[k] as T | undefined, isSet: (k: string) => k in values });

describe('projectPricing (S2-88)', () => {
  it('giá theo model đang đặt của từng Agent (gói nhanh + Settings), tỉ giá mặc định 26.000', () => {
    const p = projectPricing(reader({ 'models.preset': 'balanced', 'models.build': 'claude-opus-5-5' }));
    expect(p.vndPerUsd).toBe(26_000);
    expect(p.agents.build).toEqual({ model: 'claude-opus-5-5', usdInPerM: 4, usdOutPerM: 20 });
    expect(p.agents.spec).toEqual({ model: 'claude-sonnet-5-5', usdInPerM: 2, usdOutPerM: 10 });
  });

  it('tỉ giá theo Settings; model không có trong bảng giá thì bỏ Agent đó (không đoán giá)', () => {
    const p = projectPricing(reader({ 'cost.vndPerUsd': 25_500, 'models.spec': 'model-la' }));
    expect(p.vndPerUsd).toBe(25_500);
    expect(p.agents.spec).toBeUndefined();
    expect(projectPricing(reader({ 'cost.vndPerUsd': 0 })).vndPerUsd).toBe(26_000);
  });
});

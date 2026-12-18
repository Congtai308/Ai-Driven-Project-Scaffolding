import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { monthBuildValueUsd, planUsdPerMonth, projectPricing } from './pricing.js';

const reader = (values: Record<string, unknown>) => ({ get: <T>(k: string) => values[k] as T | undefined, isSet: (k: string) => k in values });
let dir = '';
afterEach(() => (dir ? rm(dir, { recursive: true, force: true }) : undefined));

describe('projectPricing (S2-88, S2-89)', () => {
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

  it('gói Claude: giá gói theo Settings (mặc định 20 USD), kèm giá trị tháng; API key hoặc đặt 0 thì không có gói', () => {
    expect(planUsdPerMonth(reader({}))).toBe(20);
    expect(planUsdPerMonth(reader({ 'ai.mode': 'subscription', 'cost.planUsdPerMonth': 22 }))).toBe(22);
    expect(planUsdPerMonth(reader({ 'ai.mode': 'apiKey', 'cost.planUsdPerMonth': 22 }))).toBeNull();
    expect(planUsdPerMonth(reader({ 'cost.planUsdPerMonth': 0 }))).toBeNull();
    expect(projectPricing(reader({ 'cost.planUsdPerMonth': 22 }), 3.5).plan).toEqual({ usdPerMonth: 22, monthValueUsd: 3.5 });
    expect(projectPricing(reader({ 'ai.mode': 'apiKey' }), 3.5).plan).toBeNull();
  });

  it('giá trị Build trong tháng: chỉ module.json sửa trong tháng hiện tại, cache đọc 1/10 giá', async () => {
    dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI pricing '));
    const put = async (part: string, when: Date) => {
      const f = join(dir, '.aipso', 'modules', part, 'module.json');
      await mkdir(join(f, '..'), { recursive: true });
      await writeFile(f, JSON.stringify({ meta: {}, data: { tokensIn: 5000, tokensOut: 1000, cacheReadTokens: 4000 } }));
      await utimes(f, when, when);
    };
    await put('order', new Date(2026, 11, 10));
    await put('menu', new Date(2026, 10, 20));
    // Sonnet: 1.000×2 + 4.000×0,2 + 1.000×10 = 12.800 / 1e6 USD; module của tháng trước không tính.
    expect(await monthBuildValueUsd([dir, join(dir, 'khong-co')], 'claude-sonnet-5-5', new Date(2026, 11, 18))).toBeCloseTo(0.0128, 8);
  });
});

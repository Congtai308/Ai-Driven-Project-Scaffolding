import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { monthBuildTokens, planOf, projectPricing } from './pricing.js';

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

  it('gói Claude: giá gói (mặc định 20 USD) và sức chứa ước tính (mặc định 105 triệu token/tháng) theo Settings; API key hoặc giá 0 thì không có', () => {
    expect(planOf(reader({}))).toEqual({ usdPerMonth: 20, tokensPerMonth: 105_000_000 });
    expect(planOf(reader({ 'ai.mode': 'subscription', 'cost.planUsdPerMonth': 22, 'cost.planTokensPerMonth': 100_000_000 }))).toEqual({ usdPerMonth: 22, tokensPerMonth: 100_000_000 });
    expect(planOf(reader({ 'ai.mode': 'apiKey', 'cost.planUsdPerMonth': 22 }))).toBeNull();
    expect(planOf(reader({ 'cost.planUsdPerMonth': 0 }))).toBeNull();
    expect(projectPricing(reader({ 'cost.planUsdPerMonth': 22 })).plan).toEqual({ usdPerMonth: 22, tokensPerMonth: 105_000_000 });
    expect(projectPricing(reader({ 'ai.mode': 'apiKey' })).plan).toBeNull();
  });

  it('token chưa cache của Build trong tháng: chỉ module.json sửa trong tháng hiện tại, bỏ token đọc lại cache', async () => {
    dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI pricing '));
    const put = async (part: string, when: Date) => {
      const f = join(dir, '.aipso', 'modules', part, 'module.json');
      await mkdir(join(f, '..'), { recursive: true });
      await writeFile(f, JSON.stringify({ meta: {}, data: { tokensIn: 5000, tokensOut: 1000, cacheReadTokens: 4000 } }));
      await utimes(f, when, when);
    };
    await put('order', new Date(2026, 11, 10));
    await put('menu', new Date(2026, 10, 20));
    expect(await monthBuildTokens([dir, join(dir, 'khong-co')], new Date(2026, 11, 18))).toBe(2000);
  });
});

import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULT_VND_PER_USD, LLM_MODELS, tokenUsd, type ProjectView } from '@aipco/contracts';
import { readAiConfig, type SettingsReader } from '../ai-config.js';

type Pricing = NonNullable<ProjectView['pricing']>;

/** Giá gói Claude mỗi tháng (USD) khi dùng gói (subscription); null khi dùng API key hoặc người dùng đặt 0. */
export function planUsdPerMonth(s: SettingsReader): number | null {
  if (s.get<string>('ai.mode') === 'apiKey') return null;
  const v = s.get<number>('cost.planUsdPerMonth');
  const usd = v === undefined ? 20 : Number(v);
  return usd > 0 ? usd : null;
}

/**
 * Bảng giá cho M3 (S2-88, S2-89): model đang đặt của từng Agent (gói nhanh + Settings, cùng cách bộ chạy chọn) kèm giá USD / 1 triệu
 * token, tỉ giá VNĐ; dùng gói Claude thì kèm giá gói và giá trị theo API đã dùng trong tháng để chia giá gói. Model không có trong
 * bảng giá thì bỏ Agent đó (không đoán giá).
 */
export function projectPricing(s: SettingsReader, monthValueUsd = 0): Pricing {
  const { status } = readAiConfig(s, undefined, '');
  const agents: Pricing['agents'] = {};
  for (const a of status.agents) {
    const m = LLM_MODELS.find((x) => x.id === a.model);
    if (m) agents[a.agent] = { model: m.id, usdInPerM: m.usdInPerM, usdOutPerM: m.usdOutPerM };
  }
  const rate = Number(s.get<number>('cost.vndPerUsd'));
  const plan = planUsdPerMonth(s);
  return { vndPerUsd: rate > 0 ? rate : DEFAULT_VND_PER_USD, agents, plan: plan ? { usdPerMonth: plan, monthValueUsd } : null };
}

/**
 * Giá trị theo API (USD) của các phiên Build trong tháng của mọi dự án: module.json sửa trong tháng hiện tại (giờ máy), tính theo
 * model Build đang đặt, token đọc lại cache 1/10 giá. Cộng với giá trị lời gọi AI của tháng (báo cáo Usage) để chia giá gói.
 */
export async function monthBuildValueUsd(dirs: string[], buildModel: string, now: Date): Promise<number> {
  let usd = 0;
  for (const dir of dirs) {
    const root = join(dir, '.aipso', 'modules');
    const parts = await readdir(root).catch(() => [] as string[]);
    for (const p of parts) {
      const file = join(root, p, 'module.json');
      const st = await stat(file).catch(() => null);
      if (!st || st.mtime.getFullYear() !== now.getFullYear() || st.mtime.getMonth() !== now.getMonth()) continue;
      const d = await readFile(file, 'utf8').then((t) => (JSON.parse(t) as { data?: { tokensIn?: number; tokensOut?: number; cacheReadTokens?: number } }).data, () => undefined);
      if (!d) continue;
      usd += tokenUsd(buildModel, d.tokensIn ?? 0, d.tokensOut ?? 0, d.cacheReadTokens ?? 0) ?? 0;
    }
  }
  return usd;
}

import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { DEFAULT_VND_PER_USD, LLM_MODELS, type ProjectView } from '@aipco/contracts';
import { readAiConfig, type SettingsReader } from '../ai-config.js';

type Pricing = NonNullable<ProjectView['pricing']>;

/**
 * Sức chứa ước tính mặc định của gói Claude Pro: token chưa cache mỗi tháng. Đo thật 24/12 (hạn mức tuần tăng 13% sau 12,4
 * triệu token) ra khoảng 95 triệu/tuần, tức khoảng 400 triệu/tháng (L-51).
 */
export const DEFAULT_PLAN_TOKENS = 400_000_000;

/**
 * Gói Claude (S2-89): giá gói mỗi tháng (USD) và sức chứa ước tính (token chưa cache mỗi tháng); null khi dùng API key hoặc
 * người dùng đặt giá gói 0.
 */
export function planOf(s: SettingsReader): { usdPerMonth: number; tokensPerMonth: number } | null {
  if (s.get<string>('ai.mode') === 'apiKey') return null;
  const v = s.get<number>('cost.planUsdPerMonth');
  const usd = v === undefined ? 20 : Number(v);
  if (!(usd > 0)) return null;
  const t = Number(s.get<number>('cost.planTokensPerMonth'));
  return { usdPerMonth: usd, tokensPerMonth: t > 0 ? t : DEFAULT_PLAN_TOKENS };
}

/**
 * Bảng giá cho M3 (S2-88, S2-89): model đang đặt của từng Agent (gói nhanh + Settings, cùng cách bộ chạy chọn) kèm giá USD / 1 triệu
 * token, tỉ giá VNĐ, gói Claude (nếu dùng). Model không có trong bảng giá thì bỏ Agent đó (không đoán giá).
 */
export function projectPricing(s: SettingsReader): Pricing {
  const { status } = readAiConfig(s, undefined, '');
  const agents: Pricing['agents'] = {};
  for (const a of status.agents) {
    const m = LLM_MODELS.find((x) => x.id === a.model);
    if (m) agents[a.agent] = { model: m.id, usdInPerM: m.usdInPerM, usdOutPerM: m.usdOutPerM };
  }
  const rate = Number(s.get<number>('cost.vndPerUsd'));
  return { vndPerUsd: rate > 0 ? rate : DEFAULT_VND_PER_USD, agents, plan: planOf(s) };
}

/**
 * Token chưa cache của các phiên Build trong tháng của mọi dự án: module.json sửa trong tháng hiện tại (giờ máy), token vào bỏ
 * phần đọc lại cache. Cộng với token lời gọi AI của tháng (báo cáo Usage) để biết đã dùng bao nhiêu phần gói.
 */
export async function monthBuildTokens(dirs: string[], now: Date): Promise<number> {
  let n = 0;
  for (const dir of dirs) {
    const root = join(dir, '.aipso', 'modules');
    const parts = await readdir(root).catch(() => [] as string[]);
    for (const p of parts) {
      const file = join(root, p, 'module.json');
      const st = await stat(file).catch(() => null);
      if (!st || st.mtime.getFullYear() !== now.getFullYear() || st.mtime.getMonth() !== now.getMonth()) continue;
      const d = await readFile(file, 'utf8').then((t) => (JSON.parse(t) as { data?: { tokensIn?: number; tokensOut?: number; cacheReadTokens?: number } }).data, () => undefined);
      if (!d) continue;
      n += Math.max(0, (d.tokensIn ?? 0) - (d.cacheReadTokens ?? 0)) + (d.tokensOut ?? 0);
    }
  }
  return n;
}

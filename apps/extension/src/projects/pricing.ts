import { DEFAULT_VND_PER_USD, LLM_MODELS, type ProjectView } from '@aipco/contracts';
import { readAiConfig, type SettingsReader } from '../ai-config.js';

/**
 * Bảng giá cho M3 (S2-88): model đang đặt của từng Agent (gói nhanh + Settings, cùng cách bộ chạy chọn) kèm giá USD / 1 triệu
 * token, và tỉ giá VNĐ. Agent dùng model không có trong bảng giá thì bỏ (không đoán giá).
 */
export function projectPricing(s: SettingsReader): NonNullable<ProjectView['pricing']> {
  const { status } = readAiConfig(s, undefined, '');
  const agents: NonNullable<ProjectView['pricing']>['agents'] = {};
  for (const a of status.agents) {
    const m = LLM_MODELS.find((x) => x.id === a.model);
    if (m) agents[a.agent] = { model: m.id, usdInPerM: m.usdInPerM, usdOutPerM: m.usdOutPerM };
  }
  const rate = Number(s.get<number>('cost.vndPerUsd'));
  return { vndPerUsd: rate > 0 ? rate : DEFAULT_VND_PER_USD, agents };
}

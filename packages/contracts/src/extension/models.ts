import { z } from 'zod';

/**
 * Bảng năng lực model (LLM_MODELS, FR-26): ID chính xác, cấp mạnh (dùng khi leo nấc "đổi model mạnh hơn" của FR-43),
 * context, output tối đa, giá USD trên 1 triệu token (để báo trước chi phí và Dashboard).
 */
export const LLM_MODELS = [
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', tier: 1, contextTokens: 1_000_000, maxOutputTokens: 128_000, usdInPerM: 0.1, usdOutPerM: 0.5 },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', tier: 2, contextTokens: 1_000_000, maxOutputTokens: 128_000, usdInPerM: 2, usdOutPerM: 10 },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', tier: 3, contextTokens: 1_000_000, maxOutputTokens: 128_000, usdInPerM: 4, usdOutPerM: 20 },
  { id: 'claude-fable-5-2', label: 'Claude Fable 5.2', tier: 4, contextTokens: 1_000_000, maxOutputTokens: 128_000, usdInPerM: 8, usdOutPerM: 40 },
] as const;
export type LlmModel = (typeof LLM_MODELS)[number];

/** Agent dùng AI, mỗi Agent một Settings aipso.models.<agent>. Agent tổng, Scaffold, Validator không dùng LLM. */
export const LLM_AGENTS = ['extract', 'spec', 'domain', 'accept', 'critic', 'arch', 'design', 'ux', 'fix', 'build'] as const;
export const LlmAgent = z.enum(LLM_AGENTS);
export type LlmAgent = z.infer<typeof LlmAgent>;
export type AgentModels = Record<LlmAgent, string>;

export const MODEL_PRESET_IDS = ['saving', 'balanced', 'strongest'] as const;
export const ModelPreset = z.enum(MODEL_PRESET_IDS);
export type ModelPreset = z.infer<typeof ModelPreset>;

const H = 'claude-haiku-5-5';
const S = 'claude-sonnet-5-5';
const O = 'claude-opus-5-5';

/** Ba gói nhanh (FR-26), khớp mô tả trong Settings aipso.models.preset. Cân bằng trùng giá trị mặc định của Settings. */
export const MODEL_PRESETS: Record<ModelPreset, AgentModels> = {
  saving: { extract: H, spec: H, domain: H, accept: H, critic: S, arch: S, design: S, ux: S, fix: S, build: S },
  balanced: { extract: H, spec: S, domain: S, accept: S, critic: O, arch: O, design: S, ux: S, fix: S, build: S },
  strongest: { extract: H, spec: S, domain: S, accept: S, critic: O, arch: O, design: O, ux: O, fix: O, build: O },
};

/** Model từng Agent: gói nhanh, rồi model người dùng tự đặt trong Settings đè lên. */
export function resolveModels(preset: ModelPreset, overrides: Partial<AgentModels>): AgentModels {
  return { ...MODEL_PRESETS[preset], ...overrides };
}

export function modelInfo(id: string): LlmModel | undefined {
  return LLM_MODELS.find((m) => m.id === id);
}

export type ModelIssue = { agent: LlmAgent; level: 'error' | 'warning'; message: string };

/** Kiểm điều kiện model (FR-26, UC-02 5a): có lỗi thì không cho chạy và không tự đổi sang model khác. */
export function checkModels(models: AgentModels): ModelIssue[] {
  const issues: ModelIssue[] = [];
  for (const agent of LLM_AGENTS) {
    if (!modelInfo(models[agent])) {
      issues.push({ agent, level: 'error', message: `Model "${models[agent]}" của Agent ${agent} không có trong bảng năng lực LLM_MODELS` });
    }
  }
  if (models.critic === models.spec) {
    issues.push({ agent: 'critic', level: 'warning', message: 'Agent Phản biện đang dùng cùng model với Spec Agent; nên chọn model khác để tránh tự chấm cho mình' });
  }
  return issues;
}

/** Model cấp kế tiếp cho nấc "đổi model mạnh hơn" (FR-43); null khi đã ở cấp cao nhất hoặc model lạ. */
export function strongerModel(id: string): string | null {
  const cur = modelInfo(id);
  if (!cur) return null;
  return LLM_MODELS.find((m) => m.tier === cur.tier + 1)?.id ?? null;
}

/** Một lời gọi AI (NFR-04): model, phiên bản prompt, token. Không chứa nội dung prompt. Ghi ở runs/<id>/calls.jsonl. */
export const LlmCallRecord = z.object({
  at: z.iso.datetime(),
  taskId: z.string().min(1),
  agent: LlmAgent,
  provider: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  tokensIn: z.number().int().nonnegative(),
  tokensOut: z.number().int().nonnegative(),
  cacheHit: z.boolean(),
  durationMs: z.number().int().nonnegative(),
});
export type LlmCallRecord = z.infer<typeof LlmCallRecord>;

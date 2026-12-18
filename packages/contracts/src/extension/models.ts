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

/** Tỉ giá mặc định quy đổi USD sang VNĐ (Settings aipso.cost.vndPerUsd đè lên). */
export const DEFAULT_VND_PER_USD = 26_000;
/** Phần token vào đọc lại từ cache tính khoảng 1/10 giá vào (giá cache của Anthropic). */
const CACHE_READ_RATE = 0.1;

/**
 * Tiền quy đổi (USD) của một lượng token theo giá API của model, dùng cho mọi nguồn (API key, gói Claude, phiên Build):
 * gói Claude không trả theo lời gọi nhưng vẫn biết công việc đáng bao nhiêu tiền. cacheRead nằm trong tokensIn.
 * Model không có trong bảng giá → null.
 */
export function tokenUsd(model: string, tokensIn: number, tokensOut: number, cacheRead = 0): number | null {
  const m = LLM_MODELS.find((x) => x.id === model);
  if (!m) return null;
  const fresh = Math.max(0, tokensIn - cacheRead);
  return (fresh * m.usdInPerM + Math.min(cacheRead, tokensIn) * m.usdInPerM * CACHE_READ_RATE + tokensOut * m.usdOutPerM) / 1_000_000;
}

/** Agent dùng AI, mỗi Agent một Settings aipso.models.<agent>. Agent tổng, Scaffold, Validator không dùng LLM. */
export const LLM_AGENTS = ['extract', 'spec', 'domain', 'accept', 'critic', 'arch', 'design', 'ux', 'test', 'fix', 'build'] as const;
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
  saving: { extract: H, spec: H, domain: H, accept: H, critic: S, arch: S, design: S, ux: S, test: S, fix: S, build: S },
  balanced: { extract: H, spec: S, domain: S, accept: S, critic: O, arch: O, design: S, ux: S, test: S, fix: S, build: S },
  strongest: { extract: H, spec: S, domain: S, accept: S, critic: O, arch: O, design: O, ux: O, test: S, fix: O, build: O },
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

/** Lần thử kết nối AI gần nhất (lệnh "AIPSO: Thử kết nối AI" hoặc nút trên M9). */
export const AiProbe = z.discriminatedUnion('state', [
  z.object({ state: z.literal('running'), model: z.string() }),
  z.object({
    state: z.literal('ok'),
    model: z.string(),
    provider: z.string(),
    tokensIn: z.number().int().nonnegative(),
    tokensOut: z.number().int().nonnegative(),
    durationMs: z.number().int().nonnegative(),
    reply: z.string(),
    at: z.iso.datetime(),
  }),
  z.object({ state: z.literal('error'), message: z.string(), at: z.iso.datetime() }),
]);
export type AiProbe = z.infer<typeof AiProbe>;

/** Khối "AI và model" trên M9 (UC-02 bước 5): nguồn AI, gói nhanh, model từng Agent kèm kết quả kiểm. Không chứa API key. */
export const AiStatus = z.object({
  mode: z.enum(['subscription', 'apiKey']),
  preset: ModelPreset,
  apiKeySet: z.boolean(),
  agents: z.array(
    z.object({
      agent: LlmAgent,
      model: z.string(),
      /** preset: lấy từ gói nhanh; settings: người dùng tự đặt. */
      source: z.enum(['preset', 'settings']),
      level: z.enum(['ok', 'warning', 'error']),
      message: z.string().nullable(),
    }),
  ),
  /** Lỗi chặn chạy (model sai, thiếu key). */
  errors: z.array(z.string()),
  probe: AiProbe.nullable(),
});
export type AiStatus = z.infer<typeof AiStatus>;

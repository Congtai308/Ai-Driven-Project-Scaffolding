import { LlmAgent, strongerModel, type AgentModels, type LlmCallRecord } from '@aipco/contracts';
import { cacheKey, LlmRateLimitError, LlmUnavailableError, type LlmCache, type LlmProvider } from '@aipco/llm';
import { AiUnavailableError, RateLimitError, type CallerInfo, type CallRequest, type CallResult } from './types';

/** Trần token đầu ra mặc định mỗi lời gọi; Agent đặt riêng qua CallRequest.maxTokens. */
export const DEFAULT_MAX_TOKENS = 32_000;
/** Trần cao nhất khi tự nới lúc bị cắt. Model 5.5 cho tới 128 nghìn; 64 nghìn đủ cho mọi việc của đội Agent mà không chờ quá lâu. */
export const MAX_OUTPUT_TOKENS = 64_000;

export interface TeamLlmOptions {
  /** Model đã chốt cho từng Agent (gói nhanh + Settings), đã qua checkModels. */
  models: AgentModels;
  /** Tạo provider cho một model theo aipso.ai.mode (gói Claude hoặc API key). */
  providerFor: (model: string) => LlmProvider;
  /** Cache theo mã băm của provider, model, phiên bản prompt và đầu vào (NFR-03). */
  cache?: LlmCache;
  /** Bản ghi mỗi lời gọi (NFR-04): model, phiên bản prompt, token; không có nội dung prompt. */
  onCall?: (r: LlmCallRecord) => void;
  now?: () => number;
}

/** Nấc FR-43 dùng model mạnh hơn: "đổi model mạnh hơn" và các nấc sau nó. */
const STRONGER_LEVELS = new Set<CallerInfo['level']>(['stronger-model', 'split']);

/** Cầu nối giữa Agent tổng và AI: chọn model, cache, đổi lỗi AI thành lỗi Agent tổng hiểu. */
export function createTeamLlm(o: TeamLlmOptions): (req: CallRequest, who: CallerInfo) => Promise<CallResult> {
  const now = o.now ?? Date.now;
  return async (req, who) => {
    const agent = LlmAgent.safeParse(who.agent);
    if (!agent.success) throw new AiUnavailableError(`Agent ${who.agent} không dùng AI nhưng lại gọi AI`);
    const base = req.model ?? o.models[agent.data];
    const model = STRONGER_LEVELS.has(who.level) ? (strongerModel(base) ?? base) : base;
    const provider = o.providerFor(model);
    const key = cacheKey({ provider: provider.name, model, promptVersion: req.promptVersion, system: req.system, user: req.user, ...(req.images?.length ? { images: req.images } : {}) });
    const record = (r: Omit<LlmCallRecord, 'at' | 'taskId' | 'agent' | 'provider' | 'model' | 'promptVersion'>) =>
      o.onCall?.({ at: new Date(now()).toISOString(), taskId: who.taskId, agent: agent.data, provider: provider.name, model, promptVersion: req.promptVersion, ...r });

    const hit = await o.cache?.get(key);
    if (hit) {
      record({ tokensIn: 0, tokensOut: 0, cacheHit: true, durationMs: 0 });
      return { text: hit.text, tokensIn: 0, tokensOut: 0, cacheHit: true };
    }

    // Trần token chỉ là mức chặn: model viết đúng độ dài cần, nới trần không tốn thêm token.
    // Bị cắt thì gọi lại ngay với trần gấp đôi (tới MAX_OUTPUT_TOKENS) thay vì trượt lần thử và làm lại y nguyên (L-24).
    let limit = Math.min(req.maxTokens ?? DEFAULT_MAX_TOKENS, MAX_OUTPUT_TOKENS);
    let res;
    for (;;) {
      const t0 = now();
      try {
        res = await provider.complete({ system: req.system, user: req.user, maxTokens: limit, ...(req.images?.length ? { images: req.images } : {}) });
      } catch (e) {
        if (e instanceof LlmRateLimitError) throw new RateLimitError(e.retryAfterMs);
        if (e instanceof LlmUnavailableError) throw new AiUnavailableError(e.message, e.resumeAt?.toISOString());
        throw e;
      }
      record({ tokensIn: res.inputTokens, tokensOut: res.outputTokens, cacheHit: false, durationMs: Math.max(0, Math.round(now() - t0)) });
      if (!res.truncated || limit >= MAX_OUTPUT_TOKENS) break;
      limit = Math.min(limit * 2, MAX_OUTPUT_TOKENS);
    }
    // Vẫn bị cắt ở trần cao nhất: không lưu cache, báo trượt lần thử để Agent tổng leo nấc (tới "chia nhỏ") theo NFR-05.
    if (res.truncated) throw new Error(`Đầu ra của model ${model} vẫn bị cắt ở ${limit} token; cần chia nhỏ việc`);
    await o.cache?.set(key, res);
    return { text: res.text, tokensIn: res.inputTokens, tokensOut: res.outputTokens, cacheHit: false };
  };
}

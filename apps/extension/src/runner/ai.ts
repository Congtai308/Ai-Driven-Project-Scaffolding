import type { AiRunConfig, LlmCallRecord, RunnerMessage } from '@aipco/contracts';
import { createTeamLlm, type LlmIssue } from '@aipco/core/team';
import { AnthropicProvider, ClaudeCodeProvider, FileCache, type LlmProvider } from '@aipco/llm';

export type ProviderFor = (model: string) => LlmProvider;

/** Nguồn AI theo aipso.ai.mode (mục 7 SRS): gói Claude trên máy gọi `claude -p`, API key gọi Anthropic API. */
export function providerFactory(ai: AiRunConfig): ProviderFor {
  if (ai.mode === 'apiKey') return (model) => new AnthropicProvider(model, ai.apiKey ?? '');
  return (model) => new ClaudeCodeProvider({ model });
}

/** Cầu nối AI của một lần chạy: cache ở globalStorage/llm-cache, mỗi lời gọi một bản ghi. */
export function teamLlm(ai: AiRunConfig, onCall: (r: LlmCallRecord) => void, providerFor: ProviderFor = providerFactory(ai), onIssue?: (i: LlmIssue) => void, signal?: AbortSignal) {
  return createTeamLlm({ models: ai.models, providerFor, cache: new FileCache(ai.cacheDir), onCall, ...(onIssue ? { onIssue } : {}), ...(signal ? { signal } : {}) });
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Thử kết nối AI: 1 lời gọi ngắn bằng model của Agent Trích xuất (model rẻ), không dùng cache để chắc chắn gọi thật. */
export async function probeAi(ai: AiRunConfig, send: (m: RunnerMessage) => void, providerFor: ProviderFor = providerFactory(ai)): Promise<void> {
  let rec: LlmCallRecord | undefined;
  const llm = createTeamLlm({ models: ai.models, providerFor, onCall: (r) => { rec = r; } });
  try {
    const res = await llm(
      { promptVersion: 'probe.v1', system: 'Bạn đang được kiểm tra kết nối. Chỉ trả lời đúng hai chữ: OK', user: 'Kiểm tra kết nối', maxTokens: 1024 },
      { agent: 'extract', taskId: 'probe', level: 'normal' },
    );
    send({ type: 'probe', model: rec?.model ?? ai.models.extract, provider: rec?.provider ?? '', tokensIn: res.tokensIn, tokensOut: res.tokensOut, durationMs: rec?.durationMs ?? 0, reply: res.text.trim().slice(0, 200) });
  } catch (e) {
    send({ type: 'error', message: msg(e) });
  }
}

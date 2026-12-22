import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { ClaudeCodeProvider, type ClaudeCodeRun } from './claude-code';
import { AnthropicProvider, LlmRateLimitError, LlmUnavailableError } from './index';

const cli = (stdout: string, code = 0, stderr = ''): ClaudeCodeRun => async () => ({ code, stdout, stderr });
const errJson = (result: string) => JSON.stringify({ type: 'result', subtype: 'success', is_error: true, result });
const req = { system: 'S', user: 'U', maxTokens: 100 };

describe('ClaudeCodeProvider phân loại lỗi', () => {
  it('chưa cài CLI → không dùng được, nói cần cài', async () => {
    const p = new ClaudeCodeProvider({ run: cli('', 127, 'spawn claude ENOENT') });
    await expect(p.complete(req)).rejects.toThrow(LlmUnavailableError);
    await expect(p.complete(req)).rejects.toThrow(/Claude Code/);
  });

  it('chưa đăng nhập → không dùng được, nhắc đăng nhập', async () => {
    const p = new ClaudeCodeProvider({ run: cli(errJson('Not logged in · Please run /login'), 1) });
    await expect(p.complete(req)).rejects.toThrow(/đăng nhập/);
    await expect(p.complete(req)).rejects.toBeInstanceOf(LlmUnavailableError);
  });

  it('hết hạn mức gói Claude → 429, đọc giờ mở lại nếu có', async () => {
    const reset = Math.floor(Date.now() / 1000) + 120;
    const p = new ClaudeCodeProvider({ run: cli(errJson(`Claude AI usage limit reached|${reset}`), 1) });
    const e = await p.complete(req).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(LlmRateLimitError);
    expect((e as LlmRateLimitError).retryAfterMs).toBeGreaterThan(100_000);
  });

  it('chạm giới hạn 5 giờ hoặc tuần của gói (câu thật của CLI) → không dùng được tới giờ mở lại, báo giờ mở lại', async () => {
    const real = "You've hit your 5-hour limit · resets 1:40pm (Asia/Ho_Chi_Minh)";
    const p = new ClaudeCodeProvider({ run: cli(errJson(real), 1) });
    const e = await p.complete(req).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(LlmUnavailableError);
    expect((e as Error).message).toMatch(/hết hạn mức.*resets 1:40pm/s);
    const weekly = new ClaudeCodeProvider({ run: cli(errJson("You've hit your weekly limit · resets Mon 9am"), 1) });
    await expect(weekly.complete(req)).rejects.toBeInstanceOf(LlmUnavailableError);
  });

  it('API Error 429 → 429 không có giờ mở lại', async () => {
    const p = new ClaudeCodeProvider({ run: cli(errJson('API Error: 429 rate_limit_error'), 1) });
    const e = await p.complete(req).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(LlmRateLimitError);
    expect((e as LlmRateLimitError).retryAfterMs).toBeUndefined();
  });

  it('model không tồn tại hoặc không có quyền (câu thật của CLI) → không dùng được', async () => {
    const real = "There's an issue with the selected model (claude-haiku-9-9). It may not exist or you may not have access to it. Run --model to pick a different model.";
    const p = new ClaudeCodeProvider({ run: cli(errJson(real), 1) });
    await expect(p.complete(req)).rejects.toBeInstanceOf(LlmUnavailableError);
  });

  it('máy chủ quá tải → chờ rồi gọi lại (L-39)', async () => {
    await expect(new ClaudeCodeProvider({ run: cli(errJson('Overloaded'), 1) }).complete(req)).rejects.toBeInstanceOf(LlmRateLimitError);
  });

  it('lỗi khác vẫn là Error thường (làm lại được)', async () => {
    const p = new ClaudeCodeProvider({ run: cli(errJson('Execution error'), 1) });
    const e = await p.complete(req).catch((x: unknown) => x);
    expect(e).not.toBeInstanceOf(LlmUnavailableError);
    expect(e).not.toBeInstanceOf(LlmRateLimitError);
  });
});

type Params = Record<string, unknown>;
function fakeClient(result: { stop_reason?: string; throws?: unknown } = {}) {
  const calls: Params[] = [];
  const client = {
    messages: {
      stream(p: Params) {
        calls.push(p);
        return {
          finalMessage: async () => {
            if (result.throws) throw result.throws;
            return {
              content: [{ type: 'text', text: '{"ok":true}' }],
              stop_reason: result.stop_reason ?? 'end_turn',
              usage: { input_tokens: 10, cache_creation_input_tokens: 5, cache_read_input_tokens: 100, output_tokens: 7 },
            };
          },
        };
      },
    },
  };
  return { client: client as unknown as Anthropic, calls };
}

describe('AnthropicProvider', () => {
  it('system có prompt caching, không gửi temperature, token vào gồm cả phần cache', async () => {
    const f = fakeClient();
    const r = await new AnthropicProvider('claude-sonnet-5-5', 'k', f.client).complete(req);
    const p = f.calls[0]!;
    expect(p.temperature).toBeUndefined();
    expect(p.system).toEqual([{ type: 'text', text: 'S', cache_control: { type: 'ephemeral' } }]);
    expect(r.inputTokens).toBe(115);
    expect(r.outputTokens).toBe(7);
  });

  it('429 → LlmRateLimitError đọc retry-after (giây)', async () => {
    const throws = new Anthropic.RateLimitError(429, {}, 'rate limited', new Headers({ 'retry-after': '7' }));
    const e = await new AnthropicProvider('claude-sonnet-5-5', 'k', fakeClient({ throws }).client).complete(req).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(LlmRateLimitError);
    expect((e as LlmRateLimitError).retryAfterMs).toBe(7000);
  });

  it('sai key, không có quyền, model không tồn tại → không dùng được', async () => {
    for (const throws of [
      new Anthropic.AuthenticationError(401, {}, 'bad key', new Headers()),
      new Anthropic.PermissionDeniedError(403, {}, 'no access', new Headers()),
      new Anthropic.NotFoundError(404, {}, 'model not found', new Headers()),
    ]) {
      await expect(new AnthropicProvider('claude-sonnet-5-5', 'k', fakeClient({ throws }).client).complete(req)).rejects.toBeInstanceOf(LlmUnavailableError);
    }
  });

  it('model từ chối trả lời → không dùng được, không tự đổi model', async () => {
    await expect(new AnthropicProvider('claude-sonnet-5-5', 'k', fakeClient({ stop_reason: 'refusal' }).client).complete(req)).rejects.toBeInstanceOf(LlmUnavailableError);
  });
});

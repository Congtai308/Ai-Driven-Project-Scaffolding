import { MODEL_PRESETS, type LlmCallRecord } from '@aipco/contracts';
import { LlmRateLimitError, LlmUnavailableError, MemoryCache, type CompletionRequest, type LlmProvider } from '@aipco/llm';
import { describe, expect, it } from 'vitest';
import { createTeamLlm } from './llm-bridge';
import { AiUnavailableError, RateLimitError, type CallerInfo } from './types';

function fakeProviders(reply: (model: string, req: CompletionRequest) => Promise<{ text: string; inputTokens: number; outputTokens: number; truncated?: boolean }>) {
  const calls: { model: string; req: CompletionRequest }[] = [];
  const providerFor = (model: string): LlmProvider => ({
    name: 'claude-code',
    model,
    complete: async (req) => {
      calls.push({ model, req });
      return reply(model, req);
    },
  });
  return { providerFor, calls };
}

const ok = async () => ({ text: '{"a":1}', inputTokens: 100, outputTokens: 20 });
const who = (over: Partial<CallerInfo> = {}): CallerInfo => ({ agent: 'spec', taskId: 'spec', level: 'normal', ...over });
const req = { promptVersion: 'spec.v1', system: 'SYS', user: 'USER' };

describe('createTeamLlm', () => {
  it('dùng model của Agent theo Settings, ghi bản ghi lời gọi không chứa nội dung prompt', async () => {
    const f = fakeProviders(ok);
    const records: LlmCallRecord[] = [];
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor, onCall: (r) => records.push(r), now: () => 0 });
    const res = await llm(req, who({ agent: 'critic', taskId: 'review' }));
    expect(f.calls[0]?.model).toBe('claude-opus-5-6');
    expect(res).toEqual({ text: '{"a":1}', tokensIn: 100, tokensOut: 20, cacheHit: false });
    expect(records).toEqual([
      { at: new Date(0).toISOString(), taskId: 'review', agent: 'critic', provider: 'claude-code', model: 'claude-opus-5-6', promptVersion: 'spec.v1', tokensIn: 100, tokensOut: 20, cacheHit: false, durationMs: 0 },
    ]);
    expect(JSON.stringify(records)).not.toMatch(/SYS|USER/);
  });

  it('nấc "đổi model mạnh hơn" và "chia nhỏ" dùng model cấp kế tiếp', async () => {
    const f = fakeProviders(ok);
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor });
    await llm(req, who({ level: 'root-cause' }));
    await llm(req, who({ level: 'stronger-model' }));
    await llm(req, who({ level: 'split' }));
    expect(f.calls.map((c) => c.model)).toEqual(['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-opus-5-6']);
  });

  it('cùng model, phiên bản prompt và đầu vào thì dùng lại kết quả cũ, không tốn token', async () => {
    const f = fakeProviders(ok);
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor, cache: new MemoryCache() });
    await llm(req, who());
    const again = await llm(req, who());
    expect(f.calls).toHaveLength(1);
    expect(again).toEqual({ text: '{"a":1}', tokensIn: 0, tokensOut: 0, cacheHit: true });
    await llm({ ...req, promptVersion: 'spec.v2' }, who());
    expect(f.calls).toHaveLength(2);
  });

  it('output vẫn bị cắt ở trần cao nhất → lỗi thường (trượt lần thử để leo nấc chia nhỏ), không lưu cache', async () => {
    const f = fakeProviders(async () => ({ text: '{"a":', inputTokens: 1, outputTokens: 1, truncated: true }));
    const cache = new MemoryCache();
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor, cache });
    const e = await llm(req, who()).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(Error);
    expect(e).not.toBeInstanceOf(AiUnavailableError);
    expect((e as Error).message).toMatch(/bị cắt ở 128000 token/);
    expect(f.calls.map((c) => c.req.maxTokens)).toEqual([32_000, 64_000, 128_000]);
    await llm(req, who()).catch(() => undefined);
    expect(f.calls).toHaveLength(6);
  });

  it('việc chia nhỏ được (split): bị cắt là báo ngay kèm token đã tốn, không nới trần (L-46)', async () => {
    const f = fakeProviders(async () => ({ text: '{', inputTokens: 7, outputTokens: 9, truncated: true }));
    const e = await createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor })({ ...req, split: true }, who()).catch((x: unknown) => x);
    expect(e).toMatchObject({ name: 'OutputTruncatedError', tokensIn: 7, tokensOut: 9 });
    expect(f.calls).toHaveLength(1);
  });

  it('bị cắt thì gọi lại ngay với trần gấp đôi (L-24): 16 → 32 nghìn là xong, không trượt lần thử, có lưu cache', async () => {
    const f = fakeProviders(async (_m, r) => (r.maxTokens < 30_000 ? { text: '{"a":', inputTokens: 5, outputTokens: 16_000, truncated: true } : { text: '{"a":1}', inputTokens: 5, outputTokens: 20_000 }));
    const records: LlmCallRecord[] = [];
    const cache = new MemoryCache();
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor, cache, onCall: (r) => records.push(r), now: () => 0 });
    const res = await llm({ ...req, maxTokens: 16_000 }, who());
    expect(res.text).toBe('{"a":1}');
    expect(f.calls.map((c) => c.req.maxTokens)).toEqual([16_000, 32_000]);
    expect(records.map((r) => r.tokensOut)).toEqual([16_000, 20_000]);
    expect((await llm({ ...req, maxTokens: 16_000 }, who())).cacheHit).toBe(true);
  });

  it('token của lượt bị cắt vẫn cộng vào kết quả (ngân sách, chi phí không thiếu) (L-40)', async () => {
    const f = fakeProviders(async (_m, r) => ({ text: '{"a":1}', inputTokens: 5, outputTokens: 100, truncated: r.maxTokens < 30_000 }));
    const res = await createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor })({ ...req, maxTokens: 16_000 }, who());
    expect(res).toMatchObject({ tokensIn: 10, tokensOut: 200 });
  });

  it('fresh: bỏ qua kết quả trong cache nhưng vẫn lưu bản mới (L-36)', async () => {
    let n = 0;
    const f = fakeProviders(async () => ({ text: `{"a":${++n}}`, inputTokens: 1, outputTokens: 1 }));
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor, cache: new MemoryCache() });
    await llm(req, who());
    expect((await llm({ ...req, fresh: true }, who())).text).toBe('{"a":2}');
    expect(await llm(req, who())).toMatchObject({ text: '{"a":2}', cacheHit: true });
  });

  it('lời gọi lỗi hoặc bị cắt có báo onIssue để ghi log, không kèm nội dung prompt', async () => {
    const issues: unknown[] = [];
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: fakeProviders(async () => { throw new LlmRateLimitError('429', 3000); }).providerFor, onIssue: (x) => issues.push(x), now: () => 0 });
    await llm(req, who()).catch(() => undefined);
    expect(issues).toMatchObject([{ taskId: 'spec', kind: 'rate-limit', message: '429' }]);
    expect(JSON.stringify(issues)).not.toMatch(/SYS|USER/);
  });

  it('Dừng ngay: tín hiệu tới nhà cung cấp, lời gọi bị hủy không ghi thành lỗi AI, không gọi thêm (L-47)', async () => {
    const halt = new AbortController();
    const issues: unknown[] = [];
    const f = fakeProviders(async (_m, r) => { halt.abort(); expect(r.signal).toBe(halt.signal); throw new LlmRateLimitError('x'); });
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor, signal: halt.signal, onIssue: (i) => issues.push(i) });
    await expect(llm(req, who())).rejects.toThrow('Đã dừng theo yêu cầu');
    await expect(llm(req, who())).rejects.toThrow('Đã dừng theo yêu cầu');
    expect(f.calls).toHaveLength(1);
    expect(issues).toEqual([]);
  });

  it('nới khuôn mã R99 lên R100+: kết quả cache của khuôn cũ vẫn dùng được, không trả tiền lại (L-48)', async () => {
    const f = fakeProviders(ok);
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor, cache: new MemoryCache() });
    const sys = (p: string) => `schema {"pattern":${JSON.stringify(p)}}`;
    await llm({ ...req, system: sys('^R\\d{2}$') }, who());
    expect((await llm({ ...req, system: sys('^R\\d{2,}$') }, who())).cacheHit).toBe(true);
    expect(f.calls).toHaveLength(1);
  });

  it('trần Agent đặt quá cao được hạ về MAX_OUTPUT_TOKENS', async () => {
    const f = fakeProviders(ok);
    await createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor })({ ...req, maxTokens: 200_000 }, who());
    expect(f.calls[0]?.req.maxTokens).toBe(128_000);
  });

  it('429 → RateLimitError của Agent tổng; AI không dùng được → AiUnavailableError', async () => {
    const rl = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: fakeProviders(async () => { throw new LlmRateLimitError('x', 3000); }).providerFor });
    const e1 = await rl(req, who()).catch((x: unknown) => x);
    expect(e1).toBeInstanceOf(RateLimitError);
    expect((e1 as RateLimitError).retryAfterMs).toBe(3000);
    const un = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: fakeProviders(async () => { throw new LlmUnavailableError('chưa đăng nhập'); }).providerFor });
    await expect(un(req, who())).rejects.toThrow(new AiUnavailableError('chưa đăng nhập'));
    const at = new Date('2026-12-05T06:40:00.000Z');
    const lim = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: fakeProviders(async () => { throw new LlmUnavailableError('hết hạn mức', at); }).providerFor });
    const e3 = (await lim(req, who()).catch((x: unknown) => x)) as AiUnavailableError;
    expect(e3.resumeAt).toBe('2026-12-05T06:40:00.000Z');
  });

  it('Agent không dùng AI (Scaffold) gọi AI → AiUnavailableError', async () => {
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: fakeProviders(ok).providerFor });
    await expect(llm(req, who({ agent: 'scaffold' }))).rejects.toBeInstanceOf(AiUnavailableError);
  });
});

describe('createTeamLlm có ảnh', () => {
  it('chuyển ảnh xuống provider; ảnh khác thì không lấy cache của ảnh cũ', async () => {
    const f = fakeProviders(ok);
    const llm = createTeamLlm({ models: MODEL_PRESETS.balanced, providerFor: f.providerFor, cache: new MemoryCache() });
    const a = { mediaType: 'image/png' as const, base64: 'AAA' };
    await llm({ ...req, images: [a] }, who({ agent: 'ux', taskId: 'ux' }));
    expect(f.calls[0]?.req.images).toEqual([a]);
    const again = await llm({ ...req, images: [a] }, who({ agent: 'ux', taskId: 'ux' }));
    expect(again.cacheHit).toBe(true);
    const other = await llm({ ...req, images: [{ ...a, base64: 'BBB' }] }, who({ agent: 'ux', taskId: 'ux' }));
    expect(other.cacheHit).toBe(false);
  });
});

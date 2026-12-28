import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ClaudeCodeProvider, parseResetAt, timeoutFor, type ClaudeCodeRun } from './claude-code';
import { LlmRateLimitError, LlmUnavailableError } from './errors';
import { createProvider } from './index';

const okJson = (over: Record<string, unknown> = {}) => JSON.stringify({
  type: 'result', subtype: 'success', is_error: false, stop_reason: 'end_turn', result: '{"ok":true}',
  usage: { input_tokens: 2, cache_creation_input_tokens: 665, cache_read_input_tokens: 100, output_tokens: 15 },
  total_cost_usd: 0.0056, ...over,
});

function fakeRun(stdout: string, code = 0, stderr = '') {
  const calls: { args: string[]; stdin: string; env: Record<string, string | undefined>; system: string }[] = [];
  const run: ClaudeCodeRun = async (args, stdin, env) => {
    const sysFile = args[args.indexOf('--system-prompt-file') + 1]!;
    calls.push({ args, stdin, env, system: readFileSync(sysFile, 'utf8') });
    return { code, stdout, stderr };
  };
  return { run, calls };
}

describe('ClaudeCodeProvider', () => {
  it('gọi claude -p không công cụ, không cấu hình, system qua file, user qua stdin', async () => {
    const f = fakeRun(okJson());
    const p = new ClaudeCodeProvider({ run: f.run });
    await p.complete({ system: 'SYS', user: 'USER', maxTokens: 1000 });
    const { args, stdin, system } = f.calls[0]!;
    expect(args[0]).toBe('-p');
    const val = (k: string) => args[args.indexOf(k) + 1];
    expect(val('--output-format')).toBe('stream-json');
    expect(f.calls[0]!.env.DISABLE_PROMPT_CACHING).toBe('1');
    expect(val('--tools')).toBe('');
    expect(val('--setting-sources')).toBe('project');
    for (const flag of ['--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence']) expect(args).toContain(flag);
    expect(args).not.toContain('--model');
    expect(args.join(' ')).not.toMatch(/dangerously|bypassPermissions|--bare/);
    expect(system).toBe('SYS');
    expect(stdin).toBe('USER');
  });

  it('giới hạn token đầu ra theo maxTokens (CLAUDE_CODE_MAX_OUTPUT_TOKENS)', async () => {
    const f = fakeRun(okJson());
    await new ClaudeCodeProvider({ run: f.run }).complete({ system: 's', user: 'u', maxTokens: 16000 });
    expect(f.calls[0]!.env.CLAUDE_CODE_MAX_OUTPUT_TOKENS).toBe('16000');
  });

  it('LLM_MODEL đặt thì truyền --model', async () => {
    const f = fakeRun(okJson());
    await new ClaudeCodeProvider({ model: 'claude-sonnet-5-5', run: f.run }).complete({ system: 's', user: 'u', maxTokens: 10 });
    expect(f.calls[0]!.args[f.calls[0]!.args.indexOf('--model') + 1]).toBe('claude-sonnet-5-5');
  });

  it('đọc text, token (gồm cache), chi phí, bị cắt khi stop_reason = max_tokens', async () => {
    const r = await new ClaudeCodeProvider({ run: fakeRun(okJson()).run }).complete({ system: 's', user: 'u', maxTokens: 100 });
    expect(r).toMatchObject({ text: '{"ok":true}', inputTokens: 767, outputTokens: 15, truncated: false, costUsd: 0.0056 });
    const cut = await new ClaudeCodeProvider({ run: fakeRun(okJson({ stop_reason: 'max_tokens' })).run }).complete({ system: 's', user: 'u', maxTokens: 10 });
    expect(cut.truncated).toBe(true);
  });

  it('output_tokens vượt maxTokens (CLI tự viết tiếp, result chỉ còn lượt cuối) → coi là bị cắt', async () => {
    const r = await new ClaudeCodeProvider({ run: fakeRun(okJson({ result: '"items":[1]}', usage: { input_tokens: 5, output_tokens: 40631 } })).run }).complete({ system: 's', user: 'u', maxTokens: 32000 });
    expect(r.truncated).toBe(true);
  });

  it('CLI báo "exceeded the N output token maximum" → bị cắt, không phải lỗi lạ (L-24)', async () => {
    const msg = "API Error: Claude's response exceeded the 16000 output token maximum. To configure this behavior, set the CLAUDE_CODE_MAX_OUTPUT_TOKENS environment variable.";
    const r = await new ClaudeCodeProvider({ run: fakeRun(okJson({ is_error: true, result: msg, usage: { input_tokens: 9, output_tokens: 16000 } })).run }).complete({ system: 's', user: 'u', maxTokens: 16000 });
    expect(r).toMatchObject({ text: '', truncated: true, outputTokens: 16000 });
    const r2 = await new ClaudeCodeProvider({ run: fakeRun('', 1, msg).run }).complete({ system: 's', user: 'u', maxTokens: 16000 });
    expect(r2.truncated).toBe(true);
  });

  it('mặc định dùng đăng nhập Claude: không truyền ANTHROPIC_API_KEY sang CLI', async () => {
    const saved = process.env.ANTHROPIC_API_KEY;
    process.env.ANTHROPIC_API_KEY = 'sk-test';
    try {
      const f = fakeRun(okJson());
      await new ClaudeCodeProvider({ run: f.run }).complete({ system: 's', user: 'u', maxTokens: 10 });
      expect(f.calls[0]!.env.ANTHROPIC_API_KEY).toBeUndefined();
      const g = fakeRun(okJson());
      await new ClaudeCodeProvider({ run: g.run, apiKey: 'sk-cfg' }).complete({ system: 's', user: 'u', maxTokens: 10 });
      expect(g.calls[0]!.env.ANTHROPIC_API_KEY).toBe('sk-cfg');
    } finally {
      if (saved === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = saved;
    }
  });

  it('CLI báo lỗi (is_error) → ném lỗi kèm lý do', async () => {
    const p = new ClaudeCodeProvider({ run: fakeRun(okJson({ is_error: true, subtype: 'error_during_execution', result: 'Invalid API key · Please run /login' })).run });
    await expect(p.complete({ system: 's', user: 'u', maxTokens: 10 })).rejects.toThrow(/Please run \/login/);
  });

  it('mất mạng (ENOTFOUND, không tới được máy chủ) → LlmUnavailableError "Mất kết nối mạng", không làm lại', async () => {
    const p = new ClaudeCodeProvider({ run: fakeRun(okJson({ is_error: true, subtype: 'error_during_execution', result: "API Error: Can't reach the API server — check your internet or DNS (ENOTFOUND)" })).run });
    const e = await p.complete({ system: 's', user: 'u', maxTokens: 10 }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(LlmUnavailableError);
    expect((e as Error).message).toMatch(/Mất kết nối mạng/);
  });

  it('máy chủ quá tải (529, 500, 503) → LlmRateLimitError: chờ rồi gọi lại, không tính Agent làm sai (L-39)', async () => {
    for (const result of ['API Error: 529 {"type":"overloaded_error","message":"Overloaded"}', 'API Error: 500 Internal server error', 'API Error: 503 Service Unavailable']) {
      const p = new ClaudeCodeProvider({ run: fakeRun(okJson({ is_error: true, result })).run });
      await expect(p.complete({ system: 's', user: 'u', maxTokens: 10 })).rejects.toBeInstanceOf(LlmRateLimitError);
    }
  });

  it('giới hạn thời gian theo trần token: 64 nghìn token đủ giờ viết xong ở 50 token/giây (L-38)', () => {
    expect(timeoutFor(4_000)).toBe(10 * 60_000);
    expect(timeoutFor(64_000)).toBeGreaterThanOrEqual((64_000 / 50) * 1000);
  });

  it('hết hạn mức 5 giờ có giờ mở lại → LlmUnavailableError mang resumeAt', async () => {
    const p = new ClaudeCodeProvider({ run: fakeRun(okJson({ is_error: true, subtype: 'error_during_execution', result: "You've hit your 5-hour limit · resets 1:40pm" })).run });
    const e = (await p.complete({ system: 's', user: 'u', maxTokens: 10 }).catch((x: unknown) => x)) as LlmUnavailableError;
    expect(e).toBeInstanceOf(LlmUnavailableError);
    expect(e.resumeAt).toBeInstanceOf(Date);
    expect(e.resumeAt!.getHours()).toBe(13);
    expect(e.resumeAt!.getMinutes()).toBe(40);
  });

  it('CLI thoát lỗi, không có JSON → ném lỗi kèm stderr', async () => {
    const p = new ClaudeCodeProvider({ run: fakeRun('', 1, 'claude: command not found').run });
    await expect(p.complete({ system: 's', user: 'u', maxTokens: 10 })).rejects.toThrow(/command not found/);
  });

  it('createProvider("claude-code") không cần API key hay LLM_MODEL', () => {
    const p = createProvider({ provider: 'claude-code' });
    expect(p.name).toBe('claude-code');
    expect(p.model).toBe('claude-code');
  });
});

describe('ClaudeCodeProvider gửi ảnh (Agent UX/UI tự nhìn mockup)', () => {
  const img = { mediaType: 'image/jpeg' as const, base64: 'QUJD' };
  const stream = (over: Record<string, unknown> = {}) => [JSON.stringify({ type: 'system', subtype: 'init' }), okJson(over)].join('\n');

  it('có ảnh: stdin là một dòng stream-json với khối text và image, đọc dòng result cuối', async () => {
    const f = fakeRun(stream({ result: '<notes>x</notes>' }));
    const r = await new ClaudeCodeProvider({ run: f.run }).complete({ system: 's', user: 'XEM ANH', maxTokens: 64000, images: [img] });
    const { args, stdin } = f.calls[0]!;
    const val = (k: string) => args[args.indexOf(k) + 1];
    expect(val('--input-format')).toBe('stream-json');
    expect(val('--output-format')).toBe('stream-json');
    expect(args).toContain('--verbose');
    const msg = JSON.parse(stdin.trim());
    expect(msg).toEqual({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'XEM ANH' }, { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } }] } });
    expect(r.text).toBe('<notes>x</notes>');
    expect(r.outputTokens).toBe(15);
  });

  it('không ảnh: user qua stdin nguyên văn', async () => {
    const f = fakeRun(okJson());
    await new ClaudeCodeProvider({ run: f.run }).complete({ system: 's', user: 'u', maxTokens: 10, images: [] });
    const { args, stdin } = f.calls[0]!;
    expect(args).not.toContain('--input-format');
    expect(stdin).toBe('u');
  });

  it('đọc hạn mức gói thật từ rate_limit_event và chi phí của lời gọi (L-50)', async () => {
    const lines = [
      { type: 'system', subtype: 'init' },
      { type: 'rate_limit_event', rate_limit_info: { unifiedWindows: { five_hour: { utilization: 0.04 }, seven_day: { utilization: 0.245 } } } },
      { type: 'assistant', message: {} },
      { type: 'result', subtype: 'success', is_error: false, result: '{"a":1}', total_cost_usd: 0.5, usage: { input_tokens: 10, cache_read_input_tokens: 5, output_tokens: 3 } },
    ].map((x) => JSON.stringify(x)).join('\n');
    const r = await new ClaudeCodeProvider({ run: async () => ({ code: 0, stdout: `${lines}\nrác\n`, stderr: '' }) }).complete({ system: 's', user: 'u', maxTokens: 10 });
    expect(r).toMatchObject({ text: '{"a":1}', inputTokens: 15, outputTokens: 3, cacheReadTokens: 5, costUsd: 0.5, quota: { fiveHour: 4, week: 24.5 } });
  });
});

describe('parseResetAt (giờ mở lại của gói Claude, giờ máy)', () => {
  const at = (h: number, m = 0, day = 5) => new Date(2026, 11, day, h, m, 0, 0);
  it('"resets 1:40pm" lúc 10:00 → 13:40 hôm nay; lúc 14:00 → 13:40 hôm sau', () => {
    expect(parseResetAt("You've hit your 5-hour limit · resets 1:40pm", at(10))).toEqual(at(13, 40));
    expect(parseResetAt("You've hit your 5-hour limit · resets 1:40pm", at(14))).toEqual(at(13, 40, 6));
  });
  it('"resets 9am", "resets 12am", "resets 12:30pm"', () => {
    expect(parseResetAt('resets 9am', at(8))).toEqual(at(9));
    expect(parseResetAt('resets 12am', at(8))).toEqual(at(0, 0, 6));
    expect(parseResetAt('resets 12:30pm', at(8))).toEqual(at(12, 30));
  });
  it('"resets Mon 9am" → thứ Hai gần nhất 09:00 (05/12/2026 là thứ Bảy)', () => {
    expect(parseResetAt("You've hit your weekly limit · resets Mon 9am", at(10))).toEqual(at(9, 0, 7));
  });
  it('kèm múi giờ trong ngoặc vẫn đọc được giờ', () => {
    expect(parseResetAt('resets 3pm (Asia/Saigon)', at(10))).toEqual(at(15));
  });
  it('mẫu lạ → undefined', () => {
    expect(parseResetAt('You have hit a limit', at(10))).toBeUndefined();
    expect(parseResetAt('resets soon', at(10))).toBeUndefined();
  });
});

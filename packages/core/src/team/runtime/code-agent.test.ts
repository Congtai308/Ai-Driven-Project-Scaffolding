import { describe, expect, it } from 'vitest';
import { claudeCodeAgent, type AgentProcess } from './code-agent';

const result = (o: Record<string, unknown>) =>
  [
    JSON.stringify({ type: 'system', subtype: 'init', session_id: 's-1' }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'đang sửa' }] } }),
    JSON.stringify({ type: 'result', subtype: 'success', is_error: false, session_id: 's-1', result: 'xong\n{"fixed":[],"designIssue":null}', usage: { input_tokens: 10, cache_creation_input_tokens: 5, cache_read_input_tokens: 100, output_tokens: 7 }, ...o }),
  ].join('\n');

function capture(stdout: string, code = 0, stderr = '') {
  const seen: { args: string[]; stdin: string; env: Record<string, string | undefined>; cwd: string }[] = [];
  const run: AgentProcess = async (args, stdin, env, cwd) => {
    seen.push({ args, stdin, env, cwd });
    return { code, stdout, stderr };
  };
  return { seen, run };
}

const base = { cwd: 'D:/du an/khung', prompt: 'Sửa lỗi lint', allow: ['Read', 'Edit', 'Bash(npm run lint:*)'], deny: ['Edit(docs/**)'], timeoutMs: 60_000 };

describe('claudeCodeAgent: Claude Code có công cụ, chạy trong thư mục khung', () => {
  it('đối số: stream-json, acceptEdits, quyền tường minh, không MCP; prompt qua stdin', async () => {
    const c = capture(result({}));
    const agent = claudeCodeAgent({ mode: 'subscription', run: c.run });
    const r = await agent.run({ ...base, model: 'claude-sonnet-5-5' });
    const a = c.seen[0]!.args;
    expect(a.slice(0, 1)).toEqual(['-p']);
    expect(a.join(' ')).toContain('--output-format stream-json --verbose');
    expect(a.join(' ')).toContain('--permission-mode acceptEdits');
    expect(a).toContain('--strict-mcp-config');
    expect(a[a.indexOf('--allowedTools') + 1]).toBe('Read,Edit,Bash(npm run lint:*)');
    expect(a[a.indexOf('--disallowedTools') + 1]).toBe('Edit(docs/**)');
    expect(a[a.indexOf('--model') + 1]).toBe('claude-sonnet-5-5');
    expect(a).not.toContain('--resume');
    // Không nạp settings của khung: hook metrics của khung không chạy trong phiên sửa, quyền chỉ là allow/deny truyền vào.
    expect(a[a.indexOf('--setting-sources') + 1]).toBe('local');
    expect(c.seen[0]!.stdin).toBe('Sửa lỗi lint');
    expect(c.seen[0]!.cwd).toBe('D:/du an/khung');
    expect(r).toEqual({ code: 0, text: 'xong\n{"fixed":[],"designIssue":null}', sessionId: 's-1', tokensIn: 115, tokensOut: 7, limited: false, unavailable: null });
  });

  it('resume phiên cũ; subscription xóa ANTHROPIC_API_KEY, apiKey thì đặt', async () => {
    const c1 = capture(result({}));
    await claudeCodeAgent({ mode: 'subscription', run: c1.run }).run({ ...base, resume: 's-0' });
    expect(c1.seen[0]!.args[c1.seen[0]!.args.indexOf('--resume') + 1]).toBe('s-0');
    expect(c1.seen[0]!.env.ANTHROPIC_API_KEY).toBeUndefined();
    const c2 = capture(result({}));
    await claudeCodeAgent({ mode: 'apiKey', apiKey: 'sk-test', run: c2.run }).run(base);
    expect(c2.seen[0]!.env.ANTHROPIC_API_KEY).toBe('sk-test');
  });

  it('hết hạn mức gói: limited true', async () => {
    const c = capture(result({ is_error: true, result: "You've hit your 5-hour limit · resets 1:40pm" }), 1);
    expect((await claudeCodeAgent({ mode: 'subscription', run: c.run }).run(base)).limited).toBe(true);
  });

  it('chưa cài CLI, chưa đăng nhập, mất mạng: unavailable có câu hướng dẫn', async () => {
    const missing = await claudeCodeAgent({ mode: 'subscription', run: capture('', 127, 'spawn claude ENOENT').run }).run(base);
    expect(missing.unavailable).toContain('Chưa cài Claude Code CLI');
    const login = await claudeCodeAgent({ mode: 'subscription', run: capture(result({ is_error: true, result: 'Invalid API key · Please run /login' }), 1).run }).run(base);
    expect(login.unavailable).toContain('đăng nhập');
    const net = await claudeCodeAgent({ mode: 'subscription', run: capture('', 1, "API Error: Can't reach the API server (ENOTFOUND)").run }).run(base);
    expect(net.unavailable).toContain('mạng');
    expect((await claudeCodeAgent({ mode: 'subscription', run: capture(result({})).run }).run(base)).unavailable).toBeNull();
  });

  it('không có dòng result (CLI lỗi): text là stderr, sessionId null', async () => {
    const c = capture('', 127, 'spawn claude ENOENT');
    expect(await claudeCodeAgent({ mode: 'subscription', run: c.run }).run(base)).toMatchObject({ code: 127, text: 'spawn claude ENOENT', sessionId: null, tokensIn: 0 });
  });
});

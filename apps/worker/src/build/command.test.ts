import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildAgentCommand, readPackPermissions } from './command';
import { BuildEnv } from './config';

const perms = { allow: ['Bash(npm run:*)', 'Bash(git add:*)'], deny: ['Bash(git push:*)', 'Edit(acceptance/**)'] };
const pairValue = (args: string[], flag: string) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};

describe('buildAgentCommand', () => {
  it('dựng lệnh claude không tương tác với đủ cờ an toàn', () => {
    const { cmd, args } = buildAgentCommand(BuildEnv.parse({}), { usingApiKey: false, permissions: perms });
    expect(cmd).toBe('claude');
    expect(args.slice(0, 2)).toEqual(['-p', 'Đọc PROMPT.md và thực hiện']);
    expect(pairValue(args, '--output-format')).toBe('stream-json');
    expect(pairValue(args, '--setting-sources')).toBe('project,local');
    expect(pairValue(args, '--permission-mode')).toBe('acceptEdits');
    expect(pairValue(args, '--permission-prompts')).toBe('none');
    expect(args).toContain('--verbose');
    expect(args).toContain('--strict-mcp-config');
    expect(pairValue(args, '--allowedTools')).toBe('Bash(npm run:*),Bash(git add:*)');
    expect(pairValue(args, '--disallowedTools')).toBe('Bash(git push:*),Edit(acceptance/**)');
  });

  it('không bao giờ có cờ bỏ qua quyền', () => {
    const { args } = buildAgentCommand(BuildEnv.parse({ BUILD_MODEL: 'claude-sonnet-5-5', BUILD_BUDGET_USD: '5' }), { usingApiKey: true, permissions: perms });
    expect(args.join(' ')).not.toMatch(/dangerously|bypassPermissions/);
  });

  it('thêm --model khi đặt BUILD_MODEL', () => {
    const { args } = buildAgentCommand(BuildEnv.parse({ BUILD_MODEL: 'claude-sonnet-5-5' }), { usingApiKey: false, permissions: perms });
    expect(pairValue(args, '--model')).toBe('claude-sonnet-5-5');
  });

  it('chỉ thêm --max-budget-usd khi dùng API key', () => {
    const env = BuildEnv.parse({ BUILD_BUDGET_USD: '5' });
    expect(pairValue(buildAgentCommand(env, { usingApiKey: true, permissions: perms }).args, '--max-budget-usd')).toBe('5');
    expect(buildAgentCommand(env, { usingApiKey: false, permissions: perms }).args).not.toContain('--max-budget-usd');
  });

  it('bỏ cờ allow/deny khi gói không có quyền nào', () => {
    const { args } = buildAgentCommand(BuildEnv.parse({}), { usingApiKey: false, permissions: { allow: [], deny: [] } });
    expect(args).not.toContain('--allowedTools');
    expect(args).not.toContain('--disallowedTools');
  });

  it('BUILD_AGENT_CMD thay thế lệnh claude (Agent giả)', () => {
    const { cmd, args } = buildAgentCommand(BuildEnv.parse({ BUILD_AGENT_CMD: 'node fake.mjs --x' }), { usingApiKey: false, permissions: perms });
    expect(cmd).toBe('node');
    expect(args).toEqual(['fake.mjs', '--x']);
  });

  it('env không lộ biến của AIPSO, có CI=1', () => {
    const saved = { ...process.env };
    Object.assign(process.env, { DATABASE_URL: 'postgres://x', REDIS_URL: 'redis://x', ANTHROPIC_API_KEY: 'k', OPENAI_API_KEY: 'o', LLM_PROVIDER: 'mock' });
    try {
      const off = buildAgentCommand(BuildEnv.parse({}), { usingApiKey: false, permissions: perms }).env;
      expect(off.CI).toBe('1');
      for (const k of ['DATABASE_URL', 'REDIS_URL', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'LLM_PROVIDER']) expect(off[k]).toBeUndefined();
      const on = buildAgentCommand(BuildEnv.parse({}), { usingApiKey: true, permissions: perms }).env;
      expect(on.ANTHROPIC_API_KEY).toBe('k');
      expect(on.DATABASE_URL).toBeUndefined();
    } finally {
      process.env = saved;
    }
  });
});

describe('readPackPermissions', () => {
  it('đọc allow/deny từ .claude/settings.json của gói', () => {
    const dir = mkdtempSync(join(tmpdir(), 'perm-'));
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'settings.json'), JSON.stringify({ permissions: perms, hooks: {} }));
    expect(readPackPermissions(dir)).toEqual(perms);
  });

  it('trả mảng rỗng khi thiếu file', () => {
    expect(readPackPermissions(mkdtempSync(join(tmpdir(), 'perm-')))).toEqual({ allow: [], deny: [] });
  });
});

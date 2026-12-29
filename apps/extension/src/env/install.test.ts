import { ToExtension } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderEnv } from '../webview/env-view.js';
import { installCommand } from './install.js';

const check = (id: string, status: string, installable: boolean, hint: string | null = null) => ({ id, label: id, required: 'x', found: null, status, installable, hint });
const env = (checks: ReturnType<typeof check>[]) => ({ checkedAt: '2026-12-30T00:00:00.000Z', checks }) as never;

describe('nút Cài giúp tôi (S2-132)', () => {
  it('thiếu Node, Git, Claude Code thì nút bấm được và gửi đúng thông điệp', () => {
    const html = renderEnv(env([check('node', 'missing', true), check('git', 'missing', true), check('claude', 'missing', true)]), null);
    for (const a of ['env.installNode', 'env.installGit', 'env.installClaude']) {
      expect(html).toContain(`data-action="${a}"`);
      expect(ToExtension.safeParse({ type: a }).success).toBe(true);
    }
    expect(html).not.toContain('disabled title="Chưa có');
  });

  it('đã cài Claude Code mà chưa đăng nhập thì có nút Đăng nhập Claude; dùng API key hoặc đã đạt thì không', () => {
    const login = 'data-action="env.login"';
    expect(renderEnv(env([check('claude', 'ok', true), check('ai', 'missing', false, 'Chưa đăng nhập Claude. Chạy "claude auth login".')]), null)).toContain(login);
    expect(renderEnv(env([check('claude', 'ok', true), check('ai', 'missing', false, 'Chưa có API key.')]), null)).not.toContain(login);
    expect(renderEnv(env([check('claude', 'ok', true), check('ai', 'ok', false)]), null)).not.toContain(login);
    expect(ToExtension.safeParse({ type: 'env.login' }).success).toBe(true);
  });

  it('lệnh cài cố định, đúng gói, không tự đồng ý điều khoản thay người dùng, có đường lui khi máy không có winget', () => {
    expect(installCommand('node')).toContain('winget install -e --id OpenJS.NodeJS.22');
    expect(installCommand('node')).toContain('nodejs.org');
    expect(installCommand('git')).toContain('winget install -e --id Git.Git');
    expect(installCommand('git')).toContain('git-scm.com');
    expect(installCommand('claude')).toContain('winget install -e --id Anthropic.ClaudeCode');
    expect(installCommand('claude')).toContain('https://claude.ai/install.ps1');
    expect(installCommand('login')).toContain('claude auth login');
    for (const t of ['node', 'git', 'claude', 'login'] as const) {
      expect(installCommand(t)).not.toContain('--accept');
      expect(installCommand(t)).not.toContain('\n');
    }
  });
});

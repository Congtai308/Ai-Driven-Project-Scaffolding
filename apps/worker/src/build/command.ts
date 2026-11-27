import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BuildEnvT } from './config';

export const BUILD_PROMPT = 'Đọc PROMPT.md và thực hiện';

export interface PackPermissions { allow: string[]; deny: string[] }

/** Biến môi trường của AIPSO không được lọt vào tiến trình Build Agent. */
const AIPSO_ENV = /^(DATABASE_URL|REDIS_URL|RUNS_DIR|LLM_.*|OPENAI_API_KEY|ANTHROPIC_API_KEY|MOCK_DELAY_MS|WORKER_CONCURRENCY|BUILD_.*|BUILDS_DIR|CLAUDE_BIN|API_PUBLIC_URL|WEB_ORIGIN|PORT)$/;

/**
 * Quyền lệnh của gói. Spike 24/11: thư mục build mới chưa "trusted" nên Claude Code bỏ qua allow list
 * trong .claude/settings.json → phải truyền lại qua --allowedTools/--disallowedTools.
 */
export function readPackPermissions(dir: string): PackPermissions {
  try {
    const s = JSON.parse(readFileSync(join(dir, '.claude', 'settings.json'), 'utf8')) as { permissions?: Partial<PackPermissions> };
    return { allow: s.permissions?.allow ?? [], deny: s.permissions?.deny ?? [] };
  } catch {
    return { allow: [], deny: [] };
  }
}

/** Lệnh chạy Build Agent (spec 5.3). Không bao giờ bỏ qua kiểm tra quyền. */
export function buildAgentCommand(env: BuildEnvT, opts: { usingApiKey: boolean; permissions: PackPermissions }): { cmd: string; args: string[]; env: Record<string, string> } {
  const childEnv: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined || AIPSO_ENV.test(k)) continue;
    childEnv[k] = v;
  }
  if (opts.usingApiKey && process.env.ANTHROPIC_API_KEY) childEnv.ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
  childEnv.CI = '1';

  if (env.BUILD_AGENT_CMD) {
    const [cmd, ...args] = env.BUILD_AGENT_CMD.split(/\s+/).filter(Boolean);
    return { cmd: cmd!, args, env: childEnv };
  }

  const args = [
    '-p', BUILD_PROMPT,
    '--output-format', 'stream-json',
    '--verbose',
    '--setting-sources', 'project,local',
    '--strict-mcp-config',
    '--permission-mode', 'acceptEdits',
    '--permission-prompts', 'none',
  ];
  if (opts.permissions.allow.length) args.push('--allowedTools', opts.permissions.allow.join(','));
  if (opts.permissions.deny.length) args.push('--disallowedTools', opts.permissions.deny.join(','));
  if (env.BUILD_MODEL) args.push('--model', env.BUILD_MODEL);
  if (opts.usingApiKey && env.BUILD_BUDGET_USD) args.push('--max-budget-usd', String(env.BUILD_BUDGET_USD));
  return { cmd: env.CLAUDE_BIN, args, env: childEnv };
}

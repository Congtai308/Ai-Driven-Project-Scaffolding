import { spawn, spawnSync } from 'node:child_process';
import { CLAUDE_CLI_PATTERNS } from '@aipco/llm';

/** Một phiên Claude Code có công cụ trong thư mục khung (Agent sửa khung, Build Agent). */
export interface CodeAgentRun {
  cwd: string;
  prompt: string;
  /** Công cụ cho phép / cấm, truyền tường minh (thư mục mới chưa "tin cậy" nên Claude Code bỏ qua settings.json). */
  allow: string[];
  deny: string[];
  model?: string;
  /** Tiếp tục đúng phiên trước (sửa tiếp theo log). */
  resume?: string;
  timeoutMs: number;
  signal?: AbortSignal;
}

export interface CodeAgentResult {
  code: number;
  /** Câu trả lời cuối của Agent (hoặc stderr khi CLI lỗi). */
  text: string;
  sessionId: string | null;
  tokensIn: number;
  tokensOut: number;
  /** Hết hạn mức gói Claude hoặc bị giới hạn tần suất: Agent tổng tạm dừng rồi chạy tiếp. */
  limited: boolean;
}

export interface CodeAgent {
  run(o: CodeAgentRun): Promise<CodeAgentResult>;
}

/** Chạy CLI: tách ra để test không gọi Claude thật. */
export type AgentProcess = (
  args: string[],
  stdin: string,
  env: Record<string, string | undefined>,
  cwd: string,
  o: { timeoutMs: number; signal?: AbortSignal },
) => Promise<{ code: number; stdout: string; stderr: string }>;

function spawnProcess(bin: string): AgentProcess {
  return (args, stdin, env, cwd, o) =>
    new Promise((resolve) => {
      const child = spawn(bin, args, { cwd, env: env as NodeJS.ProcessEnv, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      const kill = () => {
        if (child.exitCode !== null || child.pid === undefined) return;
        if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
        else child.kill('SIGKILL');
      };
      const timer = setTimeout(() => {
        stderr += `\nQuá thời gian ${Math.round(o.timeoutMs / 1000)} giây, đã dừng phiên Claude Code.`;
        kill();
      }, o.timeoutMs);
      o.signal?.addEventListener('abort', kill, { once: true });
      child.stdout.setEncoding('utf8').on('data', (s: string) => (stdout += s));
      child.stderr.setEncoding('utf8').on('data', (s: string) => (stderr += s));
      const done = (code: number) => {
        clearTimeout(timer);
        o.signal?.removeEventListener('abort', kill);
        resolve({ code, stdout, stderr });
      };
      child.on('error', (e) => {
        stderr += e.message;
        done(127);
      });
      child.on('close', (code) => done(code ?? 1));
      child.stdin.end(stdin, 'utf8');
    });
}

interface ResultLine {
  type?: string;
  is_error?: boolean;
  result?: string;
  session_id?: string;
  usage?: { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number };
}

export function claudeCodeAgent(o: { mode: 'subscription' | 'apiKey'; apiKey?: string; bin?: string; run?: AgentProcess }): CodeAgent {
  const run = o.run ?? spawnProcess(o.bin ?? 'claude');
  return {
    async run(r) {
      const args = ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--strict-mcp-config', '--setting-sources', 'project,local'];
      if (r.allow.length) args.push('--allowedTools', r.allow.join(','));
      if (r.deny.length) args.push('--disallowedTools', r.deny.join(','));
      if (r.model) args.push('--model', r.model);
      if (r.resume) args.push('--resume', r.resume);
      const env: Record<string, string | undefined> = { ...process.env, CI: '1', ANTHROPIC_API_KEY: o.mode === 'apiKey' ? o.apiKey : undefined };
      for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];

      const out = await run(args, r.prompt, env, r.cwd, { timeoutMs: r.timeoutMs, signal: r.signal });
      const res = out.stdout
        .split('\n')
        .map((l) => {
          try {
            return JSON.parse(l) as ResultLine;
          } catch {
            return null;
          }
        })
        .filter((x): x is ResultLine => x?.type === 'result')
        .pop();
      const text = res?.result ?? out.stderr.trim();
      const u = res?.usage ?? {};
      const { LIMIT, PLAN_LIMIT } = CLAUDE_CLI_PATTERNS;
      return {
        code: out.code,
        text,
        sessionId: res?.session_id ?? null,
        tokensIn: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
        tokensOut: u.output_tokens ?? 0,
        limited: (out.code !== 0 || !!res?.is_error) && (PLAN_LIMIT.test(text) || LIMIT.test(text)),
      };
    },
  };
}

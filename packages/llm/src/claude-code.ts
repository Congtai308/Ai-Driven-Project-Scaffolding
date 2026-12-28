import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LlmRateLimitError, LlmUnavailableError } from './errors';
import type { CompletionRequest, CompletionResult, LlmProvider, PlanQuota } from './index';

/** Chạy CLI: trả mã thoát + stdout/stderr. Tách ra để test không gọi Claude thật. */
export type ClaudeCodeRun = (args: string[], stdin: string, env: Record<string, string | undefined>, cwd: string, signal?: AbortSignal) => Promise<{ code: number; stdout: string; stderr: string }>;

export interface ClaudeCodeOptions {
  /** Model ID chính xác; bỏ trống = model mặc định của Claude Code. */
  model?: string;
  /** Đường dẫn CLI (mặc định `claude`). */
  bin?: string;
  /** Chỉ đặt khi muốn Claude Code tính tiền qua API key; mặc định dùng đăng nhập Claude trên máy. */
  apiKey?: string;
  timeoutMs?: number;
  run?: ClaudeCodeRun;
}

interface CliJson {
  type?: string;
  is_error?: boolean;
  subtype?: string;
  stop_reason?: string;
  result?: string;
  total_cost_usd?: number;
  usage?: { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number };
}

interface QuotaLine {
  type?: string;
  rate_limit_info?: { unifiedWindows?: { five_hour?: { utilization?: number }; seven_day?: { utilization?: number } } };
}

/**
 * Đọc đầu ra của CLI: mỗi dòng một JSON (stream-json) hoặc một JSON duy nhất (json). Lấy dòng kết quả cuối và mức hạn mức gói
 * Anthropic báo kèm (rate_limit_event). Dòng lạ bỏ qua.
 */
export function readCliOutput(stdout: string): { result?: CliJson; quota?: PlanQuota } {
  const rows = stdout.split('\n').flatMap((l) => {
    if (!l.trim()) return [];
    try { return [JSON.parse(l) as CliJson & QuotaLine]; } catch { return []; }
  });
  if (!rows.length) {
    try { return { result: JSON.parse(stdout) as CliJson }; } catch { return {}; }
  }
  const w = rows.filter((r) => r?.type === 'rate_limit_event').pop()?.rate_limit_info?.unifiedWindows;
  const pct = (x?: number) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x * 1000) / 10 : undefined);
  const fiveHour = pct(w?.five_hour?.utilization);
  const week = pct(w?.seven_day?.utilization);
  const quota = { ...(fiveHour !== undefined ? { fiveHour } : {}), ...(week !== undefined ? { week } : {}) };
  const result = rows.filter((r) => r && typeof r === 'object' && (r.type === 'result' || (r.type === undefined && (r.result !== undefined || r.usage !== undefined)))).pop();
  return { ...(result ? { result } : {}), ...(Object.keys(quota).length ? { quota } : {}) };
}

/**
 * Giới hạn thời gian một lời gọi theo trần token đầu ra (L-38). Đo thật: opus khoảng 114 token/giây, nên 64 nghìn token mất
 * hơn 9 phút; mức cố định 10 phút cắt ngang lời gọi sắp xong. Tính theo 50 token/giây cộng 2 phút, tối thiểu 10 phút.
 */
export const timeoutFor = (maxTokens: number): number => Math.max(10 * 60_000, (maxTokens / 50) * 1000 + 2 * 60_000);

function defaultRun(bin: string, fixedMs?: number): ClaudeCodeRun {
  return (args, stdin, env, cwd, signal) => new Promise((resolve) => {
    const timeoutMs = fixedMs ?? timeoutFor(Number(env.CLAUDE_CODE_MAX_OUTPUT_TOKENS) || 0);
    const child = spawn(bin, args, { cwd, env: env as NodeJS.ProcessEnv, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    // Dừng cả cây tiến trình: trên Windows `claude` có thể mở tiến trình con, giết mỗi tiến trình cha thì con vẫn chạy ngầm tốn token.
    const kill = () => {
      if (child.exitCode !== null || child.pid === undefined) return;
      if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
      else child.kill('SIGKILL');
    };
    signal?.addEventListener('abort', kill, { once: true });
    const timer = setTimeout(() => { stderr += `\nQuá thời gian ${Math.round(timeoutMs / 1000)} giây`; kill(); }, timeoutMs);
    const end = () => { clearTimeout(timer); signal?.removeEventListener('abort', kill); };
    child.stdout.setEncoding('utf8').on('data', (s: string) => { stdout += s; });
    child.stderr.setEncoding('utf8').on('data', (s: string) => { stderr += s; });
    child.on('error', (err) => { end(); resolve({ code: 127, stdout, stderr: `${stderr}${err.message}` }); });
    child.on('close', (code) => { end(); resolve({ code: code ?? 1, stdout, stderr }); });
    child.stdin.end(stdin, 'utf8');
  });
}

const LOGIN = /not logged in|\/login|invalid api key|authentication|unauthori[sz]ed|oauth token/i;
const LIMIT = /usage limit|rate.?limit|\b429\b/i;
/** "You've hit your 5-hour limit · resets 1:40pm", "You've hit your weekly limit · resets Mon 9am". */
const PLAN_LIMIT = /hit your [\w -]{0,20}limit/i;
/** Mất mạng: "Can't reach the API server … (ENOTFOUND)", ECONNRESET, ETIMEDOUT, EAI_AGAIN. */
const NETWORK = /can'?t reach the api server|ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|network error|getaddrinfo/i;
/** Mẫu nhận diện lỗi trong đầu ra của Claude Code CLI; Agent chạy Claude Code có công cụ (sửa khung, build) dùng lại. */
export const CLAUDE_CLI_PATTERNS = { LOGIN, LIMIT, PLAN_LIMIT, NETWORK } as const;
/** Máy chủ Claude quá tải hoặc lỗi tạm thời (529, 5xx): chờ rồi gọi lại như 429, không tính là Agent làm sai (L-39). */
const OVERLOADED = /overloaded|api error: 5\d\d|\b529\b/i;
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/**
 * Giờ mở lại trong thông báo hết hạn mức của CLI ("resets 1:40pm", "resets Mon 9am", "resets 3pm (Asia/Saigon)"),
 * tính theo giờ máy: giờ đã qua trong ngày thì sang hôm sau; có thứ thì lấy ngày gần nhất có thứ đó. Mẫu lạ → undefined.
 */
export function parseResetAt(text: string, now: Date): Date | undefined {
  const m = /resets\s+(?:(sun|mon|tue|wed|thu|fri|sat)[a-z]*\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(text);
  if (!m) return undefined;
  let h = Number(m[2]) % 12;
  if (m[4]!.toLowerCase() === 'pm') h += 12;
  const min = Number(m[3] ?? 0);
  if (h > 23 || min > 59) return undefined;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, min, 0, 0);
  if (m[1]) {
    const want = DAYS.indexOf(m[1].toLowerCase());
    let add = (want - d.getDay() + 7) % 7;
    if (add === 0 && d <= now) add = 7;
    d.setDate(d.getDate() + add);
  } else if (d <= now) d.setDate(d.getDate() + 1);
  return d;
}

/** "Claude's response exceeded the 16000 output token maximum" – CLI dừng vì chạm trần token đầu ra. */
const OUTPUT_CAP = /exceeded the \d+ output token maximum/i;
const MODEL = /issue with the selected model|model.{0,40}(not found|not available|not exist|invalid)|not have access|\b404\b/i;

/** Đổi lỗi của CLI thành lỗi có kiểu. CLI chỉ báo bằng chữ nên phải dò mẫu chữ. */
function classify(text: string): Error {
  const short = text.trim().slice(0, 300);
  // Hết hạn mức 5 giờ hoặc tuần của gói: chờ hàng giờ, làm lại không khỏi → tạm dừng, báo giờ mở lại.
  if (PLAN_LIMIT.test(text)) {
    const at = parseResetAt(text, new Date());
    const hhmm = at ? `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}` : '';
    return new LlmUnavailableError(
      at ? `Gói Claude đã hết hạn mức sử dụng, mở lại lúc ${hhmm}. Tới giờ đó bấm Chạy tiếp, phần đã xong được giữ. (${short})` : `Gói Claude đã hết hạn mức sử dụng. Chờ tới giờ mở lại rồi bấm Chạy tiếp. (${short})`,
      at,
    );
  }
  // Mất mạng: làm lại ngay không khỏi, không leo nấc model; tạm dừng, có mạng lại thì Chạy tiếp.
  if (NETWORK.test(text)) return new LlmUnavailableError(`Mất kết nối mạng, không gọi được Claude. Kiểm tra mạng rồi bấm Chạy tiếp. (${short})`);
  if (LIMIT.test(text)) {
    // "Claude AI usage limit reached|<giờ mở lại, giây epoch>"
    const reset = /usage limit reached\|(\d{9,})/i.exec(text);
    const wait = reset ? Number(reset[1]) * 1000 - Date.now() : undefined;
    return new LlmRateLimitError(`Gói Claude gặp giới hạn tần suất hoặc hết hạn mức: ${short}`, wait !== undefined && wait > 0 ? wait : undefined);
  }
  if (OVERLOADED.test(text)) return new LlmRateLimitError(`Máy chủ Claude quá tải hoặc lỗi tạm thời: ${short}`);
  if (LOGIN.test(text)) return new LlmUnavailableError(`Claude Code chưa đăng nhập hoặc phiên đăng nhập hết hạn. Mở terminal, chạy "claude" rồi gõ /login, sau đó bấm Chạy tiếp. (${short})`);
  if (MODEL.test(text)) return new LlmUnavailableError(`Gói Claude không dùng được model này. Chọn model khác trong Settings aipso.models.*. (${short})`);
  return new Error(`Claude Code lỗi: ${short}`);
}

/**
 * Gọi Claude qua Claude Code CLI (`claude -p`) – dùng gói Claude đang đăng nhập, không cần API key.
 * Một lượt, không công cụ, không nạp settings/MCP/skill/CLAUDE.md của người dùng; system prompt qua file
 * (tránh giới hạn độ dài dòng lệnh Windows), user prompt qua stdin.
 */
export class ClaudeCodeProvider implements LlmProvider {
  readonly name = 'claude-code' as const;
  readonly model: string;
  private readonly run: ClaudeCodeRun;

  constructor(private readonly opts: ClaudeCodeOptions = {}) {
    this.model = opts.model || 'claude-code';
    this.run = opts.run ?? defaultRun(opts.bin ?? 'claude', opts.timeoutMs);
  }

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    // Thư mục trống: Claude Code không tìm thấy CLAUDE.md / settings của dự án nào
    const dir = mkdtempSync(join(tmpdir(), 'aipso-llm-'));
    try {
      const sysFile = join(dir, 'system.txt');
      writeFileSync(sysFile, req.system, 'utf8');
      const withImages = !!req.images?.length;
      const args = [
        '-p',
        // stream-json: có dòng hạn mức gói thật (rate_limit_event) ngoài dòng kết quả cuối. Có ảnh thì tin nhắn vào cũng dạng này.
        ...(withImages ? ['--input-format', 'stream-json'] : []), '--output-format', 'stream-json', '--verbose',
        '--system-prompt-file', sysFile,
        '--tools', '',
        '--setting-sources', 'project',
        '--strict-mcp-config',
        '--disable-slash-commands',
        '--no-session-persistence',
      ];
      if (this.opts.model) args.push('--model', this.opts.model);
      const env: Record<string, string | undefined> = { ...process.env, ANTHROPIC_API_KEY: undefined, CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(req.maxTokens) };
      // Mỗi lời gọi là một prompt khác nhau, không đọc lại cache của lời gọi trước; để mặc định thì Claude Code ghi cache 1 giờ
      // và tính token vào gấp đôi. Đo thật: 722 token vào, 0 token ghi cache, giá đúng bảng giá (L-50).
      env.DISABLE_PROMPT_CACHING = '1';
      if (this.opts.apiKey) env.ANTHROPIC_API_KEY = this.opts.apiKey;
      for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];

      const stdin = withImages
        ? JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: req.user }, ...req.images!.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.mediaType, data: i.base64 } }))] } }) + '\n'
        : req.user;
      const out = await this.run(args, stdin, env, dir, req.signal);
      if (out.code === 127 || /ENOENT/.test(out.stderr)) throw new LlmUnavailableError('Chưa cài Claude Code CLI hoặc không tìm thấy lệnh "claude". Mở AIPSO: Kiểm tra môi trường, bấm "Cài giúp tôi", rồi bấm Chạy tiếp.');
      const { result: json, quota } = readCliOutput(out.stdout);
      if (!json) {
        const text = (out.stderr || out.stdout).trim();
        if (OUTPUT_CAP.test(text)) return { text: '', inputTokens: 0, outputTokens: 0, truncated: true };
        const e = classify(text);
        if (e instanceof LlmRateLimitError || e instanceof LlmUnavailableError) throw e;
        throw new Error(`Claude Code lỗi (mã ${out.code}): ${text.slice(0, 300) || 'không có output'}`);
      }
      const u = json.usage ?? {};
      const measured = {
        ...(typeof json.total_cost_usd === 'number' ? { costUsd: json.total_cost_usd } : {}),
        ...(u.cache_read_input_tokens ? { cacheReadTokens: u.cache_read_input_tokens } : {}),
        ...(quota ? { quota } : {}),
      };
      // CLI tự báo lỗi khi model viết quá CLAUDE_CODE_MAX_OUTPUT_TOKENS: đó là bị cắt, không phải lỗi lạ (L-24).
      if (json.is_error && OUTPUT_CAP.test(json.result ?? '')) {
        return { text: '', inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), outputTokens: u.output_tokens ?? 0, truncated: true, ...measured };
      }
      if (json.is_error || (json.subtype && json.subtype !== 'success')) throw classify(json.result ?? json.subtype ?? '');
      return {
        text: json.result ?? '',
        inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
        outputTokens: u.output_tokens ?? 0,
        // Vượt maxTokens, CLI tự cho model viết tiếp sang lượt mới và `result` chỉ còn lượt cuối → coi như bị cắt
        truncated: json.stop_reason === 'max_tokens' || (u.output_tokens ?? 0) > req.maxTokens,
        ...measured,
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

import { z } from 'zod';

/** Nguồn của một dòng nhật ký: bộ chạy, lời gọi AI một lượt, phiên Claude Code có công cụ, lệnh hệ thống. */
export const RUN_LOG_SOURCES = ['runner', 'ai', 'claude-code', 'shell'] as const;

/**
 * Một dòng của .aipso/runs/<id>/log.jsonl (S2-97): những việc events.jsonl và calls.jsonl không có, gồm lời gọi AI lỗi hoặc
 * bị cắt, từng phiên Claude Code, từng lệnh của G3/G4, lỗi của chính bộ chạy. Không chứa nội dung prompt hay bí mật.
 */
export const RunLogEntry = z.object({
  at: z.iso.datetime(),
  level: z.enum(['info', 'warn', 'error']),
  source: z.enum(RUN_LOG_SOURCES),
  /** Tên ngắn cố định để lọc: call.rate-limit, session, command, run.start, run.crash… */
  event: z.string().min(1),
  message: z.string(),
  taskId: z.string().optional(),
  durationMs: z.number().nonnegative().optional(),
  data: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});
export type RunLogEntry = z.infer<typeof RunLogEntry>;

const SECRETS: [RegExp, string][] = [
  [/\b(sk-[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|AKIA[0-9A-Z]{16})/g, '***'],
  [/(bearer\s+)[A-Za-z0-9._~+/-]{8,}=*/gi, '$1***'],
  [/(:\/\/[^\s:/@]+:)[^\s@/]+(@)/g, '$1***$2'],
  [/((?:password|passwd|secret|token|api[_-]?key)["']?\s*[=:]\s*["']?)[^\s"',;]{4,}/gi, '$1***'],
];
/** Che API key, token, mật khẩu trong chuỗi trước khi ghi nhật ký; cắt còn `max` ký tự cuối (lỗi thường nằm ở cuối). */
export function redact(text: string, max = 600): string {
  const clean = SECRETS.reduce((s, [re, to]) => s.replace(re, to), text);
  return clean.length > max ? `…${clean.slice(-max)}` : clean;
}

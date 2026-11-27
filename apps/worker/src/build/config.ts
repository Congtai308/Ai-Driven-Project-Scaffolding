import { z } from 'zod';

/** `KEY=` để trống trong .env = chưa đặt (dùng mặc định), không phải chuỗi rỗng / số 0. */
const unset = <T extends z.ZodTypeAny>(s: T) => z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), s);
const bool = z.union([z.boolean(), z.string()]).transform((v) => (typeof v === 'boolean' ? v : !/^(0|false|no|off)$/i.test(v.trim())));

/** Cấu hình Build Agent (spec 5.6) – đọc từ .env của AIPSO. */
export const BuildEnv = z.object({
  BUILD_ENABLED: unset(bool.default(true)),
  BUILDS_DIR: unset(z.string().default('../aipco-builds')),
  CLAUDE_BIN: unset(z.string().default('claude')),
  BUILD_AGENT_CMD: unset(z.string().trim().optional()),
  BUILD_MODEL: unset(z.string().trim().optional()),
  BUILD_TIMEOUT_MIN: unset(z.coerce.number().positive().default(120)),
  BUILD_BUDGET_USD: unset(z.coerce.number().positive().optional()),
  /** true: Claude Code (Agent sinh gói + Build Agent) tính tiền qua ANTHROPIC_API_KEY; false (mặc định): dùng đăng nhập Claude trên máy. */
  CLAUDE_USE_API_KEY: unset(bool.default(false)),
  API_PUBLIC_URL: unset(z.string().default('http://localhost:4100')),
  BUILD_APP_URL: unset(z.string().default('http://localhost:3000')),
  BUILD_HEALTH_URL: unset(z.string().default('http://localhost:4000/api/health')),
});
export type BuildEnvT = z.infer<typeof BuildEnv>;

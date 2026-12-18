import { z } from 'zod';
import { LlmAgent } from './models.js';

const Int = z.number().int().nonnegative();

/** Hạn mức người dùng đặt trong Settings aipso.limit.* (UC-11). 0 = không đặt. */
export const UsageLimits = z.object({
  monthlyTokens: Int,
  monthlyUsd: z.number().nonnegative(),
  /** Báo khi dùng tới phần trăm này; 0 = không báo. */
  warnPercent: z.number().int().min(0).max(100),
  /** pause: hết hạn mức thì không cho chạy mới; warn: chỉ cảnh báo. */
  onLimit: z.enum(['pause', 'warn']),
  /** Ngân sách mặc định cho mỗi lần chạy; 0 = không giới hạn (không có ngân sách mặc định). */
  perRunTokens: Int,
});
export type UsageLimits = z.infer<typeof UsageLimits>;

/** Số liệu M7, extension tính từ mọi runs/<id>/calls.jsonl. usd = null khi không có lời gọi nào tính tiền theo token. */
export const UsageReport = z.object({
  month: z.object({ label: z.string(), tokensIn: Int, tokensOut: Int, tokens: Int, calls: Int, cacheHits: Int, usd: z.number().nonnegative().nullable(),
    /** Quy đổi mọi lời gọi theo giá API của model (cả gói Claude), USD. */
    valueUsd: z.number().nonnegative().default(0) }),
  /** 31 ngày gần nhất, cũ trước, theo giờ máy. */
  days: z.array(z.object({ date: z.string(), tokens: Int })),
  byModel: z.array(z.object({ model: z.string(), tokens: Int, usd: z.number().nonnegative().nullable() })),
  byAgent: z.array(z.object({ agent: LlmAgent, tokens: Int })),
  byProject: z.array(z.object({ project: z.string(), tokens: Int })),
  /** Nguồn AI đã dùng trong tháng (UC-11 2a: gói Claude thì số do AIPSO tự đo). */
  sources: z.object({ subscription: z.boolean(), apiKey: z.boolean() }),
  limit: UsageLimits.extend({ percent: z.number().nonnegative().nullable(), level: z.enum(['none', 'ok', 'warn', 'over']) }),
});
export type UsageReport = z.infer<typeof UsageReport>;

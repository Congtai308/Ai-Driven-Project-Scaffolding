import { z } from 'zod';

const Int = z.number().int().nonnegative();

/** Một phần chi phí AI: token và tiền theo giá API (thước đo chung cho mọi model). */
export const CostPart = z.object({
  calls: Int,
  tokensIn: Int,
  tokensOut: Int,
  /** Đọc lại từ cache của Claude (đã gồm trong tokensIn, giá khoảng 1/10). */
  cacheRead: Int,
  usd: z.number().nonnegative(),
});
export type CostPart = z.infer<typeof CostPart>;

export const COST_EXTRA = ['bad', 'retry', 'fix', 'change'] as const;
export type CostExtra = (typeof COST_EXTRA)[number];
export const COST_EXTRA_LABEL: Record<CostExtra, string> = {
  bad: 'Trả lời bị cắt hoặc sai định dạng',
  retry: 'Lần làm trượt hoặc bị ngắt',
  fix: 'Sửa lỗ hổng và làm lại theo',
  change: 'Yêu cầu bổ sung',
};

/**
 * Chi phí AI của cả dự án qua mọi lần chạy (L-50): total = clean + extra. clean là "một lần chạy không lỗi": lượt làm đủ đầu tiên
 * của mỗi việc, bỏ phần bị cắt, trượt, bị ngắt, sửa lại.
 */
export const ProjectCost = z.object({
  total: CostPart,
  clean: CostPart,
  extra: z.record(z.enum(COST_EXTRA), CostPart),
  /** Việc đã tốn token mà chưa xong: số của clean còn thiếu phần còn lại của chúng. */
  unfinished: z.array(z.string()),
  /** Có lời gọi cũ không ghi chi phí: tiền của chúng là ước tính. */
  estimated: z.boolean(),
  /** Hạn mức gói Claude đo thật quanh các lời gọi (điểm phần trăm, gồm cả phần dùng Claude ngoài AIPSO lúc đó). */
  quota: z.object({
    week: z.number().nonnegative(),
    fiveHour: z.number().nonnegative(),
    /** Suy ra 100% hạn mức tuần đáng bao nhiêu USD giá API; null khi chưa đủ số đo. */
    weekUsd: z.number().positive().nullable(),
  }).nullable(),
});
export type ProjectCost = z.infer<typeof ProjectCost>;

/** Token đáng tính: không gồm phần đọc lại cache. */
export const freshTokens = (p: CostPart): number => Math.max(0, p.tokensIn - p.cacheRead) + p.tokensOut;

/**
 * Tiền (USD) người dùng thật trả cho một phần chi phí theo chế độ AI (S2-89). API key: giá API. Gói Claude: phần hạn mức đã dùng
 * nhân giá gói; đo được hạn mức thật thì theo số đo (tháng = 52/12 tuần), chưa thì theo sức chứa token ước tính trong Settings.
 */
export function paidUsd(p: CostPart, plan: { usdPerMonth: number; tokensPerMonth: number } | null, quota: ProjectCost['quota'] = null): number {
  if (!plan) return p.usd;
  if (quota?.weekUsd) return (p.usd / quota.weekUsd) * plan.usdPerMonth * (12 / 52);
  return (freshTokens(p) * plan.usdPerMonth) / plan.tokensPerMonth;
}

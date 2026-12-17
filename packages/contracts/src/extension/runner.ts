import { z } from 'zod';
import { LlmAgent } from './models.js';
import { PipelineStep } from './steps.js';
import { TeamRunStatus, TeamEvent } from './team.js';

/**
 * Cấu hình AI extension gửi cho tiến trình con (mục 7 SRS). API key chỉ đi qua IPC, không ghi ra file hay log.
 * models: model đã chốt cho từng Agent (gói nhanh + Settings), đã qua checkModels.
 */
export const AiRunConfig = z
  .object({
    mode: z.enum(['subscription', 'apiKey']),
    apiKey: z.string().min(1).optional(),
    models: z.record(LlmAgent, z.string().min(1)),
    /** globalStorage/llm-cache */
    cacheDir: z.string().min(1),
  })
  .refine((a) => a.mode !== 'apiKey' || !!a.apiKey, { message: 'Chế độ apiKey cần API key', path: ['apiKey'] });
export type AiRunConfig = z.infer<typeof AiRunConfig>;

/** Extension → tiến trình con của bộ chạy (IPC). */
export const RunnerCommand = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start'), projectDir: z.string().min(1), untilStep: PipelineStep, demo: z.boolean(), ai: AiRunConfig.optional(),
    /** Thư mục skill thiết kế đóng gói trong .vsix; có thì bật Agent UX/UI (FR-68). */
    skillsDir: z.string().min(1).optional(),
    /** Giữ bấy nhiêu lần chạy mới nhất trong runs/ (dự án chạy thử trong globalStorage, theo aipso.backup.maxRuns). */
    keepRuns: z.number().int().min(1).optional(),
    /** Thư mục stack-packs đóng gói kèm .vsix (đội Agent thật cần để dựng khung). */
    packsDir: z.string().min(1).optional(),
    /** Chạy yêu cầu bổ sung CR-xx thay luồng chính (chỉ làm phần chênh). */
    cr: z.string().regex(/^CR-\d{2,}$/).optional() }),
  z.object({ type: z.literal('pause') }),
  /** Thử kết nối AI: 1 lời gọi ngắn bằng model của Agent Trích xuất. */
  z.object({ type: z.literal('probe'), ai: AiRunConfig }),
]);
export type RunnerCommand = z.infer<typeof RunnerCommand>;

/** Tiến trình con của bộ chạy → extension (IPC). */
export const RunnerMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('event'), event: TeamEvent }),
  z.object({ type: z.literal('done'), status: TeamRunStatus }),
  z.object({ type: z.literal('error'), message: z.string() }),
  z.object({
    type: z.literal('probe'),
    model: z.string(),
    provider: z.string(),
    tokensIn: z.number().int().nonnegative(),
    tokensOut: z.number().int().nonnegative(),
    durationMs: z.number().int().nonnegative(),
    reply: z.string(),
  }),
]);
export type RunnerMessage = z.infer<typeof RunnerMessage>;

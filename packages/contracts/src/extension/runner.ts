import { z } from 'zod';
import { PipelineStep } from './steps.js';
import { TeamRunStatus, TeamEvent } from './team.js';

/** Extension → tiến trình con của bộ chạy (IPC). */
export const RunnerCommand = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start'), projectDir: z.string().min(1), untilStep: PipelineStep, demo: z.boolean() }),
  z.object({ type: z.literal('pause') }),
]);
export type RunnerCommand = z.infer<typeof RunnerCommand>;

/** Tiến trình con của bộ chạy → extension (IPC). */
export const RunnerMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('event'), event: TeamEvent }),
  z.object({ type: z.literal('done'), status: TeamRunStatus }),
  z.object({ type: z.literal('error'), message: z.string() }),
]);
export type RunnerMessage = z.infer<typeof RunnerMessage>;

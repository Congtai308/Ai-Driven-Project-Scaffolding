import { z } from 'zod';
import { GateId, PipelineStep, StepState } from './steps.js';
import { RunEvent } from './store.js';

/** Extension → tiến trình con của bộ chạy (IPC). */
export const RunnerCommand = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start'), projectDir: z.string().min(1), fromStep: PipelineStep }),
  z.object({ type: z.literal('pause') }),
]);
export type RunnerCommand = z.infer<typeof RunnerCommand>;

/** Tiến trình con của bộ chạy → extension (IPC). */
export const RunnerMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('step'), step: PipelineStep, state: StepState }),
  z.object({ type: z.literal('gate'), gate: GateId, passed: z.boolean() }),
  z.object({ type: z.literal('event'), event: RunEvent }),
  z.object({ type: z.literal('done') }),
  z.object({ type: z.literal('error'), message: z.string() }),
]);
export type RunnerMessage = z.infer<typeof RunnerMessage>;

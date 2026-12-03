import { z } from 'zod';

/** Luồng chạy luôn đi trọn 4 bước; không có bước chọn cấp. */
export const PIPELINE_STEPS = ['analyze', 'design', 'scaffold', 'build'] as const;
export const PipelineStep = z.enum(PIPELINE_STEPS);
export type PipelineStep = z.infer<typeof PipelineStep>;

export const STEP_LABEL: Record<PipelineStep, string> = {
  analyze: 'Phân tích yêu cầu',
  design: 'Thiết kế kiến trúc',
  scaffold: 'Dựng khung project',
  build: 'Build website hoàn chỉnh',
};

export const GateId = z.enum(['G1', 'G2a', 'G2', 'G3', 'G4']);
export type GateId = z.infer<typeof GateId>;

export const StepState = z.enum(['pending', 'running', 'done', 'paused', 'failed']);
export type StepState = z.infer<typeof StepState>;

export const StepStates = z.object({ analyze: StepState, design: StepState, scaffold: StepState, build: StepState });
export type StepStates = z.infer<typeof StepStates>;

/** Bước đầu tiên chưa xong (để chạy tiếp), hoặc null khi đã xong cả 4 bước. */
export function nextStep(steps: StepStates): PipelineStep | null {
  return PIPELINE_STEPS.find((s) => steps[s] !== 'done') ?? null;
}

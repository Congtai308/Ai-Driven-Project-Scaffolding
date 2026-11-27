/** Báo cáo tạm của run build khi đang chạy: chỉ bước hiện tại và số task cần ghi DB (API đọc được giữa chừng). */
export type BuildProgress = Record<string, unknown> & { step?: string; tasks?: { done: number; total: number } };

export function progressReport(prev: BuildProgress, type: string, data: Record<string, unknown>): BuildProgress | undefined {
  if (type === 'build-step' && typeof data.step === 'string') return { ...prev, step: data.step };
  if (type === 'tasks' && typeof data.done === 'number' && typeof data.total === 'number') return { ...prev, tasks: { done: data.done, total: data.total } };
  return undefined;
}

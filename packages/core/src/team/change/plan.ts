import type { TeamTask } from '../types';
import type { ChangeRun } from './patch-build';

/**
 * Kế hoạch yêu cầu bổ sung = đúng các việc của luồng chính (giữ id, đầu vào, đầu ra, phiên bản, userInput, cổng), chỉ thay
 * cách chạy: 'keep' trả kết quả trước CR, hàm vá chỉ làm phần chênh, việc không có trong runs chạy như thường. Engine ghi
 * mã băm đầu vào như luồng chính nên sau CR chạy lại luồng chính thì mọi việc bỏ qua.
 */
export function changeTasks(main: TeamTask[], runs: Map<string, ChangeRun>, prev: Map<string, unknown>): TeamTask[] {
  return main.map((t) => {
    const r = runs.get(t.id);
    if (!r) return t;
    if (r === 'keep') {
      if (!prev.has(t.output.kind)) throw new Error(`Yêu cầu bổ sung: giữ "${t.id}" nhưng không có kết quả trước (${t.output.kind})`);
      const data = prev.get(t.output.kind);
      return { ...t, run: async () => data } as TeamTask;
    }
    return { ...t, run: r } as TeamTask;
  });
}

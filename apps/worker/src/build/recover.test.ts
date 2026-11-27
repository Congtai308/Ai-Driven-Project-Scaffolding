import { describe, expect, it } from 'vitest';
import { recoverStaleBuilds, STALE_BUILD_ERROR } from './recover';

describe('recoverStaleBuilds', () => {
  it('đánh FAILED mọi build còn RUNNING/CANCELLING khi worker khởi động lại', async () => {
    const marked: { ids: string[]; error: string }[] = [];
    const n = await recoverStaleBuilds({
      staleBuildIds: async () => ['r1', 'r2'],
      markFailed: async (ids, error) => { marked.push({ ids, error }); },
    });
    expect(n).toBe(2);
    expect(marked).toEqual([{ ids: ['r1', 'r2'], error: STALE_BUILD_ERROR }]);
    expect(STALE_BUILD_ERROR).toBe('Worker khởi động lại giữa chừng');
  });

  it('không có build treo → không ghi gì', async () => {
    let called = false;
    const n = await recoverStaleBuilds({ staleBuildIds: async () => [], markFailed: async () => { called = true; } });
    expect(n).toBe(0);
    expect(called).toBe(false);
  });
});

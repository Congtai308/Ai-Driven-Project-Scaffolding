import type { ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { testCriteria, verdict } from './criteria.js';

const g4 = (ok: boolean, missing: string[] = []) => ({ passed: ok, steps: [], hdsdMissing: missing });
const base = {
  review: { score: 90 }, architecture: { pattern: 'x' }, scaffold: { validator: { errors: 0, warnings: 0 } },
  g3: { steps: [{ id: 'lint', ok: true }], rounds: 0 },
  build: { parts: [{ part: '_foundation', g4: g4(true) }, { part: '_integration', g4: g4(true) }] }, uiApproved: true,
};
const of = (x: object) => testCriteria(x as unknown as ProjectView);

describe('tiêu chí kiểm thử (S2-150)', () => {
  it('mỗi tiêu chí có căn cứ và ngưỡng', () => {
    for (const c of of(base)) {
      expect(c.basis.length).toBeGreaterThan(5);
      expect(c.threshold.length).toBeGreaterThan(2);
    }
  });
  it('đủ và đạt thì kết luận đạt; phần tùy chọn chưa chạy không làm trượt', () => {
    const list = of(base);
    expect(list.find((c) => c.id === 'acceptance')!.pass).toBeNull();
    expect(verdict(list)).toBe('pass');
  });
  it('có bước trượt thì không đạt', () => {
    expect(verdict(of({ ...base, testRun: { steps: [{ id: 'test', ok: false }] } }))).toBe('fail');
    expect(verdict(of({ ...base, review: { score: 70 } }))).toBe('fail');
  });
  it('chưa build thì chưa đủ để kết luận', () => {
    expect(verdict(of({ ...base, build: { parts: [] } }))).toBe('missing');
  });
});

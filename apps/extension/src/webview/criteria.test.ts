import type { ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { testCriteria, testQuestions, verdict } from './criteria.js';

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

describe('báo cáo bằng câu hỏi dễ hiểu (S2-151)', () => {
  const q = (x: object) => testQuestions(of(x));
  it('năm câu hỏi, câu trả lời ngắn, thuật ngữ chỉ ở dòng cho hội đồng', () => {
    const list = q({ ...base, testRun: { steps: [{ id: 'lint', ok: true }] } });
    expect(list.map((x) => x.q)).toEqual(['Yêu cầu có rõ ràng không?', 'Web có bật lên được không?', 'Đã làm đủ chức năng chưa?', 'Hôm nay chạy lại còn tốt không?', 'Giao diện đã được duyệt chưa?']);
    expect(list.every((x) => x.pass)).toBe(true);
    expect(list[0]!.res).toBe('90/100 điểm');
    expect(list[2]!.res).toBe('Đủ 2/2 phần');
    for (const x of list) expect(`${x.q}${x.check}${x.when}`).not.toMatch(/lint|typecheck|ISO|G[1-4]\b/);
  });
  it('phép kiểm gộp chung một câu bị trượt thì cả câu trượt và nói rõ', () => {
    const list = q({ ...base, scaffold: { validator: { errors: 2, warnings: 0 } } });
    expect(list[0]).toMatchObject({ pass: false, res: '2 lỗi, 0 cảnh báo' });
  });
  it('bật test nghiệm thu thì thêm một câu; chưa chạy thì pass = null', () => {
    const acc = { ok: true, passed: 3, total: 3 };
    const list = q({ ...base, build: { parts: [{ part: '_integration', g4: { ...g4(true), acceptance: acc } }] } });
    expect(list.map((x) => x.q)).toContain('Người dùng thử thao tác có đúng không?');
    expect(q({ ...base, testRun: undefined }).find((x) => x.q.startsWith('Hôm nay'))!.pass).toBeNull();
  });
});

describe('câu hỏi Google (S2-155)', () => {
  const find = (seo?: { ready: boolean; noAlt: string[] }) => testQuestions(of({ ...base, seo })).find((x) => x.q === 'Web có dễ tìm trên Google không?');
  it('chưa có khung thì không hỏi; khung cũ thì chưa có; thiếu mô tả ảnh thì trượt', () => {
    expect(find()).toBeUndefined();
    expect(find({ ready: false, noAlt: [] })).toMatchObject({ pass: null, res: 'Chưa có' });
    expect(find({ ready: true, noAlt: [] })).toMatchObject({ pass: true, res: 'Đạt chuẩn' });
    expect(find({ ready: true, noAlt: ['a.tsx'] })).toMatchObject({ pass: false, res: 'thiếu mô tả ảnh ở 1 trang' });
    expect(verdict(of({ ...base, seo: { ready: false, noAlt: [] } }))).toBe('pass');
  });
});

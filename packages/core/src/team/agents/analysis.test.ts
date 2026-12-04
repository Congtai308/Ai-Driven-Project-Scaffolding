import { describe, expect, it } from 'vitest';
import { bannedIn, proposeTask, specTask, type TeamInput } from './analysis';
import { sample } from './fixtures';

const input: TeamInput = {
  projectId: '00000000-0000-4000-8000-000000000001',
  topic: { name: 'Quán cà phê', description: 'Web đặt món cho quán cà phê nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'am-cung', autoUi: true },
  docs: [],
  features: null,
  answers: null,
  runMode: 'auto',
};

describe('cổng chữ cấm của Validator ngay tại Agent viết ra', () => {
  it('bannedIn tìm đúng chữ Validator bộ khung cấm, kèm vị trí', () => {
    expect(bannedIn({ a: ['Món có tùy chọn size?', 'ổn'], b: 'TODO' })).toEqual(['a.0: "Món có tùy chọn size?"', 'b: "TODO"']);
    expect(bannedIn({ a: 'Lựa chọn thêm size' })).toEqual([]);
  });

  it('đề xuất có câu hỏi chứa "tùy chọn" thì trượt cổng để Spec viết lại', () => {
    const s = sample();
    const gate = proposeTask(input).gate!;
    expect(gate(s.proposal, {})).toEqual([]);
    s.proposal.questions[0]!.question = 'Món có tùy chọn size không?';
    expect(gate(s.proposal, {})[0]).toMatch(/questions\.0\.question.*tùy chọn/);
  });

  it('requirements có "nếu cần" thì trượt cổng', () => {
    const s = sample();
    const gate = specTask(input).gate!;
    expect(gate(s.spec, {})).toEqual([]);
    s.spec.requirements[1]!.constraints.push('Ghi chú nếu cần');
    expect(gate(s.spec, {})).toHaveLength(1);
  });
});

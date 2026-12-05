import { describe, expect, it } from 'vitest';
import { criticalOrder, downstreamOf, inScope, validatePlan } from './plan';
import { t } from './test-helpers';

describe('validatePlan', () => {
  it('từ chối hai việc cùng ghi một artifact', () => {
    expect(() => validatePlan([t('a', [], 'x'), t('b', [], 'x')])).toThrow('Hai việc cùng ghi artifact x');
  });
  it('từ chối đầu vào không ai làm ra', () => {
    expect(() => validatePlan([t('a', [], 'x'), t('b', ['y'], 'z')])).toThrow('Việc b cần artifact y nhưng không việc nào làm ra');
  });
  it('từ chối phụ thuộc vòng', () => {
    expect(() => validatePlan([t('a', ['B'], 'A'), t('b', ['A'], 'B')])).toThrow(/Phụ thuộc vòng: a, b/);
  });
  it('từ chối trùng mã việc', () => {
    expect(() => validatePlan([t('a', [], 'x'), t('a', [], 'y')])).toThrow('Trùng mã việc a');
  });
  it('đầu vào không bắt buộc (optionalInputs) không cần việc làm ra; có thì tính vào phụ thuộc', () => {
    const b = { ...t('b', ['A'], 'B'), optionalInputs: ['Z', 'C'] };
    expect(() => validatePlan([t('a', [], 'A'), b])).not.toThrow();
    const plan = [t('a', [], 'A'), t('c', [], 'C'), b];
    expect(downstreamOf(plan, 'c')).toEqual(['b']);
    expect(() => validatePlan([{ ...t('a', [], 'A'), optionalInputs: ['B'] }, t('b', ['A'], 'B')])).toThrow(/Phụ thuộc vòng/);
  });
  it('chấp nhận kế hoạch hợp lệ', () => {
    expect(() => validatePlan([t('a', [], 'A'), t('b', ['A'], 'B')])).not.toThrow();
  });
});

describe('lập lịch', () => {
  it('criticalOrder đưa việc có chuỗi phía sau dài nhất lên trước', () => {
    const order = criticalOrder([t('b', [], 'B'), t('a', [], 'A'), t('c', ['A'], 'C'), t('d', ['C'], 'D')]);
    expect(order).toEqual(['a', 'c', 'b', 'd']);
    expect(order).toHaveLength(4);
  });
  it('criticalOrder: chuỗi bằng nhau thì bước sớm hơn trước, rồi theo thứ tự mảng', () => {
    expect(criticalOrder([t('x', [], 'X', 'design'), t('y', [], 'Y', 'analyze'), t('z', [], 'Z', 'analyze')])).toEqual(['y', 'z', 'x']);
  });
  it('inScope bỏ việc build khi untilStep là scaffold', () => {
    const tasks = [t('a', [], 'A', 'analyze'), t('s', ['A'], 'S', 'scaffold'), t('b', ['S'], 'B', 'build')];
    expect(inScope(tasks, 'scaffold').map((x) => x.id)).toEqual(['a', 's']);
    expect(inScope(tasks, 'build')).toHaveLength(3);
  });
  it('downstreamOf trả mọi việc phía sau', () => {
    const tasks = [t('a', [], 'A'), t('b', ['A'], 'B'), t('c', ['B'], 'C'), t('d', [], 'D')];
    expect(downstreamOf(tasks, 'a').sort()).toEqual(['b', 'c']);
  });
});

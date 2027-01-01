import type { ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { notReady } from './handover-action.js';

const v = (passed: boolean | null) => ({ build: { parts: passed === null ? [] : [{ part: '_integration', g4: { passed } }] } }) as unknown as ProjectView;

describe('chỉ xuất tài liệu khi không chen vào lần build dở (S2-150)', () => {
  it('chưa build xong hoặc khung còn thay đổi ngoài docs thì từ chối, có nêu cách làm', () => {
    expect(notReady(v(null), '')).toContain('Build');
    expect(notReady(v(false), '')).toContain('Build');
    expect(notReady(v(true), ' M backend/src/x.ts\n')).toContain('thay đổi dở');
    expect(notReady(v(true), '')).toBeNull();
  });
});

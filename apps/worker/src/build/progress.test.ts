import { describe, expect, it } from 'vitest';
import { progressReport } from './progress';

describe('progressReport', () => {
  it('build-step cập nhật bước hiện tại', () => {
    expect(progressReport({ step: 'prepare', tasks: { done: 0, total: 0 } }, 'build-step', { step: 'code' })).toEqual({ step: 'code', tasks: { done: 0, total: 0 } });
  });
  it('tasks cập nhật số task', () => {
    expect(progressReport({ step: 'code' }, 'tasks', { done: 5, total: 39 })).toEqual({ step: 'code', tasks: { done: 5, total: 39 } });
  });
  it('sự kiện khác (log, agent-start) không cần ghi DB', () => {
    expect(progressReport({ step: 'code' }, 'log', { message: 'x' })).toBeUndefined();
    expect(progressReport({ step: 'code' }, 'agent-start', { agent: 'backend-dev' })).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { ARTIFACT_PATHS, BuildPartResult, BuildProgress, BuildRequest, buildPartPath, emptySnapshot, reduceTeam, STORE_PATHS, TeamEvent, type TeamEventInput } from './index.js';

let seq = 0;
const ev = (e: TeamEventInput): TeamEvent => TeamEvent.parse({ seq: ++seq, at: '2026-12-06T00:00:00.000Z', runId: 'r1', ...e });

describe('contracts bước build', () => {
  it('BuildRequest: rescaffoldOk mặc định false, workers 1–6', () => {
    expect(BuildRequest.parse({ mode: 'parallel', workers: 3, requestedAt: '2026-12-06T00:00:00.000Z' }).rescaffoldOk).toBe(false);
    expect(BuildRequest.safeParse({ mode: 'parallel', workers: 7, requestedAt: '2026-12-06T00:00:00.000Z' }).success).toBe(false);
  });
  it('đường dẫn kết quả và tiến độ từng phần build', () => {
    expect(buildPartPath('_foundation')).toBe('modules/_foundation/module.json');
    expect(STORE_PATHS.buildProgress('orders')).toBe('modules/orders/progress.json');
    expect(STORE_PATHS.buildRequest).toBe('input/build.json');
    expect(ARTIFACT_PATHS.buildPreflight).toBe('design/build-preflight.json');
  });
  it('BuildPartResult và BuildProgress parse được', () => {
    const g4 = { passed: true, steps: [{ id: 'lint', ok: true, ms: 1, tail: '' }], hdsdMissing: [] };
    expect(BuildPartResult.parse({ part: 'orders', tasks: ['T05'], commit: 'abc', rounds: 0, g4, mode: 'sequential', branch: null, reverted: [], assumptions: [], tokensIn: 1, tokensOut: 2 }).part).toBe('orders');
    expect(BuildProgress.parse({ sessionId: null, base: 'abc', round: 0, worktree: null, branch: null, stash: null }).base).toBe('abc');
  });
  it('task.progress gán note cho việc', () => {
    let s = reduceTeam(emptySnapshot(), ev({ kind: 'task.start', taskId: 'build-module:orders', agent: 'build', step: 'build', attempt: 1, level: 'normal' }));
    s = reduceTeam(s, ev({ kind: 'task.progress', taskId: 'build-module:orders', note: 'mod/orders · vòng 1' }));
    expect(s.tasks['build-module:orders']!.note).toBe('mod/orders · vòng 1');
  });
});

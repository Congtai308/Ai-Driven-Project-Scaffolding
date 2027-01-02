import type { ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { overviewNext } from './next-step.js';

const v = (x: object = {}) => ({ build: { parts: [{ part: '_integration', g4: { passed: true, steps: [], hdsdMissing: [] } }] }, ...x }) as unknown as ProjectView;
const run = (ok: boolean) => ({ at: '', steps: [{ id: 'test', ok }] });

describe('bước tiếp theo ở Tổng quan (S2-150)', () => {
  it('lần lượt: kiểm thử, xem lỗi, deploy, tài liệu; mỗi lúc đúng một nút', () => {
    expect(overviewNext(v())).toContain('data-action="handover.test"');
    expect(overviewNext(v({ testRun: run(false) }))).toContain('data-ptab="test"');
    expect(overviewNext(v({ testRun: run(true) }))).toContain('data-action="build.deploy"');
    expect(overviewNext(v({ testRun: run(true), deploy: { state: 'on' } }))).toContain('data-kind="guide"');
    expect(overviewNext(v()).match(/<button/g)).toHaveLength(1);
  });
  it('chưa build xong hoặc đang bận thì không hiện', () => {
    expect(overviewNext(v({ build: { parts: [] } }))).toBe('');
    expect(overviewNext(v({ busy: { here: true } }))).toBe('');
  });
});

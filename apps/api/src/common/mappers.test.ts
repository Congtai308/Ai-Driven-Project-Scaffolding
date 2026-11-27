import { RunDto } from '@aipco/contracts';
import type { runs } from '@aipco/db';
import { describe, expect, it } from 'vitest';
import { runDto } from './mappers';

type RunRow = typeof runs.$inferSelect;
const base: RunRow = {
  id: 'r1', projectId: 'p1', blueprintVersionId: null, kind: 'build', status: 'DONE', provider: 'claude-code', model: 'claude-code',
  packVersion: null, outDir: 'D:\\builds\\x', zipPath: null, report: null, tokensIn: 0, tokensOut: 0, durationMs: 1000, error: null,
  createdAt: new Date('2026-11-24T00:00:00Z'), finishedAt: null,
};

describe('runDto – run build', () => {
  it('đưa kết quả build vào trường build, report = null, không lộ đường dẫn/pid', () => {
    const dto = runDto({ ...base, report: { step: 'start', appUrl: 'http://localhost:3000', appPid: 123, acceptance: { passed: 5, total: 6 }, tasks: { done: 3, total: 3 }, costUsd: 1.2, numTurns: 40, sessionId: 's' } });
    expect(dto.report).toBeNull();
    expect(dto.build).toEqual({ step: 'start', appUrl: 'http://localhost:3000', acceptance: { passed: 5, total: 6 }, tasks: { done: 3, total: 3 }, costUsd: 1.2, numTurns: 40, resumable: false, warnings: [] });
    expect(JSON.stringify(dto)).not.toMatch(/builds|appPid|123/);
    expect(() => RunDto.parse(dto)).not.toThrow();
  });

  it('build bị dừng giữa chừng có thư mục → resumable', () => {
    const dto = runDto({ ...base, status: 'CANCELLED', report: { step: 'code', appUrl: null, acceptance: null, tasks: { done: 1, total: 3 }, costUsd: null, numTurns: null } });
    expect(dto.build?.resumable).toBe(true);
  });

  it('build đang xếp hàng chưa có report → build mặc định bước prepare', () => {
    const dto = runDto({ ...base, status: 'QUEUED', outDir: null });
    expect(dto.build).toEqual({ step: 'prepare', appUrl: null, acceptance: null, tasks: { done: 0, total: 0 }, costUsd: null, numTurns: null, resumable: false, warnings: [] });
  });

  it('cảnh báo build (nghiệm thu không chạy được) được giữ lại', () => {
    const dto = runDto({ ...base, report: { step: 'start', appUrl: 'http://localhost:3000', acceptance: null, tasks: { done: 3, total: 3 }, costUsd: null, numTurns: null, warnings: ['Nghiệm thu không chạy được (0 test)'] } });
    expect(dto.build?.warnings).toEqual(['Nghiệm thu không chạy được (0 test)']);
  });

  it('run generate giữ report, build = null', () => {
    const report = { ok: true, errors: 0, warnings: 0, issues: [], stats: {} };
    const dto = runDto({ ...base, kind: 'generate', report });
    expect(dto.report).toEqual(report);
    expect(dto.build).toBeNull();
  });
});

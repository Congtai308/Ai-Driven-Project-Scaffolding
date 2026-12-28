import { assembleBlueprint, ecommerceFixture, type AcceptanceTest } from '@aipco/blueprint';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACCEPTANCE_MS, acceptanceTimeout, parseAcceptanceReport } from '../runtime/acceptance';
import { acceptanceFeedback, buildPrompt, failureGroups } from '../runtime/build-session';
import { buildBrief } from '../runtime/build-context';
import { buildPermissions } from './build-agent';
import type { BuildPart } from '../../assemble/modules';
import { TEST_DATA_PLAYBOOK } from './test-playbook';
import { generationIssues, testIssues, varIssues } from './test';

describe('L-58: bước tích hợp với bộ test lớn', () => {
  it('giới hạn thời gian tăng theo số test', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aipso-'));
    expect(acceptanceTimeout(dir, null)).toBe(ACCEPTANCE_MS);
    mkdirSync(join(dir, 'acceptance', 'api'), { recursive: true });
    writeFileSync(join(dir, 'acceptance', 'api', 'a.api.spec.ts'), "test('AT-R01-01 x', { tag: ['@R01'] }, fn);\n".repeat(1300));
    expect(acceptanceTimeout(dir, null)).toBe(1300 * 5_000);
    expect(acceptanceTimeout(dir, '@(R99)\\b')).toBe(ACCEPTANCE_MS);
  });

  it('test bị bỏ qua không tính là đạt', () => {
    const spec = (title: string, ok: boolean, status: string) => ({ title, ok, tests: [{ status, results: [] }] });
    const r = parseAcceptanceReport(JSON.stringify({ suites: [{ specs: [spec('AT-R01-01', true, 'expected'), spec('AT-R01-02', false, 'unexpected'), spec('AT-R01-03', true, 'skipped')] }] }))!;
    expect(r).toMatchObject({ total: 3, passed: 1 });
    expect(r.failed.map((f) => f.id)).toEqual(['AT-R01-02']);
  });

  it('gom lỗi giống nhau', () => {
    expect(failureGroups([{ error: 'GET /a/1 404' }, { error: 'GET /a/22 404' }, { error: 'khác' }])).toBe('2 × GET /a/N N; 1 × khác');
  });

  it('cổng test bắt biến không ai tạo', () => {
    const req = (path: string, save: Record<string, string> = {}) => ({ do: 'request', as: 'admin', method: 'GET', path, save });
    const t = (id: string, steps: unknown[]) => ({ id, steps }) as unknown as AcceptanceTest;
    expect(varIssues([t('AT-R01-01', [req('/a', { id: 'id' }), req('/a/{{id}}?q={{uniq}}')])])).toEqual([]);
    expect(varIssues([t('AT-R01-02', [req('/a/{{fixtureId}}')])])[0]!.message).toContain('fixtureId');
  });

  it('L-59: cổng sinh test bỏ test tự khai thiếu dữ liệu; cổng xét lại thì không', () => {
    const bp = assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' });
    const [first, ...rest] = bp.tests;
    const marked = { ...bp, tests: [{ ...first!, title: `${first!.title} [GIẢ ĐỊNH SEED: plan-799]` }, ...rest] };
    expect(generationIssues(bp)).toEqual([]);
    expect(generationIssues(marked).map((x) => x.ids)).toEqual([[first!.id]]);
    expect(testIssues(marked)).toEqual([]);
    expect(TEST_DATA_PLAYBOOK).toContain('{{uniq}}');
  });
});

describe('L-58: phiên tích hợp không được tự chạy bộ test', () => {
  const part: BuildPart = { key: 'integration', moduleId: null, taskIds: ['T09'], dependsOn: [], zone: [], restricted: false };

  it('quyền: chặn playwright test ở phần tích hợp, phần module vẫn chạy được test của mình', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aipso-'));
    const deny = buildPermissions(dir, 'sequential', part).deny;
    for (const d of ['Bash(npx playwright test:*)', 'Bash(npm run acceptance:*)', 'Bash(npm exec playwright:*)']) expect(deny).toContain(d);
    expect(buildPermissions(dir, 'sequential', { ...part, key: 'mod:a' }).deny).not.toContain('Bash(npx playwright test:*)');
  });

  it('lời giao việc không bảo chạy bộ test', () => {
    const tests = [{ id: 'AT-R01-01', title: 'x', scope: 'R01', level: 'api' }];
    const brief = buildBrief({ part, tasksMd: '', read: () => null, tests } as never);
    expect(brief).not.toContain('npx playwright test');
    expect(buildPrompt(part, 'sequential')).toContain('KHÔNG chạy npx playwright test');
    const fb = acceptanceFeedback({ ok: false, total: 2, passed: 1, failed: [{ id: 'AT-R01-01', title: 'x', error: 'e' }] } as never, true).join();
    expect(fb).not.toContain('npx playwright');
  });
});

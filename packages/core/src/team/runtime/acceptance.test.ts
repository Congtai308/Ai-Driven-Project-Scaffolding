import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { grepFor, hasAcceptanceSpecs, parseAcceptanceReport, runAcceptance } from './acceptance';
import { fakeShell } from './fake-shell';
import { runG4 } from './g4';
import { acceptanceFeedback } from './build-session';
import { cleanupTemp, tempDir } from './temp-repo';

afterEach(cleanupTemp);

const report = (specs: { title: string; ok: boolean; error?: string }[], errors: string[] = []) =>
  JSON.stringify({
    suites: [{ title: 'api', suites: [{ title: 'r01.api.spec.ts', specs: specs.map((s) => ({ title: s.title, ok: s.ok, tests: [{ results: [{ status: s.ok ? 'passed' : 'failed', ...(s.error ? { error: { message: s.error } } : {}) }] }] })) }] }],
    errors: errors.map((message) => ({ message })),
  });

function khung(): string {
  const k = tempDir();
  mkdirSync(join(k, 'acceptance', 'api'), { recursive: true });
  writeFileSync(join(k, 'acceptance', 'api', 'r01.api.spec.ts'), '// test');
  return k;
}

describe('test nghiệm thu trong G4 (S2-83)', () => {
  it('đọc báo cáo Playwright: tổng, đạt, test trượt kèm id và lỗi bỏ mã màu', () => {
    const r = parseAcceptanceReport(report([
      { title: 'AT-R01-01 Đăng ký thành công', ok: true },
      { title: 'AT-R01-02 Email trùng', ok: false, error: '\u001b[31mExpected: 409\nReceived: 500\u001b[39m' },
    ]));
    expect(r).toEqual({ total: 2, passed: 1, failed: [{ id: 'AT-R01-02', title: 'AT-R01-02 Email trùng', error: 'Expected: 409\nReceived: 500' }] });
    expect(parseAcceptanceReport('{hỏng')).toBeNull();
    expect(parseAcceptanceReport(report([], ['TAMPERED – bộ test nghiệm thu đã bị sửa: acceptance/api/r01.api.spec.ts']))?.setupError).toMatch(/TAMPERED/);
  });

  it('grep theo requirement của module; không có requirement thì không chạy; khung chưa có spec thì không có test', () => {
    expect(grepFor(['R05', 'R06'])).toBe('@(R05|R06)\\b');
    expect(grepFor([])).toBeNull();
    expect(hasAcceptanceSpecs(tempDir())).toBe(false);
    expect(hasAcceptanceSpecs(khung())).toBe(true);
  });

  it('bật DB, chạy playwright với grep và kênh Edge; trượt thì ok=false kèm test trượt', async () => {
    const k = khung();
    const sh = fakeShell({ onRun: (line) => { if (line.startsWith('npx playwright test')) { mkdirSync(join(k, 'acceptance-report'), { recursive: true }); writeFileSync(join(k, 'acceptance-report', 'results.json'), report([{ title: 'AT-R01-01 a', ok: true }, { title: 'AT-R01-02 b', ok: false, error: 'x' }])); } }, results: { 'npx playwright test --grep @(R01)\\b': { code: 1 } } });
    const r = await runAcceptance(k, sh, { grep: '@(R01)\\b', channel: 'msedge', logDir: join(k, 'log') });
    expect(sh.calls).toEqual(['npm run db:up', 'npx playwright test --grep @(R01)\\b']);
    expect(r).toMatchObject({ ok: false, total: 2, passed: 1, failed: [{ id: 'AT-R01-02' }] });
  });

  it('S2-93: test trượt được chạy lại một lần (cả file chứa nó, vì test sau dựa vào dữ liệu test trước); đạt ở lần 2 là chập chờn, không tính trượt', async () => {
    const k = khung();
    let n = 0;
    const write = (specs: { title: string; ok: boolean; error?: string }[]) => { mkdirSync(join(k, 'acceptance-report'), { recursive: true }); writeFileSync(join(k, 'acceptance-report', 'results.json'), report(specs)); };
    const sh = fakeShell({ onRun: (line) => { if (line.startsWith('npx playwright test')) write(n++ === 0 ? [{ title: 'AT-R01-01 a', ok: true }, { title: 'AT-R01-02 b', ok: false, error: 'timeout' }, { title: 'AT-R03-01 c', ok: true }] : [{ title: 'AT-R01-01 a', ok: true }, { title: 'AT-R01-02 b', ok: true }]); } });
    const r = await runAcceptance(k, sh, { grep: null, logDir: join(k, 'log'), rerunFailed: true });
    // Lần 2 chỉ chạy file của requirement có test trượt (R01), không chạy lại cả bộ.
    expect(sh.calls).toEqual(['npm run db:up', 'npx playwright test', 'npx playwright test --grep @(R01)\\b']);
    expect(r).toMatchObject({ ok: true, total: 3, passed: 3, failed: [], flaky: ['AT-R01-02'] });
  });

  it('S2-93: lần 2 vẫn trượt thì là trượt thật; trượt nhiều (lỗi thật gần như chắc) hay lỗi dựng thì không chạy lại', async () => {
    const k = khung();
    const write = (specs: { title: string; ok: boolean }[]) => { mkdirSync(join(k, 'acceptance-report'), { recursive: true }); writeFileSync(join(k, 'acceptance-report', 'results.json'), report(specs)); };
    const still = fakeShell({ onRun: (line) => { if (line.startsWith('npx playwright test')) write([{ title: 'AT-R01-01 a', ok: true }, { title: 'AT-R01-02 b', ok: false }]); } });
    expect(await runAcceptance(k, still, { grep: null, logDir: k, rerunFailed: true })).toMatchObject({ ok: false, total: 2, passed: 1, failed: [{ id: 'AT-R01-02' }], flaky: [] });
    expect(still.calls).toHaveLength(3);
    const many = Array.from({ length: 10 }, (_, i) => ({ title: `AT-R0${i % 9 + 1}-0${i}`, ok: i > 5 }));
    const lots = fakeShell({ onRun: (line) => { if (line.startsWith('npx playwright test')) write(many); } });
    expect((await runAcceptance(k, lots, { grep: null, logDir: k, rerunFailed: true })).ok).toBe(false);
    expect(lots.calls).toEqual(['npm run db:up', 'npx playwright test']);
    const broken = fakeShell({ results: { 'npm run db:up': { code: 1, tail: 'docker' } } });
    await runAcceptance(k, broken, { grep: null, logDir: k, rerunFailed: true });
    expect(broken.calls).toEqual(['npm run db:up']);
  });

  it('không có test khớp grep thì đạt; không có báo cáo thì báo lỗi kèm log; DB không lên thì không chạy test', async () => {
    const k = khung();
    expect(await runAcceptance(k, fakeShell({ results: { 'npx playwright test': { code: 1, tail: 'Error: No tests found' } } }), { grep: null, logDir: k })).toMatchObject({ ok: true, total: 0 });
    expect((await runAcceptance(k, fakeShell({ results: { 'npx playwright test': { code: 1, tail: 'Cannot find module' } } }), { grep: null, logDir: k })).setupError).toMatch(/không ra báo cáo[\s\S]*Cannot find module/);
    const sh = fakeShell({ results: { 'npm run db:up': { code: 1, tail: 'docker not running' } } });
    expect((await runAcceptance(k, sh, { grep: null, logDir: k })).setupError).toMatch(/PostgreSQL/);
    expect(sh.calls).toEqual(['npm run db:up']);
  });

  it('G4 chỉ chạy test khi lint/build/test đơn vị đạt; test trượt làm G4 trượt; prompt sửa có id test và lệnh chạy lại', async () => {
    const k = khung();
    const fail = fakeShell({ results: { 'npm run lint': { code: 1, tail: 'lỗi lint' } } });
    const g = await runG4(k, fail, { integration: false, logDir: k, acceptance: { grep: null } });
    expect(g.acceptance).toBeUndefined();
    expect(fail.calls.some((c) => c.includes('playwright'))).toBe(false);
    const sh = fakeShell({ onRun: (line) => { if (line === 'npx playwright test') { mkdirSync(join(k, 'acceptance-report'), { recursive: true }); writeFileSync(join(k, 'acceptance-report', 'results.json'), report([{ title: 'AT-R01-02 Email trùng', ok: false, error: 'Expected: 409' }])); } }, results: { 'npx playwright test': { code: 1 } } });
    const g2 = await runG4(k, sh, { integration: false, logDir: k, acceptance: { grep: null } });
    expect(g2.passed).toBe(false);
    const fb = acceptanceFeedback(g2.acceptance).join('\n');
    expect(fb).toContain('0/1 đạt');
    expect(fb).toContain('AT-R01-02 Email trùng');
    expect(fb).toContain('npx playwright test --grep "AT-R01-02"');
    expect(fb).toContain('KHÔNG sửa acceptance/');
  });
});

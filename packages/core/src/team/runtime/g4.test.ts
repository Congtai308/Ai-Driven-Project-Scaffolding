import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeShell } from './fake-shell';
import { runG4 } from './g4';
import { cleanupTemp, tempDir } from './temp-repo';

afterEach(cleanupTemp);

const HDSD = '# HDSD\n## Cài đặt\n## Tài khoản dùng thử\n## Chức năng\n## Câu hỏi thường gặp\n';

describe('G4 sau mỗi phần build', () => {
  it('module: lint, typecheck, build, test; không kiểm Docker, không health', async () => {
    const dir = tempDir();
    const sh = fakeShell();
    const r = await runG4(dir, sh, { integration: false, logDir: join(dir, 'log') });
    expect(r.passed).toBe(true);
    expect(r.steps.map((s) => s.id)).toEqual(['lint', 'typecheck', 'build', 'test']);
    expect(sh.calls).not.toContain('docker info');
  });

  it('lint trượt: dừng ở bước đó, passed false', async () => {
    const dir = tempDir();
    const sh = fakeShell({ results: { 'npm run lint': { code: 1, tail: 'error x' } } });
    const r = await runG4(dir, sh, { integration: false, logDir: join(dir, 'log') });
    expect(r.passed).toBe(false);
    expect(r.steps.map((s) => s.id)).toEqual(['lint']);
  });

  it('tích hợp: thêm health và HDSD đủ mục; thiếu mục thì trượt', async () => {
    const dir = tempDir();
    mkdirSync(join(dir, 'docs'));
    writeFileSync(join(dir, 'docs', 'HDSD.md'), HDSD.replace('## Câu hỏi thường gặp\n', ''));
    const sh = fakeShell();
    const bad = await runG4(dir, sh, { integration: true, logDir: join(dir, 'log'), pollMs: 1 });
    expect(bad.steps.map((s) => s.id)).toEqual(['lint', 'typecheck', 'build', 'test', 'health']);
    expect(bad.hdsdMissing).toEqual(['Câu hỏi thường gặp']);
    expect(bad.passed).toBe(false);
    writeFileSync(join(dir, 'docs', 'HDSD.md'), HDSD);
    expect((await runG4(dir, fakeShell(), { integration: true, logDir: join(dir, 'log'), pollMs: 1 })).passed).toBe(true);
  });

  it('tích hợp không có HDSD: thiếu đủ 4 mục', async () => {
    const dir = tempDir();
    const r = await runG4(dir, fakeShell(), { integration: true, logDir: join(dir, 'log'), pollMs: 1 });
    expect(r.hdsdMissing).toHaveLength(4);
    expect(r.passed).toBe(false);
  });
});

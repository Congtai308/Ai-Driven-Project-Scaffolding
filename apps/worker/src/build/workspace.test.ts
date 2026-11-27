import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { prepareWorkspace } from './workspace';

/** Thư mục tạm KHÔNG dấu (tmpdir của máy tác giả nằm dưới C:\Users\NGUYỄN… nên dùng scratch riêng nếu có). */
function asciiTmp(prefix: string) {
  const base = /^[\x20-\x7E]+$/.test(tmpdir()) ? tmpdir() : join(process.cwd(), '..', '..', '.superpowers', 'tmp');
  mkdirSync(base, { recursive: true });
  return mkdtempSync(join(base, prefix));
}

function makePack() {
  const src = asciiTmp('pack-');
  mkdirSync(join(src, 'docs'));
  writeFileSync(join(src, 'PROMPT.md'), '# x');
  writeFileSync(join(src, 'docs', 'TASKS.md'), '- [ ] T01 a');
  return src;
}

const RUN = '0123456789abcdef-run';

describe('prepareWorkspace', () => {
  it('chép gói, git init và commit baseline', () => {
    const src = makePack();
    const builds = asciiTmp('builds-');
    const dir = prepareWorkspace({ srcDir: src, buildsDir: builds, slug: 'quan-ca-phe', runId: RUN, repoRoot: asciiTmp('repo-') });
    expect(dir).toBe(join(builds, 'quan-ca-phe-01234567'));
    expect(readFileSync(join(dir, 'docs', 'TASKS.md'), 'utf8')).toBe('- [ ] T01 a');
    expect(existsSync(join(dir, '.git'))).toBe(true);
    const log = execFileSync('git', ['log', '--oneline'], { cwd: dir, encoding: 'utf8' }).trim().split('\n');
    expect(log).toHaveLength(1);
  });

  it('từ chối BUILDS_DIR có dấu', () => {
    expect(() => prepareWorkspace({ srcDir: makePack(), buildsDir: 'D:\\Dự án\\builds', slug: 's', runId: RUN, repoRoot: asciiTmp('repo-') }))
      .toThrow(/không dấu/);
  });

  it('từ chối BUILDS_DIR nằm trong repo AIPSO', () => {
    const repo = asciiTmp('repo-');
    expect(() => prepareWorkspace({ srcDir: makePack(), buildsDir: join(repo, 'builds'), slug: 's', runId: RUN, repoRoot: repo }))
      .toThrow(/ngoài repo/);
  });

  it('thư mục đích đã có thì xóa và tạo lại', () => {
    const builds = asciiTmp('builds-');
    const stale = join(builds, 's-01234567');
    mkdirSync(stale, { recursive: true });
    writeFileSync(join(stale, 'cu.txt'), 'cũ');
    const dir = prepareWorkspace({ srcDir: makePack(), buildsDir: builds, slug: 's', runId: RUN, repoRoot: asciiTmp('repo-') });
    expect(existsSync(join(dir, 'cu.txt'))).toBe(false);
    expect(existsSync(join(dir, 'PROMPT.md'))).toBe(true);
  });
});

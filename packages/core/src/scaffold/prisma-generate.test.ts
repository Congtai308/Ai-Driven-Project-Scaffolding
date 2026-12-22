import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultPacksDir } from '../packs';

const SCRIPT = join(defaultPacksDir(), 'db-postgres-prisma', 'files', 'scripts', 'prisma-generate.mjs');
let root = '';
afterEach(() => (root ? rmSync(root, { recursive: true, force: true }) : undefined));

/** Backend giả: Prisma giả đếm số lần generate và tạo thư mục client. */
function backend(version = '7.10.1') {
  root = mkdtempSync(join(tmpdir(), 'NGUYỄN CÔNG TÀI prisma '));
  const be = join(root, 'backend');
  const prisma = join(root, 'node_modules', 'prisma');
  mkdirSync(join(prisma, 'build'), { recursive: true });
  writeFileSync(join(prisma, 'package.json'), JSON.stringify({ name: 'prisma', version }));
  writeFileSync(join(prisma, 'build', 'index.js'), [
    "const fs = require('node:fs'); const p = require('node:path');",
    "fs.mkdirSync(p.join(process.cwd(), 'src', 'generated', 'prisma'), { recursive: true });",
    "fs.appendFileSync(p.join(process.cwd(), 'calls.txt'), process.argv.slice(2).join(' ') + '\\n');",
  ].join('\n'));
  mkdirSync(join(be, 'prisma'), { recursive: true });
  writeFileSync(join(be, 'package.json'), '{"name":"backend"}');
  writeFileSync(join(be, 'prisma', 'schema.prisma'), 'model A { id Int @id }');
  return { be, prisma };
}
const run = (cwd: string) => spawnSync(process.execPath, [SCRIPT], { cwd, encoding: 'utf8' });
const calls = (be: string) => readFileSync(join(be, 'calls.txt'), 'utf8').trim().split('\n').length;

describe('scripts/prisma-generate.mjs của khung (S2-93)', () => {
  it('lần đầu generate; schema không đổi thì bỏ qua; schema đổi, mất client hay đổi phiên bản Prisma thì generate lại', () => {
    const { be, prisma } = backend();
    expect(run(be).status).toBe(0);
    expect(readFileSync(join(be, 'calls.txt'), 'utf8')).toBe('generate\n');
    const again = run(be);
    expect(again.status).toBe(0);
    expect(again.stdout).toContain('bỏ qua prisma generate');
    expect(calls(be)).toBe(1);
    writeFileSync(join(be, 'prisma', 'schema.prisma'), 'model A { id Int @id\n name String }');
    run(be);
    expect(calls(be)).toBe(2);
    rmSync(join(be, 'src', 'generated'), { recursive: true });
    run(be);
    expect(calls(be)).toBe(3);
    writeFileSync(join(prisma, 'package.json'), JSON.stringify({ name: 'prisma', version: '7.11.0' }));
    run(be);
    expect(calls(be)).toBe(4);
  });

  it('prisma generate lỗi: thoát lỗi, không ghi dấu (lần sau chạy lại)', () => {
    const { be, prisma } = backend();
    writeFileSync(join(prisma, 'build', 'index.js'), 'process.exit(3)');
    expect(run(be).status).toBe(3);
    expect(() => readFileSync(join(be, '.cache', 'prisma.hash'))).toThrow();
  });
});

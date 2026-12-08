import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyPatch, diffSnapshots, fixViolations, parseFixVerdict, restore, snapshot } from './fix-guard';

let dir: string;
const put = (rel: string, text: string) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), text);
};
const read = (rel: string) => readFileSync(join(dir, rel), 'utf8');
const pkg = (core: string) => JSON.stringify({ name: 'backend', scripts: { build: 'nest build' }, dependencies: { '@nestjs/core': core } }, null, 2);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'khung sửa '));
  put('backend/src/main.ts', 'main v1');
  put('backend/package.json', pkg('11.2.11'));
  put('docs/API.md', '# API');
  put('node_modules/x/index.js', 'bỏ qua');
  put('backend/dist/main.js', 'bỏ qua');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('fix-guard: kiểm diff của Agent sửa khung bằng code', () => {
  it('chụp khung bỏ node_modules, dist; diff ra file sửa và file mới', () => {
    const before = snapshot(dir);
    expect([...before.keys()].sort()).toEqual(['backend/package.json', 'backend/src/main.ts', 'docs/API.md']);
    put('backend/src/main.ts', 'main v2');
    put('frontend/src/x.ts', 'mới');
    const changes = diffSnapshots(before, snapshot(dir));
    expect(changes).toEqual([
      { path: 'backend/src/main.ts', before: 'main v1', after: 'main v2' },
      { path: 'frontend/src/x.ts', before: null, after: 'mới' },
    ]);
    expect(fixViolations(changes)).toEqual([]);
  });

  it('sửa tài liệu đặc tả, đổi phiên bản thư viện là vi phạm; đổi scripts thì được', () => {
    const before = snapshot(dir);
    put('docs/API.md', '# API sửa');
    put('backend/package.json', pkg('11.3.0'));
    expect(fixViolations(diffSnapshots(before, snapshot(dir)))).toEqual([
      'Không được đổi phiên bản thư viện trong backend/package.json',
      'Không được sửa docs/API.md',
    ]);
    // Đổi lệnh kiểm (scripts) hay cấu hình jest là vô hiệu cổng G3 ("lint": "echo ok"): vi phạm.
    const before2 = snapshot(dir);
    put('backend/package.json', JSON.stringify({ name: 'backend', scripts: { build: 'echo ok' }, dependencies: { '@nestjs/core': '11.3.0' } }, null, 2));
    expect(fixViolations(diffSnapshots(before2, snapshot(dir)))).toEqual(['Không được đổi scripts hoặc cấu hình jest trong backend/package.json']);
    const before3 = snapshot(dir);
    put('backend/package.json', JSON.stringify({ name: 'backend', scripts: { build: 'echo ok' }, dependencies: { '@nestjs/core': '11.3.0' }, jest: { testPathIgnorePatterns: ['src'] } }, null, 2));
    expect(fixViolations(diffSnapshots(before3, snapshot(dir)))).toEqual(['Không được đổi scripts hoặc cấu hình jest trong backend/package.json']);
  });

  it('bỏ qua file do hook metrics và trình biên dịch ghi (.metrics/, *.tsbuildinfo)', () => {
    const before = snapshot(dir);
    put('.metrics/events.jsonl', '{"e":"SessionStart"}');
    put('backend/tsconfig.tsbuildinfo', '{}');
    expect(diffSnapshots(before, snapshot(dir))).toEqual([]);
  });

  it('các file cấm khác: schema.prisma, acceptance, PROMPT.md, CONSTITUTION.md, package-lock.json', () => {
    const changes = ['backend/prisma/schema.prisma', 'acceptance/a.spec.ts', 'PROMPT.md', 'CONSTITUTION.md', 'package-lock.json'].map((path) => ({ path, before: 'a', after: 'b' }));
    expect(fixViolations(changes)).toHaveLength(5);
  });

  it('restore: file sửa về như cũ, file mới bị xóa', () => {
    const before = snapshot(dir);
    put('backend/src/main.ts', 'main v2');
    put('frontend/src/x.ts', 'mới');
    restore(dir, diffSnapshots(before, snapshot(dir)));
    expect(read('backend/src/main.ts')).toBe('main v1');
    expect(existsSync(join(dir, 'frontend/src/x.ts'))).toBe(false);
  });

  it('applyPatch: chỉ áp khi mọi file đúng bản trước; lệch một file thì không ghi gì', () => {
    const patch = [
      { path: 'backend/src/main.ts', before: 'main v1', after: 'main v2' },
      { path: 'frontend/src/x.ts', before: null, after: 'mới' },
    ];
    expect(applyPatch(dir, patch)).toBe(true);
    expect(read('backend/src/main.ts')).toBe('main v2');
    expect(read('frontend/src/x.ts')).toBe('mới');
    put('backend/src/main.ts', 'main v1');
    put('frontend/src/x.ts', 'khác');
    expect(applyPatch(dir, patch)).toBe(false);
    expect(read('backend/src/main.ts')).toBe('main v1');
  });

  it('parseFixVerdict: lấy dòng JSON cuối hợp lệ', () => {
    expect(parseFixVerdict('Đã sửa.\n{"fixed":["backend/src/main.ts"],"designIssue":null}')).toEqual({ fixed: ['backend/src/main.ts'], designIssue: null });
    expect(parseFixVerdict('```\n{"fixed":[],"designIssue":"API.md thiếu endpoint"}\n```')).toEqual({ fixed: [], designIssue: 'API.md thiếu endpoint' });
    expect(parseFixVerdict('không có json')).toEqual({ fixed: [], designIssue: null });
  });
});

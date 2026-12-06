import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { khungFiles, resolveInside } from './files.js';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI files '));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('tab File: chỉ mở file nằm trong khung', () => {
  it('đường dẫn tương đối hợp lệ → đường dẫn tuyệt đối trong khung', () => {
    expect(resolveInside(dir, 'docs/TASKS.md')).toBe(join(dir, 'docs', 'TASKS.md'));
    expect(resolveInside(dir, 'PROMPT.md')).toBe(join(dir, 'PROMPT.md'));
  });

  it('thoát ra ngoài khung, đường dẫn tuyệt đối, ổ đĩa khác: null', () => {
    for (const bad of ['../x.md', 'docs/../../x.md', '..\\x.md', 'C:/Windows/win.ini', '/etc/passwd', 'C:\\x.md', '\\\\server\\x', '']) {
      expect(resolveInside(dir, bad), bad).toBeNull();
    }
  });

  it('liệt kê tài liệu chính có thật (gốc trước, docs/ sau), bỏ file không có', async () => {
    await mkdir(join(dir, 'docs'));
    for (const f of ['PROMPT.md', 'README.md', 'DECISIONS.md', 'docs/TASKS.md', 'docs/API.md', 'docs/HDSD.md']) await writeFile(join(dir, f), '#');
    expect(await khungFiles(dir)).toEqual(['PROMPT.md', 'DECISIONS.md', 'README.md', 'docs/TASKS.md', 'docs/HDSD.md', 'docs/API.md']);
  });
});

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { seoCheck } from './seo-check.js';

const root = mkdtempSync(join(tmpdir(), 'seo-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const put = (rel: string, text: string) => {
  mkdirSync(join(root, rel, '..'), { recursive: true });
  writeFileSync(join(root, rel), text);
};

describe('kiểm SEO bằng code', () => {
  it('khung cũ chưa có phần SEO; ảnh thiếu chữ mô tả bị nêu tên file', async () => {
    put('frontend/src/features/a/A.tsx', '<img src={x} />\n<img\n  alt=""\n  src="y" />\n<Image src="z" />');
    put('frontend/src/features/a/B.tsx', '<img src={x} onError={(e) => hide(e)} alt={name} />');
    put('frontend/src/features/a/C.tsx', '<img {...props} />');
    expect(await seoCheck(root)).toEqual({ ready: false, noAlt: ['features/a/A.tsx'] });
    put('backend/src/common/seo.middleware.ts', 'export {}');
    expect((await seoCheck(root)).ready).toBe(true);
  });
});

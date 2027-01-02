/** Kiểm phần SEO của web bằng code (S2-155): khung có phần tiêu đề/sơ đồ trang, ảnh nào cũng có chữ mô tả. Không gọi AI. */
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Thẻ <img ...> có thể chứa dấu > bên trong {}, nên bắt theo từng khối ngoặc.
const IMG = /<img\b(?:\{(?:[^{}]|\{[^{}]*\})*\}|[^>{])*>/g;

export async function seoCheck(khung: string): Promise<{ ready: boolean; noAlt: string[] }> {
  const src = join(khung, 'frontend', 'src');
  const files = (await readdir(src, { recursive: true }).catch(() => [] as string[])).filter((f) => f.endsWith('.tsx'));
  const noAlt: string[] = [];
  for (const f of files.sort()) {
    const text = await readFile(join(src, f), 'utf8').catch(() => '');
    // {...props} có thể mang theo alt nên không kết luận là thiếu.
    if ((text.match(IMG) ?? []).some((tag) => !/\balt=|\{\.\.\./.test(tag))) noAlt.push(f.replace(/\\/g, '/'));
  }
  return { ready: existsSync(join(khung, 'backend', 'src', 'common', 'seo.middleware.ts')), noAlt };
}

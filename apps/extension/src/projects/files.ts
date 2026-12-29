import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

/** Tài liệu gốc của khung theo thứ tự hay dùng; báo cáo dự án, docs/TASKS.md, docs/HDSD.md đứng đầu docs/. */
const ROOT_FILES = ['PROMPT.md', 'PROMPT-DAY-DU.md', 'CLAUDE.md', 'PROCESS.md', 'DECISIONS.md', 'HISTORY.md', 'BAO-CAO-KHUNG.md', 'README.md'];
const DOCS_FIRST = ['docs/BAO-CAO-DU-AN.md', 'docs/TASKS.md', 'docs/HDSD.md'];

/**
 * Đường dẫn tuyệt đối của file trong khung từ đường dẫn tương đối webview gửi lên; null khi rỗng, tuyệt đối,
 * có ổ đĩa/UNC, hoặc thoát ra ngoài khung (".."). Webview là dữ liệu không tin cậy.
 */
export function resolveInside(khung: string, rel: string): string | null {
  if (!rel || isAbsolute(rel) || /^[a-zA-Z]:/.test(rel) || rel.startsWith('\\\\') || rel.startsWith('/')) return null;
  const root = resolve(khung);
  const abs = resolve(root, rel);
  const back = relative(root, abs);
  if (!back || back.startsWith('..') || isAbsolute(back) || back.split(sep).includes('..')) return null;
  return abs;
}

/** Tài liệu chính có trong khung (đường dẫn tương đối, dấu "/"): file gốc, rồi docs/*.md. */
export async function khungFiles(khung: string): Promise<string[]> {
  const root = ROOT_FILES.filter((f) => existsSync(join(khung, f)));
  const docs = await readdir(join(khung, 'docs')).then((xs) => xs.filter((x) => x.endsWith('.md')).map((x) => `docs/${x}`).sort(), () => [] as string[]);
  const first = DOCS_FIRST.filter((f) => docs.includes(f));
  return [...root, ...first, ...docs.filter((f) => !first.includes(f))];
}

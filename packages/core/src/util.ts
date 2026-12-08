import { createHash } from 'node:crypto';

/** JSON tất định: sắp xếp key, LF, kết thúc bằng newline (R-GEN-1). */
export function stableJson(value: unknown): string {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}

export function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, sortKeys((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Chuẩn hóa văn bản sinh ra: LF, không BOM, đúng 1 newline cuối. */
export function normalizeText(text: string): string {
  return `${(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`;
}

/** Windows PowerShell 5.1 chỉ đọc đúng tiếng Việt trong .ps1 khi file có UTF-8 BOM. */
export function withBom(path: string, text: string): string {
  return path.endsWith('.ps1') ? `\uFEFF${text}` : text;
}

/** Escape ký tự | trong ô bảng markdown. */
export function cell(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—';
  return String(value).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function table(headers: string[], rows: unknown[][]): string {
  const head = `| ${headers.join(' | ')} |`;
  const sep = `|${headers.map(() => '---').join('|')}|`;
  const body = rows.map((r) => `| ${r.map(cell).join(' | ')} |`);
  return [head, sep, ...body].join('\n');
}

/** Anchor kiểu GitHub cho tiêu đề markdown. */
export function anchor(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-');
}

export function code(text: string): string {
  return `\`${text}\``;
}

export function uniq<T>(items: T[]): T[] {
  return [...new Set(items)];
}

export function grepTag(scopes: string[]): string {
  return uniq(scopes).map((s) => `@${s}`).join('|');
}

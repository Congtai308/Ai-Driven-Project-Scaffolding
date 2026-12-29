import { readFileSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Bài học cho prompt viết SRS (S2-129): sau mỗi lần chạy, lấy chỗ tài liệu thiếu, mâu thuẫn, mơ hồ mà đội Agent đã bắt
 * được (code, không gọi AI) để lần viết SRS sau tránh. Lưu ở máy người dùng: globalStorage/srs-lessons.json.
 */
const MAX = 40;
const KINDS: Record<string, string> = { missing: 'Thiếu', contradiction: 'Mâu thuẫn', unclear: 'Mơ hồ' };

const data = <T>(aipsoDir: string, file: string): T | null => {
  try {
    return (JSON.parse(readFileSync(join(aipsoDir, 'spec', file), 'utf8')) as { data: T }).data;
  } catch {
    return null;
  }
};
const short = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 300);

export function lessonsFrom(aipsoDir: string, fromDocs: boolean): string[] {
  const critic = data<{ issues?: { kind: string; severity: string; owner: string; message: string }[] }>(aipsoDir, 'critic.json');
  // Lỗi của tiêu chí chấp nhận là do Agent viết, không phải do tài liệu.
  const issues = (critic?.issues ?? [])
    .filter((i) => KINDS[i.kind] && i.severity !== 'minor' && (i.owner === 'spec' || i.owner === 'domain'))
    .map((i) => short(`${KINDS[i.kind]}: ${i.message}`));
  const asked = fromDocs ? (data<{ questions?: { question: string }[] }>(aipsoDir, 'proposal.json')?.questions ?? []) : [];
  return [...issues, ...asked.map((q) => short(`Phải hỏi lại vì tài liệu chưa nói: ${q.question}`))];
}

/** Hai bài học chỉ khác mã requirement là một. */
const keyOf = (s: string) => s.replace(/\b[A-Z]{1,3}-?[A-Z]*\d+(-\d+)?\b/g, '#').toLowerCase();

export class LessonStore {
  readonly file: string;

  constructor(globalDir: string) {
    this.file = join(globalDir, 'srs-lessons.json');
  }

  async list(): Promise<string[]> {
    try {
      const v = JSON.parse(await readFile(this.file, 'utf8')) as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  async add(items: string[]): Promise<void> {
    if (!items.length) return;
    const seen = new Map<string, string>();
    for (const x of [...items].reverse().concat(await this.list())) if (!seen.has(keyOf(x))) seen.set(keyOf(x), x);
    await mkdir(join(this.file, '..'), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    await writeFile(tmp, `${JSON.stringify([...seen.values()].slice(0, MAX), null, 2)}\n`, 'utf8');
    await rename(tmp, this.file);
  }
}

export const withLessons = (prompt: string, lessons: string[]): string =>
  lessons.length ? `${prompt}\n\n# Lỗi thật ở các lần chạy trước (của đề khác)\nĐừng để SRS này mắc cùng KIỂU lỗi; không chép chức năng của đề khác vào.\n${lessons.map((l) => `- ${l}`).join('\n')}` : prompt;

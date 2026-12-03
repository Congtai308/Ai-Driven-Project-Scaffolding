import type { z } from 'zod';
import type { RunStore } from './types';

/** RunStore trong bộ nhớ: dùng cho test và chạy thử không cần đĩa. */
export class MemoryStore implements RunStore {
  readonly files = new Map<string, string>();

  async read<T>(rel: string, schema: z.ZodType<T>): Promise<T | null> {
    const text = this.files.get(rel);
    return text === undefined ? null : schema.parse(JSON.parse(text));
  }

  async write(rel: string, data: unknown): Promise<void> {
    this.files.set(rel, `${JSON.stringify(data, null, 2)}\n`);
  }

  async append(rel: string, line: unknown): Promise<void> {
    this.files.set(rel, `${this.files.get(rel) ?? ''}${JSON.stringify(line)}\n`);
  }

  async list(relDir: string): Promise<string[]> {
    const prefix = `${relDir.replace(/\/$/, '')}/`;
    return [...this.files.keys()]
      .filter((k) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
      .map((k) => k.slice(prefix.length))
      .sort();
  }
}

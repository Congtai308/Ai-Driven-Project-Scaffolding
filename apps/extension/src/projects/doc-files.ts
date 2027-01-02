/** Ba file bàn giao trong khung và file nào đã tạo, còn đúng không (S2-156). */
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

export const DOC_FILES = { guide: 'docs/HUONG-DAN-SU-DUNG.html', deploy: 'docs/HUONG-DAN-DEPLOY.html', report: 'docs/BAO-CAO-KIEM-THU.html' } as const;
export type DocKind = keyof typeof DOC_FILES;

/** Một phần được build lại sau `ms` thì thứ làm trước đó nói về mã đã đổi. */
export async function builtAfter(root: string, ms: number): Promise<boolean> {
  const parts = await readdir(join(root, 'modules')).catch(() => [] as string[]);
  const times = await Promise.all(parts.map((p) => stat(join(root, 'modules', p, 'module.json')).then((s) => s.mtimeMs, () => 0)));
  return times.some((t) => t > ms);
}

/** `stale`: bản kiểu cũ, web đã build lại, hoặc (báo cáo) đã kiểm thử lại sau khi lập. */
export async function docsState(khung: string, root: string, testedAt?: string): Promise<Partial<Record<DocKind, { stale: boolean }>>> {
  const out: Partial<Record<DocKind, { stale: boolean }>> = {};
  for (const [kind, rel] of Object.entries(DOC_FILES) as [DocKind, string][]) {
    const file = join(khung, rel);
    const text = await readFile(file, 'utf8').catch(() => null);
    if (text === null) continue;
    const at = (await stat(file)).mtimeMs;
    const old = !text.includes('class="screen"');
    const changed = kind !== 'deploy' && (await builtAfter(root, at));
    out[kind] = { stale: old || changed || (kind === 'report' && !!testedAt && Date.parse(testedAt) > at) };
  }
  return out;
}

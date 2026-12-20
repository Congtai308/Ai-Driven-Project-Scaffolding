import type { AcceptanceTest, Blueprint } from '@aipco/blueprint';

/**
 * Bộ hồi quy ở G4 của module (S2-93): bắt sớm lỗi lây sang module đã xong thay vì đợi tới Tích hợp. Mỗi file spec (scope + level)
 * reset DB về seed trước khi chạy và các test trong file chạy nối tiếp, nên test luồng đúng ĐỨNG ĐẦU file chạy riêng được.
 */

/** File chung nhiều module dùng: phần build sửa chúng thì chạy mọi test của các module đã xong. */
export const SHARED_FILES = ['backend/prisma/schema.prisma', 'backend/src/app.module.ts', 'frontend/src/router.tsx'];

export function regressionSet(
  bp: Pick<Blueprint, 'modules'>,
  tests: Pick<AcceptanceTest, 'id' | 'scope' | 'level' | 'polarity'>[],
  o: { done: string[]; changed: string[]; current: string },
): { scopes: string[]; ids: string[] } {
  const reqsOf = (m: string) => bp.modules.find((x) => x.id === m)?.requirements ?? [];
  const scopes = [...reqsOf(o.current)];
  const done = o.done.filter((m) => m !== o.current);
  if (o.changed.some((f) => SHARED_FILES.includes(f))) return { scopes: [...scopes, ...done.flatMap(reqsOf)], ids: [] };
  const firstOfFile = new Map<string, (typeof tests)[number]>();
  for (const t of [...tests].sort((a, b) => (a.id < b.id ? -1 : 1))) if (!firstOfFile.has(`${t.scope}/${t.level}`)) firstOfFile.set(`${t.scope}/${t.level}`, t);
  const ids = done.flatMap((m) => {
    const reqs = new Set(reqsOf(m));
    const pick = [...firstOfFile.values()].filter((t) => reqs.has(t.scope) && t.polarity === 'happy').sort((a, b) => (a.id < b.id ? -1 : 1))[0];
    return pick ? [pick.id] : [];
  });
  return { scopes, ids };
}

/** Biểu thức --grep của Playwright: tag requirement (@R05) và id test (tiêu đề bắt đầu bằng "AT-R03-01 "). */
export function acceptanceGrep(s: { scopes: string[]; ids: string[] }): string | null {
  const parts = [...(s.scopes.length ? [`@(${s.scopes.join('|')})\\b`] : []), ...(s.ids.length ? [`(${s.ids.join('|')}) `] : [])];
  return parts.length ? parts.join('|') : null;
}

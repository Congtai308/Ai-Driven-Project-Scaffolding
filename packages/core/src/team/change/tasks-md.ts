import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Mục "## Yêu cầu bổ sung CR-xx" trong docs/TASKS.md của khung: mỗi phiên build của CR một dòng, tick khi đạt G4. */

const HEAD = (id: string) => `## Yêu cầu bổ sung ${id}`;

/** Mã dòng của một phiên: CR01-S (file chung) hoặc CR01-<module>. */
export function crCode(id: string, moduleId: string | null): string {
  return `${id.replace('-', '')}-${moduleId ?? 'S'}`;
}

export function crSection(cr: { id: string; text: string }, items: { code: string; title: string }[]): string {
  return [
    HEAD(cr.id),
    '',
    `> ${cr.text.replace(/\n+/g, ' ')}`,
    '',
    ...items.map((x) => `- [ ] **${x.code} – ${x.title}**\n  - Đạt khi: làm đúng phần chênh của ${cr.id}, G4 đạt`),
    '',
  ].join('\n');
}

/** Khoảng của mục CR trong văn bản: từ tiêu đề tới tiêu đề "## " kế tiếp hoặc hết file. */
function range(md: string, id: string): [number, number] | null {
  const start = md.indexOf(`${HEAD(id)}\n`);
  if (start < 0) return null;
  const next = md.slice(start + 1).search(/^## /m);
  return [start, next < 0 ? md.length : start + 1 + next];
}

/** Thêm hoặc thay mục của một CR (giữ tick nếu dòng đã tick). */
export function upsertCrSection(md: string, id: string, section: string): string {
  const r = range(md, id);
  if (!r) return `${md.trimEnd()}\n\n${section}`;
  const old = md.slice(r[0], r[1]);
  const ticked = new Set([...old.matchAll(/^- \[x\] \*\*(\S+) –/gm)].map((m) => m[1]!));
  const merged = section.replace(/^- \[ \] \*\*(\S+) –/gm, (m, code: string) => (ticked.has(code) ? m.replace('[ ]', '[x]') : m));
  return `${md.slice(0, r[0])}${merged}${md.slice(r[1])}`;
}

/** Bản TASKS.md sinh mới (vá khung) giữ nguyên các mục yêu cầu bổ sung đang có. */
export function keepCrSections(next: string, cur: string | null): string {
  if (!cur) return next;
  const ids = [...cur.matchAll(/^## Yêu cầu bổ sung (CR-\d+)$/gm)].map((m) => m[1]!);
  let out = next;
  for (const id of ids) {
    const r = range(cur, id)!;
    out = upsertCrSection(out, id, cur.slice(r[0], r[1]).trimEnd() + '\n');
  }
  return out;
}

/** Ghi mục của CR vào docs/TASKS.md của khung (trước bước build; bước kiểm trước khi build commit cùng khung). */
export function writeCrTasks(khungDir: string, cr: { id: string; text: string }, items: { code: string; title: string }[]): void {
  const f = join(khungDir, 'docs', 'TASKS.md');
  if (!items.length || !existsSync(f)) return;
  writeFileSync(f, upsertCrSection(readFileSync(f, 'utf8'), cr.id, crSection(cr, items)), 'utf8');
}

/** Mã task Txx đã tick trong TASKS.md (giữ tick khi vá khung). */
export function doneTaskIds(md: string): string[] {
  return [...md.matchAll(/^- \[x\] \*\*(T\d+) –/gm)].map((m) => m[1]!);
}

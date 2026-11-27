/** Đếm task trong docs/TASKS.md: dòng checkbox có mã T\d+ (vd `- [ ] **T01 – …**`). */
export function countTasks(tasksMd: string): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const line of tasksMd.split(/\r?\n/)) {
    const m = /^\s*[-*]\s+\[([ xX])\]\s+(?:\*\*)?T\d+\b/.exec(line);
    if (!m) continue;
    total += 1;
    if (m[1] !== ' ') done += 1;
  }
  return { done, total };
}

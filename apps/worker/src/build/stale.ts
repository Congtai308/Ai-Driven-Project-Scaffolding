/**
 * Thư mục build cũ cần `docker compose stop` trước build mới: DB của gói giữ cổng 5432 cố định, và có thể
 * còn chạy nếu worker bị tắt đột ngột. `rows` theo thứ tự mới nhất trước.
 */
export function staleBuildDirs(rows: { outDir: string | null }[], exists: (dir: string) => boolean, max = 5): string[] {
  const out: string[] = [];
  for (const r of rows) {
    if (!r.outDir || out.includes(r.outDir) || !exists(r.outDir)) continue;
    out.push(r.outDir);
    if (out.length >= max) break;
  }
  return out;
}

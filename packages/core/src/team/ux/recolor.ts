/** Đổi màu mockup ở M11 (S2-134): viết lại khối màu rồi chụp lại bằng trình duyệt. Không gọi AI. */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SrsColors } from '@aipco/contracts';
import { inspectPage, type InspectOptions } from './browser';
import { colorize } from './srs-design';

export interface RecolorOptions {
  /** Thư mục .aipso/design/ui của dự án. */
  uiDir: string;
  skillsDir: string;
  direction: string;
  pages: { id: string; direction: string; html: string; kind?: 'app' | 'page' }[];
  base: SrsColors;
  colors: Partial<SrsColors>;
  /** null: không có Edge/Chrome, chỉ đổi file, ảnh giữ bản cũ. */
  browser: string | null;
  inspect?: (o: InspectOptions) => Promise<unknown>;
}

export async function recolorUi(o: RecolorOptions): Promise<void> {
  const dir = join(o.uiDir, 'mockups', o.direction);
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    if (!/\.(html|css)$/.test(f)) continue;
    const path = join(dir, f);
    const src = readFileSync(path, 'utf8');
    const out = colorize(src, o.base, o.colors, f.endsWith('.css') ? 'css' : 'html');
    if (out !== src) writeFileSync(path, out);
  }
  if (!o.browser) return;
  const inspect = o.inspect ?? inspectPage;
  // Lần lượt từng trang: chạy song song nhiều trình duyệt trong extension host dễ làm máy đứng.
  for (const p of o.pages.filter((x) => x.direction === o.direction)) {
    await inspect({ skillsDir: o.skillsDir, htmlPath: join(o.uiDir, p.html), outDir: join(o.uiDir, 'work', o.direction, p.id), kind: p.kind ?? 'page', browser: o.browser, cwd: join(o.uiDir, 'work', o.direction) });
  }
}

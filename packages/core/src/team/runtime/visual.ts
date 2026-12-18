import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { LlmImage } from '@aipco/llm';
import type { Shell } from './shell';

/** Một trang so được: route của web, mockup đã duyệt, ảnh chụp mockup ở 1440 và 390 px. */
export interface VisualTarget {
  id: string;
  route: string;
  /** Đường dẫn mockup trong khung (docs/mockups/<id>.html), để Build mở ra làm theo. */
  mockupDoc: string;
  mockup: Record<1440 | 390, string>;
}

export interface VisualPage {
  route: string;
  score: number;
  issues: string[];
}

export interface VisualReport {
  pages: VisualPage[];
  /** Trang lệch mockup nặng (điểm dưới 7): Build sửa một vòng. */
  needsFix: { route: string; mockup: string; score: number; issues: string[]; web: string[] }[];
  skipped?: string;
}

/** Chụp một URL ở cỡ màn (rộng × cao) ra file jpg; false khi lỗi. */
export type ShootFn = (url: string, file: string, width: number, height: number) => Promise<boolean>;
/** AI so ảnh web với ảnh mockup (thứ tự: mockup 1440, web 1440, mockup 390, web 390). */
export type CompareFn = (t: VisualTarget, images: LlmImage[]) => Promise<{ score: number; issues: string[] }>;

export const VISUAL_PASS = 7;
const MAX_PAGES = 12;
const SIZES: [1440 | 390, number][] = [[1440, 900], [390, 844]];

const readJson = (p: string): unknown => {
  try {
    const j = JSON.parse(readFileSync(p, 'utf8')) as { data?: unknown; meta?: unknown };
    return j && typeof j === 'object' && 'meta' in j ? j.data : j;
  } catch {
    return null;
  }
};

/**
 * Trang so được với mockup: mockup của hướng đã duyệt, route không có tham số (không đoán được dữ liệu thật), khách vào
 * được (trang cần đăng nhập mở ra là trang đăng nhập), có ảnh chụp mockup. Bộ nhận diện không phải trang của web.
 */
export function visualTargets(aipsoDir: string): VisualTarget[] {
  const ui = join(aipsoDir, 'design', 'ui');
  if (!existsSync(join(ui, 'final.json'))) return [];
  const doc = readJson(join(ui, 'ui.json')) as { chosen?: string | null; pages?: { id: string; direction: string; check?: { shots?: { w: number; path: string }[] } }[] } | null;
  const brief = readJson(join(ui, 'brief.json')) as { pages?: { id: string; route?: string }[]; routes?: { route: string; auth: string }[] } | null;
  if (!doc?.chosen || !brief) return [];
  const open = new Set((brief.routes ?? []).filter((r) => r.auth === 'public' || r.auth === 'guest').map((r) => r.route));
  const out: VisualTarget[] = [];
  for (const p of doc.pages ?? []) {
    if (p.direction !== doc.chosen || !/^[a-z][a-z-]*$/.test(p.id)) continue;
    const route = brief.pages?.find((b) => b.id === p.id)?.route ?? '';
    if (!route.startsWith('/') || route.includes(':') || route.includes('*') || !open.has(route)) continue;
    const shot = (w: number) => p.check?.shots?.find((s) => s.w === w)?.path;
    const d = shot(1440);
    const m = shot(390);
    if (!d || !m || !existsSync(join(ui, d)) || !existsSync(join(ui, m))) continue;
    out.push({ id: p.id, route, mockupDoc: `docs/mockups/${p.id}.html`, mockup: { 1440: join(ui, d), 390: join(ui, m) } });
  }
  return out.slice(0, MAX_PAGES);
}

const img = (p: string): LlmImage => ({ mediaType: 'image/jpeg', base64: readFileSync(p).toString('base64') });

/**
 * So web build ra với mockup đã duyệt (S2-81, tùy chọn ở M1, mặc định bật): bật DB và web, chờ backend và frontend sẵn
 * sàng, chụp từng trang ở 1440 và 390 px, AI so với ảnh mockup và chấm 0–10. Luôn tắt web khi xong.
 */
export async function compareWithMockups(o: { khung: string; aipsoDir: string; shell: Shell; outDir: string; shoot: ShootFn; ask: CompareFn; pollMs?: number; waitMs?: number }): Promise<VisualReport> {
  const targets = visualTargets(o.aipsoDir);
  if (!targets.length) return { pages: [], needsFix: [], skipped: 'Không có trang mẫu nào so được (cần mockup đã duyệt, route không tham số, không cần đăng nhập).' };
  mkdirSync(o.outDir, { recursive: true });
  await o.shell.run('npm', ['run', 'db:up'], { cwd: o.khung, timeoutMs: 3 * 60_000 });
  const web = o.shell.start('npm', ['run', 'dev:all'], { cwd: o.khung, logFile: join(o.outDir, 'web.log') });
  try {
    const ready = async (url: string) => {
      const until = Date.now() + (o.waitMs ?? 180_000);
      while (Date.now() < until) {
        const r = await o.shell.httpGet(url, 3000);
        if (r && r.status < 500) return true;
        await new Promise((res) => setTimeout(res, o.pollMs ?? 2000));
      }
      return false;
    };
    if (!(await ready('http://localhost:4000/api/health')) || !(await ready('http://localhost:3000/'))) {
      return { pages: [], needsFix: [], skipped: `Không so được vì web chưa chạy sau ${Math.round((o.waitMs ?? 180_000) / 60_000)} phút (xem ${join(o.outDir, 'web.log')}).` };
    }
    const pages: VisualPage[] = [];
    const needsFix: VisualReport['needsFix'] = [];
    for (const t of targets) {
      const web: string[] = [];
      for (const [w, h] of SIZES) {
        const file = join(o.outDir, `${t.id}-${w}.jpg`);
        if (await o.shoot(`http://localhost:3000${t.route}`, file, w, h)) web.push(file);
      }
      if (web.length < SIZES.length) continue;
      const r = await o.ask(t, [img(t.mockup[1440]), img(web[0]!), img(t.mockup[390]), img(web[1]!)]);
      const score = Math.round(r.score * 10) / 10;
      pages.push({ route: t.route, score, issues: r.issues });
      if (score < VISUAL_PASS && r.issues.length) needsFix.push({ route: t.route, mockup: t.mockupDoc, score, issues: r.issues, web });
    }
    return { pages, needsFix };
  } finally {
    await web.stop();
  }
}

/** Chụp bằng Edge/Chrome có sẵn qua cdp.mjs của taste (đóng gói trong extension). */
export function cdpShooter(skillsDir: string, browser: string): ShootFn {
  return async (url, file, width, height) => {
    const prev = process.env.CHROME_PATH;
    process.env.CHROME_PATH = browser;
    try {
      const cdp = (await import(pathToFileURL(join(skillsDir, 'taste/scripts/lib/cdp.mjs')).href)) as {
        Browser: { launch(o?: { width?: number; height?: number }): Promise<{ newPage(o: { width: number; height: number; mobile?: boolean }): Promise<{ goto(u: string, o?: { settleMs?: number }): Promise<void>; screenshot(o: { path: string }): Promise<unknown>; close(): Promise<void> }>; close(): Promise<void> }> };
      };
      const b = await cdp.Browser.launch({ width, height });
      try {
        const page = await b.newPage({ width, height, mobile: width < 600 });
        await page.goto(url, { settleMs: 1500 });
        await page.screenshot({ path: file });
        await page.close();
        return true;
      } finally {
        await b.close();
      }
    } catch {
      return false;
    } finally {
      if (prev === undefined) delete process.env.CHROME_PATH;
      else process.env.CHROME_PATH = prev;
    }
  };
}

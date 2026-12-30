import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LlmImage } from '@aipco/llm';
import type { Shell } from './shell';
import { captureSite, type SiteAccount, type SiteBrowser } from './site-shots';

/** Một trang so được: route của web, mockup đã duyệt, ảnh chụp mockup ở 1440 và 390 px. */
export interface VisualTarget {
  id: string;
  route: string;
  auth: string;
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

/** AI so ảnh web với ảnh mockup (thứ tự: mockup 1440, web 1440, mockup 390, web 390). */
export type CompareFn = (t: VisualTarget, images: LlmImage[]) => Promise<{ score: number; issues: string[] }>;

export const VISUAL_PASS = 7;

const readJson = (p: string): unknown => {
  try {
    const j = JSON.parse(readFileSync(p, 'utf8')) as { data?: unknown; meta?: unknown };
    return j && typeof j === 'object' && 'meta' in j ? j.data : j;
  } catch {
    return null;
  }
};

/**
 * Trang so được với mockup: mọi trang của hướng đã duyệt có ảnh chụp mockup (S2-138), kể cả trang cần đăng nhập và route
 * có tham số (mở bằng liên kết thật trên web). Bộ nhận diện và trang 404 không phải trang để so.
 */
export function visualTargets(aipsoDir: string): VisualTarget[] {
  const ui = join(aipsoDir, 'design', 'ui');
  if (!existsSync(join(ui, 'final.json'))) return [];
  const doc = readJson(join(ui, 'ui.json')) as { chosen?: string | null; pages?: { id: string; direction: string; check?: { shots?: { w: number; path: string }[] } }[] } | null;
  const brief = readJson(join(ui, 'brief.json')) as { pages?: { id: string; route?: string }[]; routes?: { route: string; auth: string }[] } | null;
  if (!doc?.chosen || !brief) return [];
  const auth = new Map((brief.routes ?? []).map((r) => [r.route, r.auth]));
  const out: VisualTarget[] = [];
  for (const p of doc.pages ?? []) {
    if (p.direction !== doc.chosen || !/^[a-z][a-z-]*$/.test(p.id)) continue;
    const route = brief.pages?.find((b) => b.id === p.id)?.route ?? '';
    if (!route.startsWith('/') || route.includes('*')) continue;
    const shot = (w: number) => p.check?.shots?.find((s) => s.w === w)?.path;
    const d = shot(1440);
    const m = shot(390);
    if (!d || !m || !existsSync(join(ui, d)) || !existsSync(join(ui, m))) continue;
    out.push({ id: p.id, route, auth: auth.get(route) ?? 'public', mockupDoc: `docs/mockups/${p.id}.html`, mockup: { 1440: join(ui, d), 390: join(ui, m) } });
  }
  return out;
}

const img = (p: string): LlmImage => ({ mediaType: 'image/jpeg', base64: readFileSync(p).toString('base64') });

/**
 * So web build ra với mockup đã duyệt (S2-81, tùy chọn ở M1, mặc định bật): bật DB và web (tắt khi xong), đăng nhập tài
 * khoản mẫu, chụp màn đầu từng trang ở 1440 và 390 px, AI so với ảnh mockup và chấm 0–10. Điểm của cặp ảnh đã chấm được
 * nhớ lại (scores.json) nên dừng giữa chừng rồi chạy tiếp không trả token lần nữa.
 */
export async function compareWithMockups(o: { khung: string; aipsoDir: string; shell: Shell; outDir: string; open: () => Promise<SiteBrowser>; ask: CompareFn; pollMs?: number; waitMs?: number; progress?: (s: string) => void }): Promise<VisualReport> {
  const targets = visualTargets(o.aipsoDir);
  if (!targets.length) return { pages: [], needsFix: [], skipped: 'Không có trang mẫu nào so được (cần mockup đã duyệt).' };
  const bp = readJson(join(o.khung, 'blueprint.json')) as { project?: { name?: string }; seed?: { accounts?: SiteAccount[] } } | null;
  const sitePages = targets.map((t) => ({ route: t.route, name: t.id, auth: t.auth, layout: t.auth === 'public' || t.auth === 'guest' ? 'shop' : /admin|quan-tri|staff/i.test(t.route) ? 'admin' : 'auth', requirements: [] }));
  let captured;
  try {
    captured = await captureSite({ khung: o.khung, shell: o.shell, outDir: o.outDir, pages: sitePages, accounts: bp?.seed?.accounts ?? [], open: o.open, fold: true, mobileAll: true, ...(o.progress ? { progress: o.progress } : {}), ...(bp?.project?.name ? { projectName: bp.project.name } : {}), ...(o.pollMs ? { pollMs: o.pollMs } : {}), ...(o.waitMs ? { waitMs: o.waitMs } : {}) });
  } catch (e) {
    return { pages: [], needsFix: [], skipped: `Không so được: ${(e as Error).message}` };
  }
  const cacheFile = join(o.outDir, '..', 'scores.json');
  const cache = (readJson(cacheFile) ?? {}) as Record<string, { score: number; issues: string[] }>;
  const pages: VisualPage[] = [];
  const needsFix: VisualReport['needsFix'] = [];
  for (const [i, t] of targets.entries()) {
    const shot = captured.shots.find((s) => s.page === sitePages[i]);
    if (!shot?.mobile) continue;
    const web = [shot.file, shot.mobile];
    const files = [t.mockup[1440], web[0]!, t.mockup[390], web[1]!];
    const key = createHash('sha256').update(t.route).update(Buffer.concat(files.map((f) => readFileSync(f)))).digest('hex');
    let r = cache[key];
    if (!r) {
      r = await o.ask(t, files.map(img));
      cache[key] = r;
      writeFileSync(cacheFile, JSON.stringify(cache));
    }
    const score = Math.round(r.score * 10) / 10;
    pages.push({ route: t.route, score, issues: r.issues });
    if (score < VISUAL_PASS && r.issues.length) needsFix.push({ route: t.route, mockup: t.mockupDoc, score, issues: r.issues, web });
  }
  return { pages, needsFix };
}

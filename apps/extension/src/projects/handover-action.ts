/** Ghi tài liệu bàn giao vào khung và chạy kiểm thử lại (S2-150). Không gọi AI. */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { STORE_PATHS, type ProjectView } from '@aipco/contracts';
import { gitAt, runG3Checks, type Shell, type SitePage } from '@aipco/core/team';
import { testCriteria } from '../webview/criteria.js';
import { capturePages, guideFeatures, missingNote, parseHdsd } from './guide-data.js';
import { deployGuide, testReport, userGuide, type GuideImages, type HandoverBp } from './handover.js';
import { readProjectView, readUiShots } from './view.js';

export const DOC_FILES = { guide: 'docs/HUONG-DAN-SU-DUNG.html', deploy: 'docs/HUONG-DAN-DEPLOY.html', report: 'docs/BAO-CAO-KIEM-THU.html' } as const;
export type DocKind = keyof typeof DOC_FILES;

/** Lý do chưa được làm; null là làm được. `dirty`: git status của khung, trừ docs/. */
export function notReady(view: ProjectView, dirty: string): string | null {
  if (!view.build?.parts.some((p) => p.part === '_integration' && p.g4.passed)) return 'Web chưa build xong. Bấm Build đủ chức năng trước.';
  return dirty.trim() ? 'Khung đang có thay đổi dở. Bấm Chạy tiếp cho xong (hoặc commit phần bạn tự sửa) rồi làm lại.' : null;
}

async function project(dir: string) {
  const view = await readProjectView(dir);
  if (!view?.scaffold) throw new Error('Chưa có khung. Dựng khung xong rồi mới làm được bước này.');
  const khung = join(dir, view.scaffold.outDir);
  const dirty = existsSync(join(khung, '.git')) ? await gitAt(khung).raw(['status', '--porcelain', '--', '.', ':!docs', ':!.aipso']) : '';
  const why = notReady(view, dirty);
  if (why) throw new Error(why);
  return { view, khung };
}

/** Ảnh mockup đã duyệt theo tên trang. */
async function shotsByPage(dir: string, view: Awaited<ReturnType<typeof project>>['view']): Promise<Record<string, string>> {
  const pages = (view.ui?.pages ?? []).filter((p) => p.direction === view.ui?.chosen);
  const paths = pages.map((p) => ({ name: p.name, path: p.check.shots.find((s) => s.w === 1440)?.path })).filter((p): p is { name: string; path: string } => !!p.path);
  const out: Record<string, string> = {};
  for (let i = 0; i < paths.length; i += 8) {
    const got = await readUiShots(dir, paths.slice(i, i + 8).map((p) => p.path));
    for (const p of paths.slice(i, i + 8)) if (got[p.path]) out[p.name] = got[p.path]!;
  }
  return out;
}

/** Chụp web đang chạy và đo chỗ khoanh; `terms`: trang nào cần tìm những chữ gì. */
export type CaptureGuide = (o: { khung: string; pages: SitePage[]; accounts: { email: string; password: string; role: string }[]; terms: Record<string, string[][]> }) => Promise<{ images: GuideImages; failed: { route: string; why: string }[] }>;

async function guide(dir: string, view: Awaited<ReturnType<typeof project>>['view'], khung: string, bp: HandoverBp, o: { capture?: CaptureGuide; note?: (text: string) => void }): Promise<string> {
  const hdsd = parseHdsd(await readFile(join(khung, 'docs/HDSD.md'), 'utf8').catch(() => ''));
  const features = guideFeatures(bp, hdsd.features);
  if (!features.length) throw new Error('Web chưa có mục "## Chức năng" trong docs/HDSD.md nên chưa viết được hướng dẫn.');
  const terms: Record<string, string[][]> = {};
  for (const s of features.flatMap((f) => f.steps)) {
    const list = (terms[s.route] ??= []);
    if (s.terms.length && !list.some((t) => t.join('|') === s.terms.join('|'))) list.push(s.terms);
  }
  const all = bp.pages ?? [];
  const routes = Object.keys(terms);
  let images: GuideImages = {};
  let failed: { route: string; why: string }[] = [];
  let why = '';
  try {
    if (!o.capture) throw new Error('không có trình duyệt Edge hoặc Chrome');
    ({ images, failed } = await o.capture({ khung, pages: capturePages(all, routes) as unknown as SitePage[], accounts: bp.seed?.accounts ?? [], terms }));
  } catch (e) {
    why = `Chưa chụp được web đang chạy (${(e as Error).message}) nên hướng dẫn dùng ảnh giao diện đã duyệt, không khoanh chỗ bấm.`;
  }
  const note = why || missingNote(all, routes, images, failed);
  if (note) {
    o.note?.(note);
    const shots = await shotsByPage(dir, view);
    for (const p of all) if (!images[p.route] && shots[p.name]) images[p.route] = { src: shots[p.name]!, marks: {} };
  }
  return userGuide(bp, hdsd, features, images);
}

export async function makeDoc(dir: string, kind: DocKind, now = new Date(), o: { capture?: CaptureGuide; note?: (text: string) => void } = {}): Promise<string> {
  const { view, khung } = await project(dir);
  const bp = JSON.parse(await readFile(join(khung, 'blueprint.json'), 'utf8')) as HandoverBp;
  let html: string;
  if (kind === 'guide') html = await guide(dir, view, khung, bp, o);
  else if (kind === 'deploy') html = deployGuide(bp, khung);
  else html = testReport(view.name, now.toISOString(), testCriteria(view));
  const rel = DOC_FILES[kind];
  await mkdir(join(khung, 'docs'), { recursive: true });
  await writeFile(join(khung, rel), html, 'utf8');
  // Commit riêng đúng file này: để lại chưa commit thì lần build sau coi là Agent viết ngoài vùng.
  if (existsSync(join(khung, '.git'))) {
    const git = gitAt(khung);
    await git.raw(['add', '-f', '--', rel]);
    if ((await git.raw(['status', '--porcelain', '--', rel])).trim()) await git.raw(['commit', '-q', '-m', `docs: ${rel.slice(5)}`, '--', rel]);
  }
  return join(khung, rel);
}

/** Lint, typecheck, build, test trên mã hiện tại; không bật cơ sở dữ liệu và không giữ cổng nào. */
export async function runTests(dir: string, shell: Shell, signal?: AbortSignal, now = new Date()): Promise<{ ok: number; total: number }> {
  const { khung } = await project(dir);
  const logDir = join(dir, '.aipso', 'tmp', 'test-run');
  await mkdir(logDir, { recursive: true });
  const steps = await runG3Checks(khung, shell, { only: ['lint', 'typecheck', 'build', 'test'], logDir, ...(signal ? { signal } : {}) });
  await mkdir(join(dir, '.aipso', 'design'), { recursive: true });
  await writeFile(join(dir, '.aipso', STORE_PATHS.testRun), `${JSON.stringify({ at: now.toISOString(), steps }, null, 2)}\n`, 'utf8');
  return { ok: steps.filter((s) => s.ok).length, total: steps.length };
}

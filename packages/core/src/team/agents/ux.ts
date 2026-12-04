import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';
import { loadKb, kbBrief, recommend, type Kb } from '@aipco/design-kb';
import { ARTIFACT_PATHS, PageCheck, UiDirections, type TopicFile, type UiBrief, type UiDirection, type UiPage } from '@aipco/contracts';
import { z } from 'zod';
import { sha256 } from '../../util';
import { askStructured } from '../llm-task';
import type { AgentContext, TeamTask } from '../types';
import { askHtml } from '../ux/ask-html';
import { findBrowser, inspectPage, type InspectOptions } from '../ux/browser';
import { UX_PROMPTS, uxSystem } from '../ux/prompts';
import { pageGates } from './ux-gates';

const run = promisify(execFile);

/** Vòng tự sửa tối đa mỗi trang (spec mục 4). */
export const UX_FIX_ROUNDS = 2;

export interface UxOptions {
  topic: Pick<TopicFile, 'name' | 'uiStyle'>;
  /** Thư mục skill đóng gói (apps/extension/skills). */
  skillsDir: string;
  /** Thư mục tuyệt đối .aipso/design/ui của dự án: mockup, ảnh, thư mục làm việc của draw/inspect. */
  uiDir: string;
  /** Mặc định tìm Edge/Chrome có sẵn. */
  browser?: string | null;
  /** Thay bộ chụp/đo (test). */
  inspect?: (o: InspectOptions) => Promise<PageCheck>;
}

/** Loại hệ thống (tiếng Việt) → loại sản phẩm của draw.mjs --app. */
export function drawKind(systemType: string): string {
  const s = systemType.toLowerCase();
  if (/tài chính|ví|kế toán|ngân hàng/.test(s)) return 'finance';
  if (/bán hàng|cửa hàng|thương mại|shop|siêu thị/.test(s)) return 'commerce';
  if (/hỗ trợ|chăm sóc khách|ticket/.test(s)) return 'support';
  if (/sự kiện|cộng đồng|câu lạc bộ/.test(s)) return 'community';
  if (/báo cáo|thống kê/.test(s)) return 'report';
  return 'smb-admin';
}

const screenFor = (brief: UiBrief, page: UiBrief['pages'][number]) => (brief.roles.find((r) => r.code === page.role)?.kind === 'admin' ? 'overview' : 'list');

/** Seed tất định theo đề tài: cùng đề thì cùng 3 hướng (chạy lại dùng được cache). */
const seedOf = (b: UiBrief) => parseInt(sha256(`${b.projectName}|${b.systemType}|${b.uiStyle}`).slice(0, 8), 16) & 0x7fffffff;

const DirectionAi = z.object({
  directions: z.array(z.object({ id: z.string(), idea: z.string().min(1) })).min(1),
  recommended: z.string(),
  reason: z.string().min(1),
  keywords: z.array(z.string()).max(5).default([]),
});

interface Dealt {
  id: string;
  sheet: string;
  direction: Omit<UiDirection, 'idea'>;
}

/** Chạy draw.mjs của taste: --options để biết các hướng, rồi --style từng hướng để có bộ thông số. */
async function deal(o: UxOptions, brief: UiBrief): Promise<Dealt[]> {
  const page = brief.pages[0]!;
  const work = join(o.uiDir, 'work');
  mkdirSync(work, { recursive: true });
  const draw = join(o.skillsDir, 'taste/scripts/draw.mjs');
  const seed = seedOf(brief);
  const base = ['--app', '--kind', drawKind(brief.systemType), '--brief', `${brief.projectName}: ${brief.systemType}; ${page.purpose}`, '--screens', screenFor(brief, page), '--theme', 'light', '--seed', String(seed)];
  const env = { ...process.env, TASTE_SKILL_HISTORY: join(work, 'history.json') };
  const opts = { cwd: work, env, timeout: 60_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true };
  const list = (await run(process.execPath, [draw, ...base, '--options', '3', '--out', join(work, 'options')], opts)).stdout;
  const ids = [...list.matchAll(/^## `([a-z-]+)`/gm)].map((m) => m[1]!).slice(0, 3);
  if (!ids.length) throw new Error('draw.mjs không chia được hướng nào cho đề tài này');
  const out: Dealt[] = [];
  for (const id of ids) {
    const dir = join(work, id);
    const sheet = (await run(process.execPath, [draw, ...base, '--style', id, '--out', dir], opts)).stdout;
    const d = JSON.parse(readFileSync(join(dir, 'direction.json'), 'utf8')) as { seed: number; style: { name: string; tokens: Record<string, unknown> & { font?: { family?: string }; radius?: { card?: number }; gap?: number } } };
    const t = d.style.tokens;
    const colors = Object.fromEntries(Object.entries(t).filter(([, v]) => typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v as string))) as Record<string, string>;
    out.push({ id, sheet, direction: { id, name: d.style.name, seed: d.seed, kind: 'app', tokens: { colors, font: t.font?.family ?? 'system-ui', radius: t.radius?.card ?? 8, gap: t.gap ?? 12 } } });
  }
  return out;
}

const b64 = (p: string) => readFileSync(p).toString('base64');

/**
 * Vẽ một trang theo một hướng, chụp + đo, tự sửa tối đa 2 vòng khi trượt cổng (gửi ảnh 1440 + 390 và lỗi cho AI).
 * HTML ghi vào mockups/<hướng>/<trang>.html; kết quả đo ở work/<hướng>/<trang>/.
 */
export async function drawPage(ctx: AgentContext, o: UxOptions, brief: UiBrief, page: UiBrief['pages'][number], dealt: Dealt, kb: string, prior?: { html: string; request: string }): Promise<UiPage> {
  const sys = (step: 'page' | 'fix' | 'revise') => uxSystem(step, { skillsDir: o.skillsDir, kind: 'app', projectName: brief.projectName, kb: `${dealt.sheet}\n\n${kb}` });
  const data = { tomTat: brief, trang: page, ...(prior ? { yeuCauSua: prior.request } : {}) };
  const htmlRel = join('mockups', dealt.id, `${page.id}.html`);
  const htmlPath = join(o.uiDir, htmlRel);
  mkdirSync(join(o.uiDir, 'mockups', dealt.id), { recursive: true });
  const inspect = o.inspect ?? inspectPage;
  const browser = o.browser === undefined ? findBrowser() : o.browser;
  const measure = () => inspect({ skillsDir: o.skillsDir, htmlPath, outDir: join(o.uiDir, 'work', dealt.id, page.id), kind: 'app', browser, cwd: join(o.uiDir, 'work', dealt.id) });

  let r = prior
    ? await askHtml(ctx, { promptVersion: UX_PROMPTS.revise, system: sys('revise'), data, text: `Bản hiện tại:\n\`\`\`html\n${prior.html}\n\`\`\`` })
    : await askHtml(ctx, { promptVersion: UX_PROMPTS.page, system: sys('page'), data });
  writeFileSync(htmlPath, r.html);
  let check = await measure();
  let rounds = 0;
  for (let errs = pageGates(r.html, page, brief, check); errs.length && rounds < UX_FIX_ROUNDS; errs = pageGates(r.html, page, brief, check)) {
    rounds++;
    const shot = (w: number) => check.shots.find((s) => s.w === w)?.path;
    const images = [shot(1440), shot(390)].filter((p): p is string => !!p && existsSync(p)).map((p) => ({ mediaType: 'image/jpeg' as const, base64: b64(p) }));
    r = await askHtml(ctx, {
      promptVersion: UX_PROMPTS.fix,
      system: sys('fix'),
      data,
      text: `Bản lượt trước:\n\`\`\`html\n${r.html}\n\`\`\`\n\nCổng AIPSO chưa đạt:\n${errs.map((e) => `- ${e}`).join('\n')}\n\nCảnh báo đo: ${check.warns.slice(0, 10).join(' | ') || 'không có'}\n\nẢnh chụp thật 1440 px và 390 px đính kèm.`,
      images,
    });
    writeFileSync(htmlPath, r.html);
    check = await measure();
  }
  const rel = (p: string) => relative(o.uiDir, p).split('\\').join('/');
  return { id: page.id, direction: dealt.id, html: htmlRel.split('\\').join('/'), check: { ...check, shots: check.shots.map((s) => ({ ...s, path: rel(s.path) })) }, rounds, notes: r.notes.slice(0, 2000) };
}

const kbCache = new Map<string, Kb>();
const kbOf = (skillsDir: string) => {
  const k = kbCache.get(skillsDir) ?? loadKb(join(skillsDir, 'ui-ux-pro-max/data'));
  kbCache.set(skillsDir, k);
  return k;
};

/** Cổng của việc: mọi trang đạt cổng AIPSO sau tối đa 2 vòng tự sửa (trượt thì Agent tổng làm lại theo FR-43). */
export function uiPagesGate(uiDir: string, brief: UiBrief, pages: UiPage[]): string[] {
  return pages.flatMap((p) => {
    const page = brief.pages.find((x) => x.id === p.id);
    const path = join(uiDir, p.html);
    if (!page || !existsSync(path)) return [`Thiếu mockup ${p.html}`];
    return pageGates(readFileSync(path, 'utf8'), page, brief, p.check).map((e) => `[${p.direction}/${p.id}] ${e}`);
  });
}

/**
 * Agent UX/UI bước chia hướng (FR-68): code chia tối đa 3 hướng bằng draw.mjs và tra ui-ux-pro-max, AI viết ý tưởng
 * và chọn hướng đề xuất, rồi vẽ trang đại diện ở mỗi hướng song song, chụp + đo + tự sửa.
 */
export function uxDirectionTask(o: UxOptions): TeamTask<UiDirections> {
  return {
    id: 'ux-direction',
    agent: 'ux',
    step: 'design',
    inputs: ['uiBrief'],
    output: { kind: 'uiDirection', path: ARTIFACT_PATHS.uiDirection, schema: UiDirections },
    gate: (d, inputs) => uiPagesGate(o.uiDir, inputs.uiBrief as UiBrief, d.pages),
    run: async (ctx) => {
      const brief = ctx.inputs.uiBrief as UiBrief;
      const kb = kbOf(o.skillsDir);
      const dealt = await deal(o, brief);
      const kbText = kbBrief(recommend(kb, { systemType: brief.systemType, uiStyle: brief.uiStyle }));
      const ai = await askStructured(ctx, {
        promptVersion: UX_PROMPTS.direction,
        system: uxSystem('direction', { skillsDir: o.skillsDir, kind: 'app', projectName: brief.projectName, kb: kbText }),
        schema: DirectionAi,
        data: { tomTat: brief, huong: dealt.map((d) => ({ id: d.id, ten: d.direction.name, boThongSo: d.sheet.slice(0, 1500) })) },
      });
      const ideaOf = new Map(ai.directions.map((d) => [d.id, d.idea]));
      const directions = dealt.map((d) => ({ ...d.direction, idea: ideaOf.get(d.id) ?? d.direction.name }));
      const recommended = dealt.some((d) => d.id === ai.recommended) ? ai.recommended : dealt[0]!.id;
      const page = brief.pages[0]!;
      const pages = await Promise.all(dealt.map((d) => drawPage(ctx, o, brief, page, d, kbText)));
      return UiDirections.parse({ directions, recommended, reason: ai.reason, pages });
    },
  };
}

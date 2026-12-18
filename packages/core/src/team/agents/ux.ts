import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { promisify } from 'node:util';
import { loadKb, kbBrief, recommend, type Kb } from '@aipco/design-kb';
import { ARTIFACT_PATHS, PageCheck, UiApproval, UiDirections, UiDoc, type Approvals, type TopicFile, type UiBrief, type UiDirection, type UiPage } from '@aipco/contracts';
import { z } from 'zod';
import { sha256, stableJson } from '../../util';
import { askStructured } from '../llm-task';
import { AiUnavailableError, AwaitUserError, type AgentContext, type TeamTask } from '../types';
import { mapLimit, UX_CONCURRENCY } from '../ux/limit';
import { askHtml } from '../ux/ask-html';
import { findBrowser, inspectPage, type InspectOptions } from '../ux/browser';
import { fontNote, viFont } from '../ux/fonts';
import { productProfile, toneFor, type ProductProfile } from '../ux/profile';
import { SHARED_CSS, UX_PROMPTS, uxSystem } from '../ux/prompts';
import { withChanges, type TeamInput } from './analysis';
import { guideGates, pageGates, sharedGates, splitGuide } from './ux-gates';
import { CHANGE_PROMPTS } from '../change/intake';
import { ensureParts, outline, partHtml, replaceParts } from '../change/ui-parts';

const run = promisify(execFile);

/** Vòng tự sửa tối đa mỗi trang (spec mục 4). */
export const UX_FIX_ROUNDS = 2;

export interface UxOptions {
  topic: Pick<TopicFile, 'name' | 'uiStyle'> & { autoUi?: boolean };
  /** Thư mục skill đóng gói (apps/extension/skills). */
  skillsDir: string;
  /** Thư mục tuyệt đối .aipso/design/ui của dự án: mockup, ảnh, thư mục làm việc của draw/inspect. */
  uiDir: string;
  /** Mặc định tìm Edge/Chrome có sẵn. */
  browser?: string | null;
  /** Thay bộ chụp/đo (test). */
  inspect?: (o: InspectOptions) => Promise<PageCheck>;
  /** Bước chấm thẩm mỹ sau khi qua cổng (S2-80); mặc định bật. */
  critique?: boolean;
}

/** Trang Bộ nhận diện (style guide) của hướng đã chọn: tab đầu ở M11, nguồn của shared.css và logo.svg (S2-80). */
export const GUIDE_ID = 'bo-nhan-dien';
/** Điểm thẩm mỹ tối thiểu (0–10) để không phải sửa thêm (S2-80). */
export const CRITIQUE_PASS = 7;

/** Loại hệ thống (tiếng Việt) → loại màn ứng dụng của draw.mjs --app (giữ cho mã cũ; nay theo productProfile). */
export function drawKind(systemType: string): string {
  return productProfile(systemType).appKind;
}

/** Loại sản phẩm của đề: tên dự án và loại hệ thống trước; không nhận ra thì đọc tên các trang. */
export function profileOf(brief: UiBrief): ProductProfile {
  const p = productProfile(`${brief.projectName} · ${brief.systemType}`);
  return p.id !== 'general' ? p : productProfile(brief.pages.map((x) => x.name).join(' · '));
}

/** Kiểu màn ứng dụng của taste theo tên và route trang quản trị. */
export function screenOf(page: Pick<UiBrief['pages'][number], 'name' | 'route'>): string {
  const t = `${page.name} ${page.route}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  if (/tong quan|thong ke|bao cao|dashboard|doanh thu/.test(t)) return 'overview';
  if (/cai dat|cau hinh|thiet lap/.test(t)) return 'settings';
  if (/chi tiet|:[a-z]/.test(t)) return 'detail';
  return 'list';
}

const kindOf = (page: UiBrief['pages'][number]): 'app' | 'page' => page.kind ?? 'app';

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
  /** Bộ thông số chính: chế độ trang web khi đề có trang cho khách, không thì chế độ màn ứng dụng. */
  sheet: string;
  /** Bộ thông số màn ứng dụng cho trang quản trị khi hướng chính là trang web (cùng màu, cùng chữ). */
  app?: string;
  direction: Omit<UiDirection, 'idea'>;
}

/** Bộ thông số cho một kiểu trang: trang quản trị dùng bộ màn ứng dụng nếu có. */
const sheetOf = (d: Dealt, kind: 'app' | 'page') => (kind === 'app' ? (d.app ?? d.sheet) : d.sheet);

const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v);

/**
 * Chia hướng bằng draw.mjs của taste (code chọn, không phải AI). Đề có trang cho khách: chế độ trang web
 * (`--sector --tone`, thư viện 202 site, hero, các khối trang, bộ ảnh theo ngành) và thêm bộ màn ứng dụng
 * `--app --keep palette,type` cho trang quản trị. Đề chỉ có màn làm việc: chế độ màn ứng dụng như trước. Trước S2-80
 * luôn chạy `--app` theo trang đầu nên báo, shop bị vẽ như bảng quản trị (L-31).
 */
async function deal(o: UxOptions, brief: UiBrief, only?: string): Promise<Dealt[]> {
  const work = join(o.uiDir, 'work');
  mkdirSync(work, { recursive: true });
  const draw = join(o.skillsDir, 'taste/scripts/draw.mjs');
  const seed = String(seedOf(brief));
  const profile = profileOf(brief);
  const appPages = brief.pages.filter((p) => kindOf(p) === 'app');
  const hasPage = brief.pages.some((p) => kindOf(p) === 'page');
  const screens = [...new Set((appPages.length ? appPages : brief.pages.slice(0, 1)).map(screenOf))].join(',');
  const line = `${brief.projectName}: ${brief.systemType}; ${brief.pages[0]!.purpose}`;
  // Trong VS Code, process.execPath là Electron: ELECTRON_RUN_AS_NODE để chạy script như Node, không mở cửa sổ editor.
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', TASTE_SKILL_HISTORY: join(work, 'history.json') };
  const opts = { cwd: work, env, timeout: 60_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true };
  // Bộ thông số không chứa ngày chia và đường dẫn máy: khóa dùng lại trang không đổi theo ngày hay theo máy.
  const exec = async (args: string[]) => cleanSheet((await run(process.execPath, [draw, ...args], opts)).stdout);
  const appBase = ['--app', '--kind', profile.appKind, '--brief', line, '--screens', screens, '--theme', 'light', '--seed', seed];
  const pageBase = ['--sector', profile.sector, '--tone', toneFor(profile, brief.uiStyle), '--brief', line, '--seed', seed];
  const base = hasPage ? pageBase : appBase;
  // Chia lại hướng đã chọn: không --options (vì --options bỏ qua các hướng có trong lịch sử của draw.mjs).
  const options = async () => [...(await exec([...base, '--options', '3', '--out', join(work, 'options')])).matchAll(/^## `([a-z-]+)`/gm)].map((m) => m[1]!).slice(0, 3);
  let ids = only ? [only] : await options();
  // Lịch sử của draw.mjs loại các hướng vừa dùng; chạy lại nhiều lần có thể hết hướng: bỏ lịch sử rồi chia lại.
  if (!ids.length && existsSync(env.TASTE_SKILL_HISTORY)) {
    rmSync(env.TASTE_SKILL_HISTORY);
    ids = await options();
  }
  if (!ids.length) throw new Error('draw.mjs không chia được hướng nào cho đề tài này');
  // Hướng đã chia được lưu (dealt.json) và dùng lại: draw.mjs né lịch sử nên chia lại cùng hướng ra bộ khác (hero, font,
  // màu), trang vẽ sau khác trang đại diện người dùng đã duyệt và mọi khóa dùng lại trượt (S2-80).
  const params = sha256(stableJson({ appBase, pageBase, hasPage, apps: appPages.length > 0 }));
  const out: Dealt[] = [];
  for (const id of ids) {
    const saved = join(work, id, 'dealt.json');
    if (existsSync(saved)) {
      const x = JSON.parse(readFileSync(saved, 'utf8')) as { params: string; dealt: Dealt };
      if (x.params === params) {
        out.push(x.dealt);
        continue;
      }
    }
    const one = await dealOne(id);
    writeFileSync(saved, JSON.stringify({ params, dealt: one }));
    out.push(one);
  }
  return out;

  async function dealOne(id: string): Promise<Dealt> {
    const dir = join(work, id);
    if (!hasPage) {
      const sheet = await exec([...appBase, '--style', id, '--out', dir]);
      const d = JSON.parse(readFileSync(join(dir, 'direction.json'), 'utf8')) as { seed: number; style: { name: string; tokens: Record<string, unknown> & { font?: { family?: string }; radius?: { card?: number }; gap?: number } } };
      const t = d.style.tokens;
      const colors = Object.fromEntries(Object.entries(t).filter(([, v]) => hex(v))) as Record<string, string>;
      const family = t.font?.family ?? 'Be Vietnam Pro';
      const note = fontNote([family]);
      return { id, sheet: note ? `${note}\n\n${sheet}` : sheet, direction: { id, name: d.style.name, seed: d.seed, kind: 'app', tokens: { colors, font: viFont(family), radius: t.radius?.card ?? 8, gap: t.gap ?? 12 } } };
    }
    type PageDir = { seed: number; direction: { name: string }; palette?: Record<string, unknown>; type?: { display?: { family?: string }; text?: { family?: string } } };
    const read = () => JSON.parse(readFileSync(join(dir, 'direction.json'), 'utf8')) as PageDir;
    const families = (x: PageDir) => [x.type?.display?.family, x.type?.text?.family].filter((f): f is string => !!f);
    let sheet = await exec([...pageBase, '--direction', id, '--out', dir]);
    const d = read();
    // Font thiếu dấu tiếng Việt (26/49 họ font của taste): thay font cùng dáng theo bảng cố định. Không dùng
    // `--redraw type` vì nó chọn ngẫu nhiên: chạy lại ra bộ thông số khác, mọi trang bị vẽ lại.
    const note = fontNote(families(d));
    if (note) sheet = `${note}\n\n${sheet}`;
    const pal = d.palette ?? {};
    const colors = Object.fromEntries(([['ground', pal.bg], ['surface', pal.surface], ['text', pal.ink], ['muted', pal.muted], ['accent', pal.accent], ['accentInk', pal.accentInk]] as const).filter(([, v]) => hex(v))) as Record<string, string>;
    const font = viFont(d.type?.text?.family ?? d.type?.display?.family ?? 'Be Vietnam Pro');
    let app: string | undefined;
    let radius = 8;
    if (appPages.length) {
      const appDir = join(dir, 'app');
      const appSheet = await exec([...appBase, '--keep', 'palette,type', '--out', appDir]);
      const a = JSON.parse(readFileSync(join(appDir, 'direction.json'), 'utf8')) as { style?: { tokens?: { radius?: { card?: number } } } };
      radius = a.style?.tokens?.radius?.card ?? radius;
      const brand = Object.entries(colors).map(([k, v]) => `${k} ${v}`).join(', ');
      app = `MÀN QUẢN TRỊ của cùng web: dùng bộ màn ứng dụng dưới đây, nhưng màu và chữ lấy theo hướng trang web "${d.direction.name}" (${brand}; font ${font}) để khách và quản trị nhìn ra cùng một sản phẩm.\n\n${appSheet}`;
    }
    return { id, sheet, ...(app ? { app } : {}), direction: { id, name: d.direction.name, seed: d.seed, kind: 'page', tokens: { colors, font, radius, gap: 12 } } };
  }
}

/** Bỏ dòng ngày chia ("drawn 2026-12-17") và "Saved to <đường dẫn>" khỏi bộ thông số của draw.mjs. */
export const cleanSheet = (sheet: string) => sheet.replace(/ · drawn \d{4}-\d{2}-\d{2}/g, '').replace(/^Saved to .*$/gm, '').replace(/\n{3,}/g, '\n\n');

const b64 = (p: string) => readFileSync(p).toString('base64');
/** mockups/<hướng>/<trang>.html → <trang>.base.html: bản trước mọi yêu cầu sửa của người dùng. */
const baseOf = (htmlPath: string) => htmlPath.replace(/.html$/, '.base.html');

/** Bộ nhận diện đã duyệt của hướng: trang vẽ sau dùng lại (quy tắc 13). */
export interface SharedKit {
  css: string;
  guideHtml: string;
}

const Critique = z.object({ score: z.number().min(0).max(10), issues: z.array(z.string().min(1)).max(6).default([]) });

/** Ảnh 1440 + 390 của lần đo để gửi AI (sửa hoặc chấm). */
const shotsOf = (check: PageCheck) =>
  [1440, 390]
    .map((w) => check.shots.find((s) => s.w === w)?.path)
    .filter((p): p is string => !!p && existsSync(p))
    .map((p) => ({ mediaType: 'image/jpeg' as const, base64: b64(p) }));

const kitText = (kit: SharedKit) => `Bộ nhận diện đã duyệt (nội dung <style id="shared"> chính là ${SHARED_CSS}; dùng lại đúng class, thanh trên, menu, chân trang, logo):\n\`\`\`html\n${kit.guideHtml}\n\`\`\``;

interface PageState {
  r: { html: string; notes: string };
  check: PageCheck;
  rounds: number;
  errs: string[];
  score: number | null;
  log: string[];
}

/** Phần dùng chung của vẽ, tự sửa và chấm một trang: prompt theo kiểu trang, đo, cổng, một lượt sửa, một lượt chấm. */
function pageKit(ctx: AgentContext, o: UxOptions, brief: UiBrief, page: UiBrief['pages'][number], dealt: Dealt, kb: string, kit?: SharedKit, request?: string) {
  const kind = kindOf(page);
  const sheet = sheetOf(dealt, kind);
  const sys = (step: 'page' | 'fix' | 'revise' | 'critique') => uxSystem(step, { skillsDir: o.skillsDir, kind, projectName: brief.projectName, kb: `${sheet}\n\n${kb}` });
  const data = { tomTat: brief, trang: page, ...(kit ? { boNhanDien: SHARED_CSS } : {}), ...(request ? { yeuCauSua: request } : {}) };
  const htmlRel = join('mockups', dealt.id, `${page.id}.html`).split('\\').join('/');
  const htmlPath = join(o.uiDir, htmlRel);
  mkdirSync(join(o.uiDir, 'mockups', dealt.id), { recursive: true });
  const inspect = o.inspect ?? inspectPage;
  const browser = o.browser === undefined ? findBrowser() : o.browser;
  const measure = () => inspect({ skillsDir: o.skillsDir, htmlPath, outDir: join(o.uiDir, 'work', dealt.id, page.id), kind, browser, cwd: join(o.uiDir, 'work', dealt.id) });
  const gates = (st: PageState) => [...pageGates(st.r.html, page, brief, st.check), ...(kit ? sharedGates(st.r.html) : [])];
  // Một lượt sửa: AI nhận bản lượt trước làm gốc và trả khối vá (ít token ra), kèm ảnh và danh sách cần sửa.
  const fix = async (st: PageState, issues: string[]) => {
    st.rounds++;
    st.log.push(`Vòng ${st.rounds}: ${issues.join(' | ').slice(0, 400)}`);
    const r = await askHtml(ctx, {
      promptVersion: UX_PROMPTS.fix,
      system: sys('fix'),
      data,
      base: st.r.html,
      text: [...(kit ? [`${SHARED_CSS} (bộ nhận diện, chỉ để tra class):\n\`\`\`css\n${kit.css}\`\`\``] : []), `Bản lượt trước:\n\`\`\`html\n${st.r.html}\n\`\`\``, `Cần sửa:\n${issues.map((e) => `- ${e}`).join('\n')}`, `Cảnh báo đo: ${st.check.warns.slice(0, 10).join(' | ') || 'không có'}`, 'Ảnh chụp thật 1440 px và 390 px đính kèm.'].join('\n\n'),
      images: shotsOf(st.check),
    });
    st.r = { html: r.html, notes: r.notes || st.r.notes };
    writeFileSync(htmlPath, st.r.html);
    st.check = await measure();
    st.errs = gates(st);
  };
  // Chấm thẩm mỹ một lần trên ảnh thật; dưới 7 thì sửa một vòng; sửa mà trượt cổng thì giữ bản đã qua cổng.
  const critique = async (st: PageState) => {
    const images = shotsOf(st.check);
    if (st.errs.length || !images.length) return;
    const c = await askStructured(ctx, { promptVersion: UX_PROMPTS.critique, system: sys('critique'), schema: Critique, data: { tomTat: { projectName: brief.projectName, systemType: brief.systemType }, trang: { name: page.name, purpose: page.purpose, kind } }, text: 'Ảnh chụp thật 1440 px và 390 px đính kèm.', images, maxTokens: 4_000 });
    st.score = Math.round(c.score * 10) / 10;
    if (c.score >= CRITIQUE_PASS || !c.issues.length) return;
    const passed = { r: st.r, check: st.check };
    await fix(st, c.issues.map((x) => `Thẩm mỹ (${st.score}/10): ${x}`));
    if (st.errs.length) {
      st.r = passed.r;
      st.check = passed.check;
      st.errs = [];
      writeFileSync(htmlPath, st.r.html);
      st.log.push('Bản sửa thẩm mỹ trượt cổng: giữ bản trước.');
    }
  };
  const rel = (p: string) => relative(o.uiDir, p).split('\\').join('/');
  const toPage = (st: PageState): UiPage => {
    const notes = st.log.length ? `${st.r.notes}\n\nTự sửa:\n${st.log.join('\n')}`.trim() : st.r.notes;
    return { id: page.id, name: page.name, kind, direction: dealt.id, html: htmlRel, check: { ...st.check, shots: st.check.shots.map((s) => ({ ...s, path: rel(s.path) })) }, rounds: st.rounds, notes: notes.slice(0, 2000), ...(st.score !== null ? { score: st.score } : {}) };
  };
  return { sys, data, htmlPath, measure, gates, fix, critique, toPage, sheet };
}

/**
 * Vẽ một trang theo một hướng, chụp + đo, tự sửa lỗi cổng tối đa 2 vòng (gửi ảnh 1440 + 390 và lỗi), rồi chấm thẩm mỹ
 * một lượt riêng (critique.md + tells.md), dưới 7 thì sửa một vòng (S2-80). `o.critique === false` thì chỉ vẽ (bước
 * chia hướng: chấm sau khi người dùng chọn hướng, polishPage). HTML ghi vào mockups/<hướng>/<trang>.html.
 */
export async function drawPage(ctx: AgentContext, o: UxOptions, brief: UiBrief, page: UiBrief['pages'][number], dealt: Dealt, kb: string, prior?: { html: string; request: string }, kit?: SharedKit): Promise<UiPage> {
  const k = pageKit(ctx, o, brief, page, dealt, kb, kit, prior?.request);
  // Trang đã vẽ (cùng trang, cùng hướng, cùng phong cách và dữ liệu mẫu, cùng bộ nhận diện, cùng prompt): dùng lại, không gọi AI.
  const keyFile = `${k.htmlPath}.page.json`;
  const key = sha256(stableJson({ page, dir: dealt.id, sheet: k.sheet, project: brief.projectName, style: brief.uiStyle, roles: brief.roles, sample: brief.sample, kit: kit ? sha256(kit.css) : null, critique: o.critique !== false, v: [UX_PROMPTS.page, UX_PROMPTS.fix, UX_PROMPTS.critique] }));
  if (!prior && existsSync(k.htmlPath) && existsSync(keyFile)) {
    const saved = JSON.parse(readFileSync(keyFile, 'utf8')) as { key: string; page: UiPage };
    if (saved.key === key) return saved.page;
  }
  const kitPart = kit ? [kitText(kit)] : [];
  const r = prior
    ? await askHtml(ctx, { promptVersion: UX_PROMPTS.revise, system: k.sys('revise'), data: k.data, base: prior.html, text: [...kitPart, `Bản hiện tại:\n\`\`\`html\n${prior.html}\n\`\`\``].join('\n\n') })
    : await askHtml(ctx, { promptVersion: UX_PROMPTS.page, system: k.sys('page'), data: k.data, ...(kit ? { text: kitText(kit) } : {}) });
  writeFileSync(k.htmlPath, r.html);
  const st: PageState = { r, check: await k.measure(), rounds: 0, errs: [], score: null, log: [] };
  st.errs = k.gates(st);
  // Lỗi cổng (đo được bằng code): tối đa 2 vòng.
  while (st.errs.length && st.rounds < UX_FIX_ROUNDS) await k.fix(st, st.errs);
  // Chấm thẩm mỹ là lượt riêng (chạy thật 18/12: 2 vòng sửa cổng dùng hết nên trang không được chấm). Sửa theo yêu cầu
  // của người dùng thì không chấm lại (giữ đúng ý người dùng).
  if (!prior && o.critique !== false) await k.critique(st);
  // Bản gốc (sau tự sửa) cho các lần sửa theo yêu cầu ở M11.
  if (!prior) writeFileSync(baseOf(k.htmlPath), st.r.html);
  const out = k.toPage(st);
  // Bản vẽ gốc (không phải bản sửa theo yêu cầu) mới được dùng lại.
  if (!prior) writeFileSync(keyFile, JSON.stringify({ key, page: out }));
  else if (existsSync(keyFile)) rmSync(keyFile);
  return out;
}

/**
 * Chấm thẩm mỹ một trang đã vẽ mà chưa chấm (trang đại diện vẽ ở bước chia hướng, S2-80: chỉ chấm hướng người dùng
 * chọn, không tốn lượt chấm cho 2 hướng bị bỏ). Kết quả lưu cạnh trang theo mã băm HTML: chạy lại không chấm lại.
 */
export async function polishPage(ctx: AgentContext, o: UxOptions, brief: UiBrief, page: UiBrief['pages'][number], dealt: Dealt, kb: string, drawn: UiPage): Promise<UiPage> {
  if (o.critique === false || drawn.score !== undefined) return drawn;
  const k = pageKit(ctx, o, brief, page, dealt, kb);
  // Bản gốc (trước mọi yêu cầu sửa của người dùng): file trang có thể đã là bản sửa theo yêu cầu.
  const src = existsSync(baseOf(k.htmlPath)) ? baseOf(k.htmlPath) : k.htmlPath;
  const html = stripProto(readFileSync(src, 'utf8'));
  const keyFile = `${k.htmlPath}.polish.json`;
  const key = sha256(stableJson({ html: sha256(html), v: [UX_PROMPTS.critique, UX_PROMPTS.fix] }));
  if (existsSync(keyFile)) {
    const saved = JSON.parse(readFileSync(keyFile, 'utf8')) as { key: string; page: UiPage };
    if (saved.key === key) return saved.page;
  }
  const st: PageState = { r: { html, notes: drawn.notes }, check: { ...drawn.check, shots: drawn.check.shots.map((s) => ({ ...s, path: join(o.uiDir, s.path) })) }, rounds: drawn.rounds, errs: [], score: null, log: [] };
  st.errs = k.gates(st);
  await k.critique(st);
  writeFileSync(k.htmlPath, st.r.html);
  writeFileSync(baseOf(k.htmlPath), st.r.html);
  const out = k.toPage(st);
  // Khóa theo HTML sau khi chấm: lần sau đọc lại đúng bản này thì dùng lại.
  writeFileSync(keyFile, JSON.stringify({ key: sha256(stableJson({ html: sha256(st.r.html), v: [UX_PROMPTS.critique, UX_PROMPTS.fix] })), page: out }));
  return out;
}

/**
 * Bộ nhận diện (S2-80): từ trang đại diện của hướng đã chọn, AI dựng trang style guide (logo chữ, màu, chữ, nút, ô nhập,
 * thẻ, bảng, badge, thanh trên, chân trang); code tách <style id="shared"> thành shared.css và logo thành logo.svg. Mọi
 * trang sau link shared.css nên cùng một bộ mặt và AI viết ít hơn.
 */
export async function drawGuide(ctx: AgentContext, o: UxOptions, brief: UiBrief, dealt: Dealt, kb: string, repFile: string, repKind: 'app' | 'page'): Promise<{ page: UiPage; kit: SharedKit }> {
  // Khối prototype chèn sau khi vẽ không phải nội dung trang: bỏ ra để khóa dùng lại không đổi.
  const repHtml = stripProto(repFile);
  const dir = join(o.uiDir, 'mockups', dealt.id);
  mkdirSync(dir, { recursive: true });
  const htmlRel = join('mockups', dealt.id, `${GUIDE_ID}.html`);
  const htmlPath = join(o.uiDir, htmlRel);
  const cssPath = join(dir, SHARED_CSS);
  const keyFile = `${htmlPath}.page.json`;
  const key = sha256(stableJson({ rep: sha256(repHtml), dir: dealt.id, sheet: dealt.sheet, app: dealt.app ?? '', project: brief.projectName, roles: brief.roles, routes: brief.routes, v: UX_PROMPTS.guide }));
  if (existsSync(htmlPath) && existsSync(cssPath) && existsSync(keyFile)) {
    const saved = JSON.parse(readFileSync(keyFile, 'utf8')) as { key: string; page: UiPage };
    if (saved.key === key) return { page: saved.page, kit: { css: readFileSync(cssPath, 'utf8'), guideHtml: readFileSync(htmlPath, 'utf8') } };
  }
  const system = uxSystem('guide', { skillsDir: o.skillsDir, kind: repKind, projectName: brief.projectName, kb: [dealt.sheet, dealt.app ?? '', kb].filter(Boolean).join('\n\n') });
  const data = { tomTat: { projectName: brief.projectName, systemType: brief.systemType, roles: brief.roles, routes: brief.routes } };
  const text = `Trang đại diện đã duyệt:\n\`\`\`html\n${repHtml}\n\`\`\``;
  let r = await askHtml(ctx, { promptVersion: UX_PROMPTS.guide, system, data, text });
  let rounds = 0;
  for (let errs = guideGates(r.html, brief); errs.length && rounds < UX_FIX_ROUNDS; errs = guideGates(r.html, brief)) {
    rounds++;
    r = await askHtml(ctx, { promptVersion: UX_PROMPTS.guide, system, data, text: `${text}\n\nBản lượt trước chưa đạt:\n${errs.map((e) => `- ${e}`).join('\n')}\n\`\`\`html\n${r.html}\n\`\`\`` });
  }
  writeFileSync(htmlPath, r.html);
  const parts = splitGuide(r.html);
  writeFileSync(cssPath, parts.css);
  if (parts.logo) writeFileSync(join(dir, 'logo.svg'), parts.logo);
  const inspect = o.inspect ?? inspectPage;
  const browser = o.browser === undefined ? findBrowser() : o.browser;
  const check = await inspect({ skillsDir: o.skillsDir, htmlPath, outDir: join(o.uiDir, 'work', dealt.id, GUIDE_ID), kind: repKind, browser, cwd: join(o.uiDir, 'work', dealt.id) });
  const rel = (p: string) => relative(o.uiDir, p).split('\\').join('/');
  const page: UiPage = { id: GUIDE_ID, name: 'Bộ nhận diện', direction: dealt.id, html: htmlRel.split('\\').join('/'), check: { ...check, shots: check.shots.map((s) => ({ ...s, path: rel(s.path) })) }, rounds, notes: r.notes.slice(0, 2000) };
  writeFileSync(keyFile, JSON.stringify({ key, page }));
  return { page, kit: { css: parts.css, guideHtml: r.html } };
}

/** Bộ nhận diện đã có của một hướng (yêu cầu bổ sung vẽ trang mới vẫn theo bộ đó). */
function kitOf(uiDir: string, dir: string): SharedKit | undefined {
  const css = join(uiDir, 'mockups', dir, SHARED_CSS);
  const html = join(uiDir, 'mockups', dir, `${GUIDE_ID}.html`);
  return existsSync(css) && existsSync(html) ? { css: readFileSync(css, 'utf8'), guideHtml: readFileSync(html, 'utf8') } : undefined;
}

/**
 * Prototype bấm được (S2-80): link trỏ route của web (href="/bai-viet/abc") mở đúng file mockup của trang đó, để ở M11
 * hay trình duyệt bấm đi thử cả luồng. Bản đồ route nằm ở proto.js của hướng; mỗi trang chỉ có một thẻ cố định nên thêm
 * trang mới không làm đổi các trang khác.
 */
export function protoScript(pages: { route: string; id: string }[]): string {
  const esc = (r: string) => r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:[A-Za-z_]\w*/g, '[^/]+');
  const map = pages.filter((p) => p.route && p.route !== '*').map((p) => [`^${esc(p.route.replace(/\/+$/, '') || '/')}/?$`, `${p.id}.html`]);
  return `// Sinh bởi AIPSO: bấm link route mở trang mockup tương ứng.\n(()=>{const m=${JSON.stringify(map)};document.addEventListener('click',(e)=>{const a=e.target instanceof Element?e.target.closest('a[href^="/"]'):null;if(!a)return;const p=(a.getAttribute('href')||'').split(/[?#]/)[0];for(const[r,f]of m){if(new RegExp(r).test(p)){e.preventDefault();location.href=f;return;}}});})();\n`;
}

export const PROTO_TAG = '<script src="proto.js" data-aipso-proto></script>';
const PROTO = /<script[^>]*data-aipso-proto[^>]*>[\s\S]*?<\/script>/g;
/** HTML trang không kèm thẻ prototype. */
export const stripProto = (html: string) => html.replace(PROTO, '');

/** Ghi proto.js của hướng và gắn thẻ prototype vào trang chưa có (trang đã có giữ nguyên từng byte). */
export function linkPrototype(uiDir: string, brief: UiBrief, pages: UiPage[]): void {
  const dirs = new Set<string>();
  for (const p of pages) {
    const path = join(uiDir, p.html);
    if (!existsSync(path)) continue;
    dirs.add(dirname(path));
    const html = readFileSync(path, 'utf8');
    if (html.includes(PROTO_TAG)) continue;
    const clean = stripProto(html);
    writeFileSync(path, /<\/body>/i.test(clean) ? clean.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${PROTO_TAG}</body>`) : `${clean}${PROTO_TAG}`);
  }
  const js = protoScript(brief.pages.map((p) => ({ route: p.route, id: p.id })));
  for (const d of dirs) writeFileSync(join(d, 'proto.js'), js);
}

/** Kiểm trình duyệt trước khi gọi AI: thiếu thì tạm dừng ngay với hướng dẫn cài Edge (không vẽ rồi mới báo). */
function requireBrowser(o: UxOptions): void {
  if (o.inspect) return;
  const b = o.browser === undefined ? findBrowser() : o.browser;
  if (!b) throw new AiUnavailableError('Không tìm thấy Microsoft Edge hoặc Google Chrome để chụp mockup. Cài Edge rồi bấm Chạy tiếp.');
}

const kbCache = new Map<string, Kb>();
const kbOf = (skillsDir: string) => {
  const k = kbCache.get(skillsDir) ?? loadKb(join(skillsDir, 'ui-ux-pro-max/data'));
  kbCache.set(skillsDir, k);
  return k;
};

/** Tra ui-ux-pro-max theo loại sản phẩm của đề (S2-80: trước đây bỏ qua loại hệ thống, mọi đề cùng một bảng màu). */
const kbTextOf = (o: UxOptions, brief: UiBrief) => kbBrief(recommend(kbOf(o.skillsDir), { systemType: brief.systemType, uiStyle: brief.uiStyle, keywords: profileOf(brief).kb }));

/** Cổng của việc: mọi trang đạt cổng AIPSO sau tối đa 2 vòng tự sửa (trượt thì Agent tổng làm lại theo FR-43). */
export function uiPagesGate(uiDir: string, brief: UiBrief, pages: UiPage[]): string[] {
  return pages.flatMap((p) => {
    const path = join(uiDir, p.html);
    if (p.id === GUIDE_ID) return existsSync(path) ? guideGates(readFileSync(path, 'utf8'), brief).map((e) => `[${p.direction}/${p.id}] ${e}`) : [`Thiếu mockup ${p.html}`];
    const page = brief.pages.find((x) => x.id === p.id);
    if (!page || !existsSync(path)) return [`Thiếu mockup ${p.html}`];
    return pageGates(readFileSync(path, 'utf8'), page, brief, p.check).map((e) => `[${p.direction}/${p.id}] ${e}`);
  });
}

/**
 * Agent UX/UI bước chia hướng (FR-68): code chia tối đa 3 hướng bằng draw.mjs và tra ui-ux-pro-max, AI viết ý tưởng
 * và chọn hướng đề xuất, rồi vẽ trang đại diện ở mỗi hướng song song, chụp + đo + tự sửa. Bật "Tự dùng giao diện đề
 * xuất" thì chỉ vẽ trang đại diện của hướng đề xuất (không ai xem các hướng kia; đổi hướng ở M11 thì ux-pages vẽ đủ trang).
 */
export function uxDirectionTask(o: UxOptions): TeamTask<UiDirections> {
  return {
    id: 'ux-direction',
    agent: 'ux',
    step: 'design',
    version: [UX_PROMPTS.direction, UX_PROMPTS.page, UX_PROMPTS.fix].join('+'),
    // Dự án cũ (artifact chưa có '@input') giữ kết quả nhờ luật legacy của engine, không vẽ lại.
    userInput: { autoUi: o.topic.autoUi ?? false },
    inputs: ['uiBrief'],
    output: { kind: 'uiDirection', path: ARTIFACT_PATHS.uiDirection, schema: UiDirections },
    gate: (d, inputs) => uiPagesGate(o.uiDir, inputs.uiBrief as UiBrief, d.pages),
    run: async (ctx) => {
      const brief = ctx.inputs.uiBrief as UiBrief;
      requireBrowser(o);
      const dealt = await deal(o, brief);
      const kbText = kbTextOf(o, brief);
      const ai = await askStructured(ctx, {
        promptVersion: UX_PROMPTS.direction,
        system: uxSystem('direction', { skillsDir: o.skillsDir, kind: kindOf(brief.pages[0]!), projectName: brief.projectName, kb: kbText }),
        schema: DirectionAi,
        data: { tomTat: brief, huong: dealt.map((d) => ({ id: d.id, ten: d.direction.name, boThongSo: d.sheet.slice(0, 1500) })) },
      });
      const ideaOf = new Map(ai.directions.map((d) => [d.id, d.idea]));
      const directions = dealt.map((d) => ({ ...d.direction, idea: ideaOf.get(d.id) ?? d.direction.name }));
      const recommended = dealt.some((d) => d.id === ai.recommended) ? ai.recommended : dealt[0]!.id;
      const page = brief.pages[0]!;
      const draw = o.topic.autoUi ? dealt.filter((d) => d.id === recommended) : dealt;
      // Chưa chọn hướng thì chỉ vẽ, không chấm (S2-80): chấm trang của hướng được chọn ở ux-pages, khỏi tốn cho hướng bị bỏ.
      const drawOpts = o.topic.autoUi ? o : { ...o, critique: false };
      const pages = await mapLimit(draw, UX_CONCURRENCY, (d) => drawPage(ctx, drawOpts, brief, page, d, kbText));
      return UiDirections.parse({ directions, recommended, reason: ai.reason, pages });
    },
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Trang tổng design/ui/index.html: các hướng, mọi trang của hướng đã chọn, ảnh và link từng file (nút "Mở bằng trình duyệt"). */
export function renderUiIndex(brief: UiBrief, doc: UiDoc): string {
  const shot = (p: UiPage, w: number) => p.check.shots.find((s) => s.w === w)?.path;
  const card = (p: UiPage) => {
    const page = brief.pages.find((x) => x.id === p.id);
    const big = shot(p, 1440);
    const small = shot(p, 390);
    return `<article><h3>${esc(page?.name ?? p.id)}</h3><p><a href="${esc(p.html)}">Mở trang ${esc(p.id)}</a></p><div class="shots">${big ? `<img src="${esc(big)}" alt="${esc(page?.name ?? p.id)} ở 1440 px">` : ''}${small ? `<img class="phone" src="${esc(small)}" alt="${esc(page?.name ?? p.id)} ở 390 px">` : ''}</div></article>`;
  };
  const dirs = doc.directions
    .map((d) => `<li><b>${esc(d.name)}</b>${d.id === doc.recommended ? ' (đề xuất)' : ''}${d.id === doc.chosen ? ' · đã chọn' : ''}<br>${esc(d.idea)}</li>`)
    .join('');
  const chosen = doc.pages.filter((p) => p.direction === doc.chosen);
  const others = doc.pages.filter((p) => p.direction !== doc.chosen);
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Giao diện · ${esc(brief.projectName)}</title>
<style>body{margin:0;font:15px/1.5 "Segoe UI",system-ui,sans-serif;color:#111;background:#f4f3f1}main{max-width:1400px;margin:0 auto;padding:24px}h1{font-size:24px;margin:0 0 4px}ul{padding-left:20px}article{background:#fff;border:1px solid #e3e1de;border-radius:8px;padding:16px;margin:16px 0}.shots{display:grid;grid-template-columns:1fr 200px;gap:12px;align-items:start}img{width:100%;border:1px solid #e3e1de;border-radius:6px}a{color:#1d5fbf}@media (max-width:640px){.shots{grid-template-columns:1fr}}</style></head>
<body><main><h1>Giao diện ${esc(brief.projectName)}</h1><p>${esc(doc.reason)}</p><h2>Hướng phong cách</h2><ul>${dirs}</ul>
<h2>Các trang theo hướng đã chọn</h2>${chosen.map(card).join('') || '<p>Chưa chọn hướng.</p>'}
${others.length ? `<h2>Trang đại diện của các hướng khác</h2>${others.map(card).join('')}` : ''}</main></body></html>
`;
}

/** Điểm duyệt chọn hướng ở M11 (FR-69): dừng ở cả hai cách chạy, trừ khi bật "Tự dùng giao diện đề xuất". */
export function approveUiTask(input: Pick<TeamInput, 'topic' | 'uiChoice' | 'uiRequests'>): TeamTask<UiApproval> {
  return {
    id: 'approve-ui',
    agent: 'orchestrator',
    step: 'design',
    // Chọn hướng, yêu cầu sửa ở M11 (L-01: trước đây đổi hướng hay gửi yêu cầu đều bị "Đã có, bỏ qua").
    userInput: { autoUi: input.topic.autoUi, uiChoice: input.uiChoice ?? null, uiRequests: input.uiRequests ?? [] },
    inputs: ['uiDirection'],
    output: { kind: 'uiApproval', path: ARTIFACT_PATHS.uiApproval, schema: UiApproval },
    run: async (ctx) => {
      const d = ctx.inputs.uiDirection as UiDirections;
      if (input.topic.autoUi) return { direction: d.recommended, by: 'auto', requests: input.uiRequests?.length ?? 0 };
      if (input.uiChoice && d.directions.some((x) => x.id === input.uiChoice)) return { direction: input.uiChoice, by: 'user', requests: input.uiRequests?.length ?? 0 };
      throw new AwaitUserError('M11', `Đã vẽ ${d.directions.length} hướng giao diện. Xem ở M11, chọn một hướng (hoặc gõ yêu cầu sửa) rồi bấm Chạy tiếp.`);
    },
  };
}

/** Vẽ các trang còn lại theo hướng đã chọn, áp yêu cầu sửa bằng lời (sửa trên HTML cũ), ghi ui.json và trang tổng. */
export function uxPagesTask(o: UxOptions, input: Pick<TeamInput, 'uiRequests' | 'changes'>): TeamTask<UiDoc> {
  return {
    id: 'ux-pages',
    agent: 'ux',
    step: 'design',
    userInput: withChanges({ uiRequests: input.uiRequests ?? [] }, input.changes),
    version: [UX_PROMPTS.page, UX_PROMPTS.fix, UX_PROMPTS.revise].join('+'),
    inputs: ['uiBrief', 'uiDirection', 'uiApproval'],
    output: { kind: 'ui', path: ARTIFACT_PATHS.ui, schema: UiDoc },
    gate: (d, inputs) => uiPagesGate(o.uiDir, inputs.uiBrief as UiBrief, d.pages.filter((p) => p.direction === d.chosen)),
    run: async (ctx) => {
      const brief = ctx.inputs.uiBrief as UiBrief;
      const dirs = ctx.inputs.uiDirection as UiDirections;
      const chosen = (ctx.inputs.uiApproval as UiApproval).direction;
      const dealt = (await deal(o, brief, chosen))[0];
      if (!dealt) throw new Error(`Không chia lại được hướng ${chosen}`);
      const kbText = kbTextOf(o, brief);
      const rep = brief.pages[0]!;
      // Trang đại diện của hướng đã chọn (đã vẽ ở bước chia hướng; "Tự dùng đề xuất" mà đổi hướng thì vẽ bây giờ).
      const drawn = dirs.pages.find((p) => p.direction === chosen && p.id === rep.id);
      // Trang đại diện vẽ ở bước chia hướng chưa được chấm: chấm (và sửa nếu dưới 7) trước khi dựng Bộ nhận diện từ nó.
      const first = drawn ? await polishPage(ctx, o, brief, rep, dealt, kbText, drawn) : await drawPage(ctx, o, brief, rep, dealt, kbText);
      // Bộ nhận diện từ trang đại diện, rồi mọi trang còn lại dùng chung shared.css (S2-80).
      // Bộ nhận diện dựng từ BẢN GỐC trang đại diện (trước mọi yêu cầu sửa): sửa theo yêu cầu không làm vẽ lại bộ đó và mọi trang.
      const repPath = join(o.uiDir, first.html);
      const guide = await drawGuide(ctx, o, brief, dealt, kbText, readFileSync(existsSync(baseOf(repPath)) ? baseOf(repPath) : repPath, 'utf8'), kindOf(rep));
      const rest = await mapLimit(brief.pages.filter((p) => p.id !== rep.id), UX_CONCURRENCY, (p) => drawPage(ctx, o, brief, p, dealt, kbText, undefined, guide.kit));
      let pages = [guide.page, first, ...rest];
      const request = (input.uiRequests ?? []).join('\n');
      if (request) {
        // Sửa luôn đi từ bản gốc (lưu lúc vẽ lần đầu) + mọi yêu cầu, không áp chồng lên bản đã sửa (cùng đầu vào thì trúng cache).
        const drawn = pages.filter((p) => p.id !== GUIDE_ID);
        pages = [guide.page, ...(await mapLimit(drawn, UX_CONCURRENCY, (p) => drawPage(ctx, o, brief, brief.pages.find((x) => x.id === p.id)!, dealt, kbText, { html: readFileSync(baseOf(join(o.uiDir, p.html)), 'utf8'), request }, p.id === rep.id ? undefined : guide.kit)))];
      }
      linkPrototype(o.uiDir, brief, pages);
      const doc = UiDoc.parse({ directions: dirs.directions, recommended: dirs.recommended, reason: dirs.reason, chosen, pages: [...pages, ...dirs.pages.filter((p) => p.direction !== chosen)] });
      writeFileSync(join(o.uiDir, 'index.html'), renderUiIndex(brief, doc));
      return doc;
    },
  };
}

/** Đích sửa giao diện của một yêu cầu bổ sung: trang (route hoặc mã trang) và các khối (data-part). */
export interface UiTarget {
  page: string;
  parts: string[];
  wholePage: boolean;
}

const PartsOut = z.object({
  parts: z.array(z.object({ id: z.string().min(1), html: z.string().min(1), after: z.string().optional() })).min(1),
  note: z.string().default(''),
});

const PARTS_SYSTEM = (projectName: string) => `Bạn là Agent UX/UI của AIPSO, lượt SỬA THEO KHỐI một trang mockup đã duyệt của "${projectName}".
NHIỆM VỤ: chỉ viết lại các khối trong "khoi" theo yêu cầu (và sửa lỗi trong "loiLanTruoc" nếu có); giữ phong cách, màu, chữ, lớp CSS của trang.
- Mỗi khối trả HTML đầy đủ của chính phần tử đó, giữ nguyên data-part, data-req, data-primary và testid đang có.
- Cần thêm khối mới thì trả khối mới với id mới (data-part trùng id) và "after" là mã khối đứng trước nó.
- Không trả khối không cần đổi. "danY" chỉ để biết bố cục cả trang.`;

/**
 * Agent UX/UI trong yêu cầu bổ sung: trang mới vẽ như thường theo hướng đã chọn; trang người dùng chỉ định sửa thì chỉ vẽ
 * lại các khối được nêu (AI nhận dàn ý + HTML đúng các khối đó, phần còn lại giữ nguyên từng byte), sửa cả trang khi
 * wholePage; trang khác giữ nguyên (trừ khi bản thiết kế mới làm trang trượt cổng: khi đó sửa khối theo lỗi cổng).
 */
export function uxPagesChangeRun(o: UxOptions, prev: UiDoc, targets: UiTarget[], request: string): (ctx: AgentContext) => Promise<UiDoc> {
  return async (ctx) => {
    const brief = ctx.inputs.uiBrief as UiBrief;
    const dirs = ctx.inputs.uiDirection as UiDirections;
    const chosen = (ctx.inputs.uiApproval as UiApproval).direction;
    const dealt = (await deal(o, brief, chosen))[0];
    if (!dealt) throw new Error(`Không chia lại được hướng ${chosen}`);
    const kbText = kbTextOf(o, brief);
    const kit = kitOf(o.uiDir, chosen);
    const old = new Map(prev.pages.filter((p) => p.direction === chosen).map((p) => [p.id, p]));
    const pages = await mapLimit(brief.pages, UX_CONCURRENCY, async (page) => {
      const before = old.get(page.id);
      if (!before) return drawPage(ctx, o, brief, page, dealt, kbText, undefined, kit);
      const target = targets.find((t) => t.page === page.id || (!!page.route && t.page === page.route));
      const htmlPath = join(o.uiDir, before.html);
      const html = ensureParts(readFileSync(htmlPath, 'utf8'));
      const errs = pageGates(html, page, brief, before.check);
      if (!target && !errs.length) return before;
      if (target?.wholePage || (target && !target.parts.length)) {
        const out = await drawPage(ctx, o, brief, page, dealt, kbText, { html, request }, page.id === brief.pages[0]!.id ? undefined : kit);
        writeFileSync(baseOf(htmlPath), readFileSync(htmlPath, 'utf8'));
        return out;
      }
      return patchParts(ctx, o, brief, page, dealt, before, html, target?.parts ?? [], request, errs);
    });
    // Bộ nhận diện giữ nguyên (không thuộc trang nào của bản tóm tắt).
    const guide = old.get(GUIDE_ID);
    const mine = [...(guide ? [guide] : []), ...pages];
    linkPrototype(o.uiDir, brief, mine);
    const doc = UiDoc.parse({ directions: dirs.directions, recommended: dirs.recommended, reason: dirs.reason, chosen, pages: [...mine, ...prev.pages.filter((p) => p.direction !== chosen)] });
    writeFileSync(join(o.uiDir, 'index.html'), renderUiIndex(brief, doc));
    return doc;
  };
}

async function patchParts(ctx: AgentContext, o: UxOptions, brief: UiBrief, page: UiBrief['pages'][number], dealt: Dealt, before: UiPage, start: string, wanted: string[], request: string, gateErrs: string[]): Promise<UiPage> {
  const htmlPath = join(o.uiDir, before.html);
  const inspect = o.inspect ?? inspectPage;
  const browser = o.browser === undefined ? findBrowser() : o.browser;
  const measure = () => inspect({ skillsDir: o.skillsDir, htmlPath, outDir: join(o.uiDir, 'work', dealt.id, page.id), kind: kindOf(page), browser, cwd: join(o.uiDir, 'work', dealt.id) });
  // Không chỉ định khối (trang trượt cổng vì thiết kế mới): gửi mọi khối lớn.
  const ids = wanted.length ? wanted : outline(start).map((x) => x.id);
  let html = start;
  let errs = gateErrs;
  let check = before.check;
  let rounds = 0;
  let note: string;
  for (;;) {
    const out = await askStructured(ctx, {
      promptVersion: CHANGE_PROMPTS.uiParts,
      system: `${PARTS_SYSTEM(brief.projectName)}\n\n${sheetOf(dealt, kindOf(page))}`,
      schema: PartsOut,
      data: { trang: page, yeuCau: request, danY: outline(html), khoi: ids.map((id) => ({ id, html: partHtml(html, id) ?? '' })), ...(errs.length ? { loiLanTruoc: errs } : {}) },
      maxTokens: 16_000,
    });
    note = out.note;
    try {
      html = replaceParts(html, out.parts);
    } catch (e) {
      errs = [(e as Error).message];
      if (++rounds > UX_FIX_ROUNDS) break;
      continue;
    }
    writeFileSync(htmlPath, html);
    check = await measure();
    errs = pageGates(html, page, brief, check);
    if (!errs.length || ++rounds > UX_FIX_ROUNDS) break;
  }
  writeFileSync(baseOf(htmlPath), html);
  const rel = (p: string) => relative(o.uiDir, p).split('\\').join('/');
  return { ...before, check: { ...check, shots: check.shots.map((s) => ({ ...s, path: rel(s.path) })) }, rounds, notes: note.slice(0, 2000) };
}

const UiFinal = z.object({ by: z.enum(['user', 'auto']), uiHash: z.string() });

/** Duyệt giao diện trước khi build (SRS 2.6; S2-80: khung dựng song song, build mới chờ bước này): người dùng bấm "Duyệt giao diện" ở M11. */
export function approveUiFinalTask(input: Pick<TeamInput, 'topic'>, approvals: Approvals): TeamTask<z.infer<typeof UiFinal>> {
  return {
    id: 'approve-ui-final',
    agent: 'orchestrator',
    step: 'design',
    userInput: { autoUi: input.topic.autoUi },
    inputs: ['ui'],
    output: { kind: 'uiFinal', path: ARTIFACT_PATHS.uiFinal, schema: UiFinal },
    run: async (ctx) => {
      const uiHash = sha256(stableJson(ctx.inputs.ui));
      if (input.topic.autoUi) return { by: 'auto', uiHash };
      if (approvals.ui?.hash === uiHash) return { by: 'user', uiHash };
      throw new AwaitUserError('M11', 'Đã vẽ đủ các trang. Xem ở M11 rồi bấm "Duyệt giao diện" để build làm web theo giao diện này, hoặc gõ yêu cầu sửa.');
    },
  };
}

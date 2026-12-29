import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { PageCheck } from '@aipco/contracts';
import { AiUnavailableError } from '../types';

const run = promisify(execFile);

/** Edge (có sẵn trên Windows 10/11) trước, rồi Chrome/Chromium; CHROME_PATH chỉ dùng khi file có thật. */
export function findBrowser(env: NodeJS.ProcessEnv = process.env): string | null {
  const pf = env.PROGRAMFILES || 'C:\\Program Files';
  const pf86 = env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
  const local = env.LOCALAPPDATA || '';
  const cands = [
    env.CHROME_PATH,
    join(pf86, 'Microsoft/Edge/Application/msedge.exe'),
    join(pf, 'Microsoft/Edge/Application/msedge.exe'),
    join(pf, 'Google/Chrome/Application/chrome.exe'),
    join(pf86, 'Google/Chrome/Application/chrome.exe'),
    local && join(local, 'Google/Chrome/Application/chrome.exe'),
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ];
  return cands.find((p): p is string => !!p && existsSync(p)) ?? null;
}

export interface InspectOptions {
  skillsDir: string;
  htmlPath: string;
  outDir: string;
  kind: 'app' | 'page';
  browser: string | null;
  /** Thư mục làm việc của inspect.mjs (chứa .taste-skill/direction.json do draw.mjs ghi). */
  cwd?: string;
}

const NO_BROWSER = 'Không tìm thấy Microsoft Edge hoặc Google Chrome để chụp mockup. Cài Edge rồi bấm Chạy tiếp.';

type Finding = { level: string; id: string; message?: string };

/**
 * Chụp 390/768/1440 px và đo bằng inspect.mjs + lint.mjs của taste (đóng gói sẵn), rồi đo thêm bằng cdp.mjs:
 * nút data-primary có nằm trong 900 px đầu ở 1440 px không, và lỗi console (gồm console.assert sai).
 */
export async function inspectPage(o: InspectOptions): Promise<PageCheck> {
  if (!o.browser) throw new AiUnavailableError(NO_BROWSER);
  mkdirSync(o.outDir, { recursive: true });
  const scripts = join(o.skillsDir, 'taste/scripts');
  // Trong VS Code, process.execPath là Electron: ELECTRON_RUN_AS_NODE để chạy script như Node.
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', CHROME_PATH: o.browser, TASTE_SKILL_TMP: o.outDir };
  const mode = o.kind === 'app' ? ['--app'] : [];
  const opts = { cwd: o.cwd ?? o.outDir, env, timeout: 180_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true };

  // inspect.mjs thoát mã khác 0 khi có FAIL: vẫn đọc report.json.
  const insp = (await run(process.execPath, [join(scripts, 'inspect.mjs'), ...mode, o.htmlPath, '--out', o.outDir], opts).catch((e: { stdout?: string; stderr?: string }) => e)) as { stderr?: string };
  const lint = (await run(process.execPath, [join(scripts, 'lint.mjs'), ...mode, o.htmlPath], opts).catch((e: { stdout?: string }) => e)) as { stdout?: string };
  const reportPath = join(o.outDir, 'report.json');
  if (!existsSync(reportPath)) throw new Error(`inspect.mjs không ghi báo cáo cho ${o.htmlPath}: ${(insp.stderr ?? '').trim().slice(-400) || 'không có thông báo lỗi'}`);
  const report = JSON.parse(readFileSync(reportPath, 'utf8')) as { findings: Finding[] };
  const line = (f: Finding) => `${f.id}: ${(f.message ?? '').slice(0, 200)}`;
  const lintLevel = (lint.stdout ?? '').split(/\n(?=FAIL|WARN)/);
  const lintIn = (level: string) => lintLevel.filter((b) => b.startsWith(level)).flatMap((b) => [...b.matchAll(/^\s*\[([\w-]+)\]\s*(.*)$/gm)].map((m) => `${m[1]}: ${m[2]}`.trim()));

  const shots = ([['mobile', 390], ['tablet', 768], ['desktop', 1440]] as const)
    .map(([name, w]) => ({ w, path: join(o.outDir, `${name}-fold.jpg`) }))
    .filter((s) => existsSync(s.path));

  const { stuck, faint, ...extra } = await measure(scripts, o.browser, o.htmlPath);
  const real = (f: string) => styleAllowed(f) && (stuck.length > 0 || !f.startsWith('covered-text:'));
  return {
    shots,
    fails: [...report.findings.filter((f) => f.level === 'FAIL').map(line), ...lintIn('FAIL'), ...faint].filter(real),
    warns: [...report.findings.filter((f) => f.level === 'WARN').map(line), ...lintIn('WARN')].filter(styleAllowed),
    ...extra,
  };
}

/**
 * Luật thẩm mỹ của taste trái với skill "Giao diện tương lai" (S2-115): không bắt sửa. Lỗi thật (tương phản, tràn, che
 * khuất, ảnh hỏng, dữ liệu giả) vẫn là cổng.
 */
const STYLE_RULES = new Set(['gradient', 'gradient-text', 'shadow', 'text-shadow', 'button-fx', 'hairline', 'outlined-box', 'glass', 'heavy-shadow', 'eyebrow', 'mono', 'numbering', 'micro-label', 'icon-cards', 'card-rows', 'icon-chips', 'icon-tiles', 'pill-nav', 'hero-words', 'palette-purple', 'few-pictures', 'no-real-pictures', 'no-footage', 'still-page', 'focal-point']);
export const styleAllowed = (finding: string): boolean => !STYLE_RULES.has(finding.slice(0, finding.indexOf(':')));

/**
 * Chữ lớn vẫn bị che khi đã đưa ra giữa màn hình (S2-116). inspect.mjs coi cả việc cuộn qua dưới thanh nút dính đáy (quy
 * tắc 3 bắt buộc) là che chữ, nên lỗi covered-text chỉ giữ khi phép đo này cũng thấy.
 */
const STUCK_TEXT = `(async () => {
  const out = [];
  for (const el of document.querySelectorAll('h1, h2, h3, p, a, button, span, li, div')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.nodeValue.trim().length > 2);
    if (!own.length || parseFloat(getComputedStyle(el).fontSize) < 24) continue;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 30));
    const range = document.createRange();
    range.selectNodeContents(own[0]);
    const r = range.getClientRects()[0];
    if (!r || r.width < 6) continue;
    const hits = [0.15, 0.4, 0.65, 0.9].map((f) => document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2)).filter(Boolean);
    if (hits.filter((h) => h !== el && !el.contains(h) && !h.contains(el)).length >= 2) out.push(el.textContent.trim().slice(0, 48));
  }
  window.scrollTo(0, 0);
  return out;
})()`;

/**
 * Chữ gần như cùng màu nền đặc phía sau (S2-116: chữ trắng thừa kế từ hero trong viên nền trắng, inspect.mjs bỏ sót). Nền
 * ảnh, gradient và chữ đang chạy hiệu ứng mờ thì không xét.
 */
const FAINT_TEXT = `(() => {
  const rgb = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); return m ? m[1].split(/[,\\s\\/]+/).filter(Boolean).map(Number) : null; };
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const moving = (el) => { for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); if (Number(s.opacity) < 1 || (s.animationName !== 'none' && s.animationIterationCount === 'infinite')) return true; } return false; };
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const text = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('').trim();
    const r = el.getBoundingClientRect();
    if (text.length < 3 || r.width < 2 || r.height < 2 || el.closest('[disabled], [aria-hidden="true"], svg')) continue;
    const cs = getComputedStyle(el);
    const fg = rgb(cs.color);
    if (!fg || (fg[3] ?? 1) < 0.5 || cs.visibility === 'hidden' || cs.backgroundClip === 'text' || moving(el)) continue;
    let bg = null;
    for (let p = el; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.backgroundImage !== 'none') break;
      const c = rgb(s.backgroundColor);
      if (c && (c[3] ?? 1) >= 0.9) { bg = c; break; }
    }
    if (!bg) continue;
    const a = lum(fg), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 2) out.push('faint-text: chữ gần trùng màu nền (' + ratio.toFixed(1) + ':1): "' + text.slice(0, 48) + '"');
  }
  return out.slice(0, 5);
})()`;

async function measure(scripts: string, browserPath: string, htmlPath: string): Promise<Pick<PageCheck, 'primaryAboveFold' | 'consoleErrors' | 'blends' | 'covered'> & { stuck: string[]; faint: string[] }> {
  const prev = process.env.CHROME_PATH;
  process.env.CHROME_PATH = browserPath;
  const cdp = (await import(pathToFileURL(join(scripts, 'lib/cdp.mjs')).href)) as {
    Browser: { launch(o?: { width?: number; height?: number }): Promise<CdpBrowser> };
  };
  const b = await cdp.Browser.launch({ width: 1440, height: 900 });
  try {
    const page = await b.newPage({ width: 1440, height: 900 });
    const errors: string[] = [];
    b.on(page.sessionId, 'Runtime.consoleAPICalled', (e: { type: string; args: { value?: unknown; description?: string }[] }) => {
      if (e.type === 'error' || e.type === 'assert') errors.push(e.args.map((a) => String(a.value ?? a.description ?? '')).join(' ').trim() || e.type);
    });
    b.on(page.sessionId, 'Runtime.exceptionThrown', (e: { exceptionDetails: { text?: string; exception?: { description?: string } } }) => {
      errors.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text ?? 'exception');
    });
    await page.send('Runtime.enable');
    await page.goto(pathToFileURL(htmlPath).href, { settleMs: 800 });
    const bottom = (await page.eval(`(() => { const el = document.querySelector('[data-primary]'); if (!el) return null; const r = el.getBoundingClientRect(); return r.bottom + window.scrollY; })()`)) as number | null;
    const blends = (await page.eval(BLENDS)) as string[];
    const wide = (await page.eval(COVERED)) as string[];
    const faint = (await page.eval(FAINT_TEXT)) as string[];
    const stuck = (await page.eval(STUCK_TEXT)) as string[];
    await page.close();
    const phone = await b.newPage({ width: 390, height: 844 });
    await phone.goto(pathToFileURL(htmlPath).href, { settleMs: 800 });
    const narrow = (await phone.eval(COVERED)) as string[];
    stuck.push(...((await phone.eval(STUCK_TEXT)) as string[]));
    await phone.close();
    const covered = [...narrow.map((x) => `390px: ${x}`), ...wide.map((x) => `1440px: ${x}`)];
    return { primaryAboveFold: bottom === null ? null : bottom <= 900, consoleErrors: errors, blends, covered, stuck, faint };
  } finally {
    await b.close();
    if (prev === undefined) delete process.env.CHROME_PATH;
    else process.env.CHROME_PATH = prev;
  }
}

/** Thanh trên, menu có nền gần trùng nền trang (tương phản dưới 1,2). Nền ảnh hoặc gradient coi là đã tách. */
const BLENDS = `(() => {
  const rgb = (el) => {
    for (; el; el = el.parentElement) {
      const s = getComputedStyle(el);
      if (s.backgroundImage !== 'none') return null;
      const m = s.backgroundColor.match(/[\\d.]+/g);
      if (m && (m.length < 4 || Number(m[3]) > 0.5)) return m.slice(0, 3).map(Number);
    }
    return [255, 255, 255];
  };
  const lum = (c) => c.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const base = rgb(document.body);
  if (!base) return [];
  return [['header', 'body > header, [role=banner]'], ['aside', 'aside']].filter(([, sel]) => {
    const el = document.querySelector(sel);
    if (!el || !el.getClientRects().length) return false;
    const own = rgb(el) || null;
    if (!own) return false;
    const [hi, lo] = [lum(own), lum(base)].sort((a, b) => b - a);
    return (hi + 0.05) / (lo + 0.05) < 1.2;
  }).map(([name]) => name);
})()`;

/** Ô nhập, nút mà điểm giữa bị phần tử không liên quan đè, xét khi cuộn tới giữa màn và khi cuộn hết trang. */
const COVERED = `(() => {
  const bad = new Set();
  const controls = [...document.querySelectorAll('input:not([type=hidden]), select, textarea, button')].filter((el) => el.getClientRects().length && !el.closest('dialog, [role=dialog]'));
  const test = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return;
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!top || el.contains(top) || top.contains(el) || top.closest('label')?.control === el || top.closest('dialog, [role=dialog]')) return;
    bad.add(el.tagName.toLowerCase() + (el.id ? '#' + el.id : el.dataset.testid ? '[' + el.dataset.testid + ']' : ''));
  };
  for (const el of controls) { el.scrollIntoView({ block: 'center', behavior: 'instant' }); test(el); }
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  controls.forEach(test);
  window.scrollTo(0, 0);
  return [...bad];
})()`;

interface CdpPage {
  sessionId: string;
  send(method: string, params?: object): Promise<unknown>;
  goto(url: string, o?: { settleMs?: number }): Promise<void>;
  eval(expr: string): Promise<unknown>;
  close(): Promise<void>;
}
interface CdpBrowser {
  newPage(o?: { width?: number; height?: number }): Promise<CdpPage>;
  on(sessionId: string, method: string, fn: (e: never) => void): void;
  close(): Promise<void>;
}

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Shell } from './shell';

export interface SitePage {
  route: string;
  name: string;
  auth: string;
  layout: string;
  requirements: string[];
}

export interface SiteAccount {
  email: string;
  password: string;
  role: string;
}

/** Trình duyệt điều khiển được: đủ để đăng nhập, mở trang, lấy liên kết và chụp. */
export interface SiteBrowser {
  goto(url: string): Promise<void>;
  /** Đăng nhập qua API rồi ghi token vào trình duyệt; null = đăng xuất. false khi đăng nhập không được. */
  login(apiUrl: string, account: SiteAccount | null): Promise<boolean>;
  /** Đường dẫn đang đứng (để biết trang có bị chuyển hướng). */
  path(): Promise<string>;
  title(): Promise<string>;
  /** Đường dẫn của các liên kết trên trang. */
  links(): Promise<string[]>;
  /** Chụp ở bề rộng cho trước ra file jpg: cả trang, hoặc chỉ màn đầu (fold, như ảnh mockup). */
  shot(file: string, width: number, fold?: boolean): Promise<void>;
  /** Vị trí phần tử mang chữ cho trước trên trang đang mở, % của cả trang: [trái, trên, rộng, cao]; không thấy thì null. */
  marks?(terms: string[][]): Promise<(number[] | null)[]>;
  close(): Promise<void>;
}

export interface SiteShot {
  page: SitePage;
  file: string;
  mobile?: string;
  marks?: (number[] | null)[];
}

export interface SiteCapture {
  shots: SiteShot[];
  skipped: { route: string; why: string }[];
}

/** Chạy trong trang: mỗi nhóm chữ, lấy phần tử thao tác nhỏ nhất đang thấy có chữ đó (nhãn thì gộp cả ô nhập). */
const FIND_MARKS = `(groups) => {
  const norm = (s) => (s || '').normalize('NFC').toLocaleLowerCase('vi').replace(/\\s+/g, ' ').trim();
  const W = document.documentElement.scrollWidth, H = document.documentElement.scrollHeight;
  const seen = (el) => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden'; };
  const text = (el) => norm([el.innerText, el.value, el.placeholder, el.getAttribute('aria-label')].filter(Boolean).join(' '));
  const pick = (term) => {
    const t = norm(term);
    for (const sel of ['button,a,[role=button],input[type=submit]', 'label,input,select,textarea', 'h1,h2,h3,th,td,legend,span,p']) {
      const hit = [...document.querySelectorAll(sel)].filter((el) => seen(el) && text(el).includes(t)).sort((a, b) => text(a).length - text(b).length)[0];
      if (hit) return hit;
    }
    return null;
  };
  return groups.map((terms) => {
    for (const term of terms) {
      const el = pick(term);
      if (!el) continue;
      let r = el.getBoundingClientRect();
      const box = { l: r.left, t: r.top, r: r.right, b: r.bottom };
      const control = el.tagName === 'LABEL' ? el.control || (el.parentElement && el.parentElement.querySelector('input,select,textarea')) : null;
      if (control && seen(control)) { r = control.getBoundingClientRect(); Object.assign(box, { l: Math.min(box.l, r.left), t: Math.min(box.t, r.top), r: Math.max(box.r, r.right), b: Math.max(box.b, r.bottom) }); }
      const pad = 4, pct = (v, all) => Math.round((v / all) * 10000) / 100;
      return [pct(box.l + scrollX - pad, W), pct(box.t + scrollY - pad, H), pct(box.r - box.l + pad * 2, W), pct(box.b - box.t + pad * 2, H)];
    }
    return null;
  });
}`;

const WEB = 'http://localhost:3000';
const API = 'http://localhost:4000/api';
/** Web chạy ở cổng khác mặc định (S2-145): cổng, biến môi trường và lệnh bật. */
export interface WebServe {
  fe: number;
  be: number;
  env?: Record<string, string>;
  dev?: [string, string[]];
}
/** Số trang khu khách chụp thêm ở cỡ điện thoại (SRS nộp). */
const MOBILE_PAGES = 3;

/** Tài khoản mẫu dùng cho một trang; null = khách vãng lai. */
function accountFor(p: SitePage, accounts: SiteAccount[]): SiteAccount | null {
  if (p.auth === 'public' || p.auth === 'guest') return null;
  const byRole = p.auth !== 'auth' ? accounts.find((a) => a.role === p.auth) : undefined;
  if (byRole) return byRole;
  const admin = (a: SiteAccount) => /admin/i.test(a.role);
  return (p.layout === 'admin' ? accounts.find(admin) : accounts.find((a) => !admin(a))) ?? accounts[0] ?? null;
}

const routeRe = (route: string) => new RegExp(`^${route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:[A-Za-z]+/g, '[^/]+')}$`);

/**
 * Chụp mọi trang của web đã build (S2-137) để đưa vào SRS nộp. Web đang chạy thì dùng luôn; chưa chạy thì bật DB và web,
 * chụp xong tắt. Trang cần đăng nhập dùng tài khoản mẫu trong seed. Route có tham số lấy liên kết thật gặp ở trang đã mở.
 * Trang bị chuyển hướng thì bỏ và ghi lý do, không đưa ảnh sai vào tài liệu. Không gọi AI.
 */
export async function captureSite(o: { khung: string; shell: Shell; outDir: string; pages: SitePage[]; accounts: SiteAccount[]; open: () => Promise<SiteBrowser>; pollMs?: number; waitMs?: number; progress?: (s: string) => void; fold?: boolean; mobileAll?: boolean; projectName?: string; serve?: WebServe; marks?: (route: string) => string[][] }): Promise<SiteCapture> {
  mkdirSync(o.outDir, { recursive: true });
  const base = o.serve ? `http://localhost:${o.serve.fe}` : WEB;
  const api = o.serve ? `http://localhost:${o.serve.be}/api` : API;
  const env = o.serve?.env ? { env: o.serve.env } : {};
  const [cmd, args] = o.serve?.dev ?? ['npm', ['run', 'dev:all']];
  const up = async (url: string) => {
    const r = await o.shell.httpGet(url, 3000);
    return !!r && r.status < 500;
  };
  let web: ReturnType<Shell['start']> | null = null;
  const reused = await up(`${api}/health`);
  if (!reused) {
    o.progress?.('Đang bật cơ sở dữ liệu và web…');
    await o.shell.run('npm', ['run', 'db:up'], { cwd: o.khung, timeoutMs: 3 * 60_000, ...env });
    web = o.shell.start(cmd, args, { cwd: o.khung, logFile: join(o.outDir, 'web.log'), ...env });
  }
  try {
    const until = Date.now() + (o.waitMs ?? 180_000);
    while (!((await up(`${api}/health`)) && (await up(`${base}/`)))) {
      if (Date.now() >= until) throw new Error(`Web chưa chạy sau ${Math.round((o.waitMs ?? 180_000) / 60_000)} phút (xem ${join(o.outDir, 'web.log')}).`);
      await new Promise((res) => setTimeout(res, o.pollMs ?? 2000));
    }
    const skipped: SiteCapture['skipped'] = [];
    const shots = new Map<SitePage, SiteShot>();
    const links = new Set<string>();
    // Route có tham số chụp sau cùng: cần liên kết thật gom được từ các trang khác.
    const list = o.pages.filter((p) => p.route !== '*');
    const order = [...list.filter((p) => !p.route.includes(':')), ...list.filter((p) => p.route.includes(':'))];
    const browser = await o.open();
    try {
      // Web có sẵn có thể là của dự án khác (cùng cổng 3000): đối chiếu tên trước khi chụp.
      if (reused && o.projectName) {
        await browser.goto(`${base}/`);
        const title = await browser.title();
        if (!title.toLowerCase().includes(o.projectName.toLowerCase())) throw new Error(`Cổng ${o.serve?.fe ?? 3000} đang chạy web khác ("${title}"), không phải "${o.projectName}". Tắt web đó rồi thử lại.`);
      }
      let who: string | null | undefined;
      let mobileLeft = o.mobileAll ? Infinity : MOBILE_PAGES;
      for (const [i, p] of order.entries()) {
        const url = p.route.includes(':') ? [...links].find((l) => routeRe(p.route).test(l)) : p.route;
        if (!url) {
          skipped.push({ route: p.route, why: 'không tìm thấy liên kết thật tới trang này' });
          continue;
        }
        const account = accountFor(p, o.accounts);
        o.progress?.(`Đang chụp ${p.name} (${i + 1}/${order.length})`);
        try {
          if (who !== (account?.email ?? null)) {
            await browser.goto(`${base}/`);
            if (!(await browser.login(api, account))) throw new Error(`không đăng nhập được bằng ${account?.email}`);
            who = account?.email ?? null;
          }
          await browser.goto(`${base}${url}`);
          const at = await browser.path();
          if (!routeRe(p.route).test(at)) {
            skipped.push({ route: p.route, why: `bị chuyển sang ${at}` });
            continue;
          }
          for (const l of await browser.links()) links.add(l);
          const file = join(o.outDir, `${String(shots.size + 1).padStart(2, '0')}.jpg`);
          await browser.shot(file, 1440, o.fold);
          const shot: SiteShot = { page: p, file };
          const terms = o.marks?.(p.route) ?? [];
          if (terms.length && browser.marks) shot.marks = await browser.marks(terms);
          if ((o.mobileAll || p.layout === 'shop') && mobileLeft > 0) {
            mobileLeft--;
            shot.mobile = file.replace(/\.jpg$/, '-m.jpg');
            await browser.shot(shot.mobile, 390, o.fold);
          }
          shots.set(p, shot);
        } catch (e) {
          skipped.push({ route: p.route, why: (e as Error).message });
          who = undefined;
        }
      }
    } finally {
      await browser.close();
    }
    return { shots: list.map((p) => shots.get(p)).filter((s): s is SiteShot => !!s), skipped };
  } finally {
    await web?.stop();
  }
}

/** Trình duyệt Edge/Chrome có sẵn, điều khiển qua cdp.mjs của taste (đóng gói trong extension). */
export function cdpSiteBrowser(skillsDir: string, browser: string): () => Promise<SiteBrowser> {
  return async () => {
    const prev = process.env.CHROME_PATH;
    process.env.CHROME_PATH = browser;
    type Page = {
      goto(u: string, o?: { settleMs?: number }): Promise<unknown>;
      eval(fn: unknown, arg?: unknown): Promise<unknown>;
      setViewport(v: { width: number; height: number; mobile?: boolean }): Promise<void>;
      screenshot(o: { path: string; fullPage?: boolean }): Promise<unknown>;
    };
    try {
      const cdp = (await import(pathToFileURL(join(skillsDir, 'taste/scripts/lib/cdp.mjs')).href)) as {
        Browser: { launch(o?: { width?: number; height?: number }): Promise<{ newPage(o: { width: number; height: number }): Promise<Page>; close(): Promise<void> }> };
      };
      const b = await cdp.Browser.launch({ width: 1440, height: 900 });
      const page = await b.newPage({ width: 1440, height: 900 });
      return {
        goto: async (url) => void (await page.goto(url, { settleMs: 1800 })),
        login: async (apiUrl, account) =>
          (await page.eval(
            `(async () => { localStorage.removeItem('accessToken'); localStorage.removeItem('refreshToken'); const a = ${JSON.stringify(account && { email: account.email, password: account.password })}; if (!a) return true;
              const r = await fetch(${JSON.stringify(`${apiUrl}/auth/login`)}, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) }); if (!r.ok) return false;
              const j = await r.json(); const t = j.accessToken || (j.data && j.data.accessToken) || j.token; if (!t) return false;
              localStorage.setItem('accessToken', t); const f = j.refreshToken || (j.data && j.data.refreshToken); if (f) localStorage.setItem('refreshToken', f); return true; })()`,
          )) === true,
        path: async () => (await page.eval('location.pathname')) as string,
        title: async () => (await page.eval('document.title')) as string,
        links: async () => (await page.eval('Array.from(document.querySelectorAll("a[href]")).filter((a) => a.origin === location.origin).map((a) => a.pathname)')) as string[],
        shot: async (file, width, fold) => {
          await page.setViewport({ width, height: width < 600 ? 844 : 900, mobile: width < 600 });
          await new Promise((r) => setTimeout(r, 400));
          await page.screenshot({ path: file, fullPage: !fold });
          await page.setViewport({ width: 1440, height: 900 });
        },
        marks: async (terms) => (await page.eval(`(${FIND_MARKS})(${JSON.stringify(terms)})`)) as (number[] | null)[],
        close: () => b.close(),
      };
    } finally {
      if (prev === undefined) delete process.env.CHROME_PATH;
      else process.env.CHROME_PATH = prev;
    }
  };
}

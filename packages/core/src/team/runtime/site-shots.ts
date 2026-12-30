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
  /** Đường dẫn của các liên kết trên trang. */
  links(): Promise<string[]>;
  /** Chụp cả trang ở bề rộng cho trước ra file jpg. */
  shot(file: string, width: number): Promise<void>;
  close(): Promise<void>;
}

export interface SiteShot {
  page: SitePage;
  file: string;
  mobile?: string;
}

export interface SiteCapture {
  shots: SiteShot[];
  skipped: { route: string; why: string }[];
}

const WEB = 'http://localhost:3000';
const API = 'http://localhost:4000/api';
const MAX_PAGES = 40;
/** Số trang khu khách chụp thêm ở cỡ điện thoại. */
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
export async function captureSite(o: { khung: string; shell: Shell; outDir: string; pages: SitePage[]; accounts: SiteAccount[]; open: () => Promise<SiteBrowser>; pollMs?: number; waitMs?: number; progress?: (s: string) => void }): Promise<SiteCapture> {
  mkdirSync(o.outDir, { recursive: true });
  const up = async (url: string) => {
    const r = await o.shell.httpGet(url, 3000);
    return !!r && r.status < 500;
  };
  let web: ReturnType<Shell['start']> | null = null;
  if (!(await up(`${API}/health`))) {
    o.progress?.('Đang bật cơ sở dữ liệu và web…');
    await o.shell.run('npm', ['run', 'db:up'], { cwd: o.khung, timeoutMs: 3 * 60_000 });
    web = o.shell.start('npm', ['run', 'dev:all'], { cwd: o.khung, logFile: join(o.outDir, 'web.log') });
  }
  try {
    const until = Date.now() + (o.waitMs ?? 180_000);
    while (!((await up(`${API}/health`)) && (await up(`${WEB}/`)))) {
      if (Date.now() >= until) throw new Error(`Web chưa chạy sau ${Math.round((o.waitMs ?? 180_000) / 60_000)} phút (xem ${join(o.outDir, 'web.log')}).`);
      await new Promise((res) => setTimeout(res, o.pollMs ?? 2000));
    }
    const skipped: SiteCapture['skipped'] = [];
    const shots = new Map<SitePage, SiteShot>();
    const links = new Set<string>();
    // Route có tham số chụp sau cùng: cần liên kết thật gom được từ các trang khác.
    const list = o.pages.filter((p) => p.route !== '*').slice(0, MAX_PAGES);
    const order = [...list.filter((p) => !p.route.includes(':')), ...list.filter((p) => p.route.includes(':'))];
    const browser = await o.open();
    try {
      let who: string | null | undefined;
      let mobileLeft = MOBILE_PAGES;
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
            await browser.goto(`${WEB}/`);
            if (!(await browser.login(API, account))) throw new Error(`không đăng nhập được bằng ${account?.email}`);
            who = account?.email ?? null;
          }
          await browser.goto(`${WEB}${url}`);
          const at = await browser.path();
          if (!routeRe(p.route).test(at)) {
            skipped.push({ route: p.route, why: `bị chuyển sang ${at}` });
            continue;
          }
          for (const l of await browser.links()) links.add(l);
          const file = join(o.outDir, `${String(shots.size + 1).padStart(2, '0')}.jpg`);
          await browser.shot(file, 1440);
          const shot: SiteShot = { page: p, file };
          if (p.layout === 'shop' && mobileLeft > 0) {
            mobileLeft--;
            shot.mobile = file.replace(/\.jpg$/, '-m.jpg');
            await browser.shot(shot.mobile, 390);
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
        links: async () => (await page.eval('Array.from(document.querySelectorAll("a[href]")).filter((a) => a.origin === location.origin).map((a) => a.pathname)')) as string[],
        shot: async (file, width) => {
          await page.setViewport({ width, height: width < 600 ? 844 : 900, mobile: width < 600 });
          await new Promise((r) => setTimeout(r, 400));
          await page.screenshot({ path: file, fullPage: true });
          await page.setViewport({ width: 1440, height: 900 });
        },
        close: () => b.close(),
      };
    } finally {
      if (prev === undefined) delete process.env.CHROME_PATH;
      else process.env.CHROME_PATH = prev;
    }
  };
}

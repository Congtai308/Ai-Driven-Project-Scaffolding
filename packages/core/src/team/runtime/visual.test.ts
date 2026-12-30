import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeShell } from './fake-shell';
import { cleanupTemp, tempDir } from './temp-repo';
import type { SiteBrowser } from './site-shots';
import { compareWithMockups, visualTargets } from './visual';

afterEach(cleanupTemp);

const meta = { kind: 'x', owner: 'ux', schemaVersion: 1, inputs: {}, hash: 'x', runId: 'r', producedAt: '2026-12-18T00:00:00.000Z' };
const shot = (dir: string, id: string) => ({ shots: [{ w: 1440, path: `work/a/${id}/desktop-fold.jpg` }, { w: 390, path: `work/a/${id}/mobile-fold.jpg` }], fails: [], warns: [], primaryAboveFold: true, consoleErrors: [], _dir: dir });

function project() {
  const root = tempDir();
  const aipso = join(root, '.aipso');
  const ui = join(aipso, 'design', 'ui');
  const pages = [
    { id: 'trang-chu', route: '/', auth: 'public' },
    { id: 'bai-viet-slug', route: '/bai-viet/:slug', auth: 'public' },
    { id: 'tim-kiem', route: '/tim-kiem', auth: 'public' },
    { id: 'quan-tri', route: '/quan-tri', auth: 'ADMIN' },
    { id: 'khong-co', route: '*', auth: 'public' },
  ];
  for (const p of pages) {
    mkdirSync(join(ui, 'mockups', 'a'), { recursive: true });
    writeFileSync(join(ui, 'mockups', 'a', `${p.id}.html`), '<html></html>');
    mkdirSync(join(ui, 'work', 'a', p.id), { recursive: true });
    for (const f of ['desktop-fold.jpg', 'mobile-fold.jpg']) writeFileSync(join(ui, 'work', 'a', p.id, f), 'MOCK');
  }
  writeFileSync(join(ui, 'ui.json'), JSON.stringify({ meta, data: { chosen: 'a', directions: [], pages: [{ id: 'bo-nhan-dien', direction: 'a', html: 'mockups/a/trang-chu.html', check: shot(ui, 'trang-chu') }, ...pages.map((p) => ({ id: p.id, name: p.id, direction: 'a', html: `mockups/a/${p.id}.html`, check: shot(ui, p.id) }))] } }));
  writeFileSync(join(ui, 'brief.json'), JSON.stringify({ meta, data: { pages: pages.map((p) => ({ id: p.id, name: p.id, requirements: ['R01'], route: p.route })), routes: pages.map((p) => ({ route: p.route, name: p.id, auth: p.auth })) } }));
  writeFileSync(join(ui, 'final.json'), JSON.stringify({ meta, data: { by: 'user', uiHash: 'h' } }));
  const khung = join(root, 'khung');
  mkdirSync(khung, { recursive: true });
  writeFileSync(join(khung, 'blueprint.json'), JSON.stringify({ project: { name: 'Quán' }, seed: { accounts: [{ email: 'a@x.vn', password: 'p', role: 'ADMIN' }] } }));
  return { khung, aipso };
}

/** Trình duyệt giả: /quan-tri cần đăng nhập, trang chủ có liên kết tới một bài viết. */
function fakeBrowser(title = 'Quán') {
  const log: string[] = [];
  let at = '/';
  let who: string | null = null;
  const browser: SiteBrowser = {
    goto: async (url) => { at = new URL(url).pathname; if (at === '/quan-tri' && !who) at = '/login'; },
    login: async (_api, account) => { who = account?.email ?? null; log.push(`login ${who}`); return true; },
    path: async () => at,
    title: async () => title,
    links: async () => ['/bai-viet/mon-moi', '/tim-kiem'],
    shot: async (file, width, fold) => { log.push(`shot ${at}@${width}${fold ? ' fold' : ''}`); writeFileSync(file, `WEB ${at} ${width}`); },
    close: async () => {},
  };
  return { log, open: async () => browser };
}
const cold = () => fakeShell({ http: [null, { status: 200, body: '' }] });

describe('visualTargets (trang so được với mockup)', () => {
  it('mọi trang đã duyệt, kể cả trang cần đăng nhập và route có tham số; bỏ Bộ nhận diện và trang 404', () => {
    const p = project();
    expect(visualTargets(p.aipso).map((t) => t.route)).toEqual(['/', '/bai-viet/:slug', '/tim-kiem', '/quan-tri']);
    expect(visualTargets(p.aipso)[0]!.mockup[1440]).toMatch(/work[\\/]a[\\/]trang-chu[\\/]desktop-fold\.jpg$/);
  });
});

describe('compareWithMockups (S2-81: so web với mockup sau build)', () => {
  it('bật web, đăng nhập tài khoản mẫu, chụp màn đầu ở 1440 và 390, AI so từng trang; luôn tắt web', async () => {
    const p = project();
    const sh = cold();
    const b = fakeBrowser();
    const asked: string[] = [];
    const r = await compareWithMockups({
      khung: p.khung, aipsoDir: p.aipso, shell: sh, outDir: join(p.aipso, 'tmp', 'visual', 'r1'), pollMs: 1, open: b.open,
      ask: async (t, images) => { asked.push(`${t.route}:${images.length}`); return t.route === '/' ? { score: 5, issues: ['Hero thiếu ảnh lớn như mockup'] } : { score: 8, issues: [] }; },
    });
    expect(sh.calls).toEqual(['npm run db:up', 'start npm run dev:all']);
    expect(sh.stops).toBe(1);
    expect(b.log).toContain('login a@x.vn');
    expect(b.log).toContain('shot /bai-viet/mon-moi@390 fold');
    expect(asked).toEqual(['/:4', '/bai-viet/:slug:4', '/tim-kiem:4', '/quan-tri:4']);
    expect(r.pages.map((x) => [x.route, x.score])).toEqual([['/', 5], ['/bai-viet/:slug', 8], ['/tim-kiem', 8], ['/quan-tri', 8]]);
    expect(r.needsFix).toEqual([{ route: '/', mockup: 'docs/mockups/trang-chu.html', score: 5, issues: ['Hero thiếu ảnh lớn như mockup'], web: [expect.stringMatching(/\.jpg$/), expect.stringMatching(/-m\.jpg$/)] }]);
  });

  it('chạy lại (hết hạn mức giữa chừng): trang đã chấm với đúng ảnh đó không hỏi AI lần nữa', async () => {
    const p = project();
    const asked: string[] = [];
    let stop = true;
    const run = (id: string) => compareWithMockups({
      khung: p.khung, aipsoDir: p.aipso, shell: cold(), outDir: join(p.aipso, 'tmp', 'visual', id), pollMs: 1, open: fakeBrowser().open,
      ask: async (t) => { if (stop && t.route === '/tim-kiem') throw new Error('hết hạn mức'); asked.push(t.route); return { score: 9, issues: [] }; },
    });
    await expect(run('r1')).rejects.toThrow('hết hạn mức');
    stop = false;
    await run('r2');
    expect(asked).toEqual(['/', '/bai-viet/:slug', '/tim-kiem', '/quan-tri']);
  });

  it('web không lên: không so, báo lý do, vẫn tắt web; không có trang nào thì không bật web', async () => {
    const p = project();
    const sh = fakeShell({ http: [null] });
    const r = await compareWithMockups({ khung: p.khung, aipsoDir: p.aipso, shell: sh, outDir: join(p.aipso, 'tmp', 'v'), pollMs: 1, waitMs: 5, open: fakeBrowser().open, ask: async () => ({ score: 9, issues: [] }) });
    expect(r.pages).toEqual([]);
    expect(r.skipped).toMatch(/Web chưa chạy/);
    expect(sh.stops).toBe(1);
    const empty = tempDir();
    const sh2 = fakeShell();
    const r2 = await compareWithMockups({ khung: empty, aipsoDir: join(empty, '.aipso'), shell: sh2, outDir: join(empty, 'v'), open: fakeBrowser().open, ask: async () => ({ score: 9, issues: [] }) });
    expect(r2).toEqual({ pages: [], needsFix: [], skipped: 'Không có trang mẫu nào so được (cần mockup đã duyệt).' });
    expect(sh2.calls).toEqual([]);
  });

  it('cổng 3000 đang chạy web khác: không so nhầm', async () => {
    const p = project();
    const r = await compareWithMockups({ khung: p.khung, aipsoDir: p.aipso, shell: fakeShell(), outDir: join(p.aipso, 'tmp', 'v'), open: fakeBrowser('Cửa hàng khác').open, ask: async () => ({ score: 9, issues: [] }) });
    expect(r.pages).toEqual([]);
    expect(r.skipped).toMatch(/web khác/);
  });
});

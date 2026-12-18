import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeShell } from './fake-shell';
import { cleanupTemp, tempDir } from './temp-repo';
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
  return { khung: join(root, 'khung'), aipso };
}

describe('visualTargets (trang so được với mockup)', () => {
  it('chỉ trang có mockup đã duyệt, route không tham số, khách vào được (không cần đăng nhập); bỏ Bộ nhận diện', () => {
    const p = project();
    expect(visualTargets(p.aipso).map((t) => t.route)).toEqual(['/', '/tim-kiem']);
    expect(visualTargets(p.aipso)[0]!.mockup[1440]).toMatch(/work[\\/]a[\\/]trang-chu[\\/]desktop-fold\.jpg$/);
  });
});

describe('compareWithMockups (S2-81: so web với mockup sau build)', () => {
  it('bật web, chụp từng route ở 1440 và 390, AI so với ảnh mockup; luôn tắt web', async () => {
    const p = project();
    const sh = fakeShell();
    const shots: string[] = [];
    const asked: string[] = [];
    const r = await compareWithMockups({
      khung: p.khung, aipsoDir: p.aipso, shell: sh, outDir: join(p.aipso, 'tmp', 'visual'), pollMs: 1,
      shoot: async (url, file, w) => { shots.push(`${url}@${w}`); writeFileSync(file, 'WEB'); return true; },
      ask: async (t, images) => { asked.push(`${t.route}:${images.length}`); return t.route === '/' ? { score: 5, issues: ['Hero thiếu ảnh lớn như mockup'] } : { score: 8, issues: [] }; },
    });
    expect(sh.calls).toEqual(['npm run db:up', 'start npm run dev:all']);
    expect(sh.stops).toBe(1);
    expect(shots).toEqual(['http://localhost:3000/@1440', 'http://localhost:3000/@390', 'http://localhost:3000/tim-kiem@1440', 'http://localhost:3000/tim-kiem@390']);
    expect(asked).toEqual(['/:4', '/tim-kiem:4']);
    expect(r.pages.map((x) => [x.route, x.score])).toEqual([['/', 5], ['/tim-kiem', 8]]);
    expect(r.needsFix).toEqual([{ route: '/', mockup: 'docs/mockups/trang-chu.html', score: 5, issues: ['Hero thiếu ảnh lớn như mockup'], web: [join(p.aipso, 'tmp', 'visual', 'trang-chu-1440.jpg'), join(p.aipso, 'tmp', 'visual', 'trang-chu-390.jpg')] }]);
  });

  it('web không lên (health không đạt): không so, báo lý do, vẫn tắt web; không có trang nào thì không bật web', async () => {
    const p = project();
    const sh = fakeShell({ http: [null] });
    const r = await compareWithMockups({ khung: p.khung, aipsoDir: p.aipso, shell: sh, outDir: join(p.aipso, 'tmp', 'v'), pollMs: 1, waitMs: 5, shoot: async () => true, ask: async () => ({ score: 9, issues: [] }) });
    expect(r.pages).toEqual([]);
    expect(r.skipped).toMatch(/web chưa chạy/);
    expect(sh.stops).toBe(1);
    const empty = tempDir();
    const sh2 = fakeShell();
    const r2 = await compareWithMockups({ khung: empty, aipsoDir: join(empty, '.aipso'), shell: sh2, outDir: join(empty, 'v'), shoot: async () => true, ask: async () => ({ score: 9, issues: [] }) });
    expect(r2).toEqual({ pages: [], needsFix: [], skipped: 'Không có trang mẫu nào so được (cần mockup đã duyệt, route không tham số, không cần đăng nhập).' });
    expect(sh2.calls).toEqual([]);
  });
});

import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { captureSample, sampleHash, type SampleBrowser } from './sample';

function mockup() {
  const dir = mkdtempSync(join(tmpdir(), 'mau-'));
  writeFileSync(join(dir, 'index.html'), '<html></html>');
  writeFileSync(join(dir, 'style.css'), 'body{}');
  return dir;
}

/** Trình duyệt giả: trang chủ liên kết tới 6 sản phẩm cùng bố cục, tài khoản và quản trị. */
function fakeBrowser() {
  let at = '';
  const seen: string[] = [];
  const browser: SampleBrowser = {
    goto: async (url) => { if (url !== 'about:blank') { const u = new URL(url); at = `${u.pathname}${u.hash}`; seen.push(at); } },
    read: async () => {
      const product = /#\/san-pham\//.test(at);
      return {
        links: at.endsWith('index.html') ? [1, 2, 3, 4, 5, 6].map((i) => `/index.html#/san-pham/${i}`).concat('/index.html#/tai-khoan', '/index.html#/quan-tri') : [],
        title: 'Mẫu', heading: product ? 'Sản phẩm' : at, signature: product ? 'sp' : at, html: `<main>${at}</main>`, css: 'body{color:#111}',
        colors: { ground: '#ffffff', text: '#111111', accent: '#1d4ed8' }, font: 'Inter', radius: 10,
      };
    },
    shot: async (file) => writeFileSync(file, 'JPG'),
    close: async () => {},
  };
  return { seen, open: async () => browser };
}

describe('captureSample (S2-139: đọc mockup mẫu bằng trình duyệt, không gọi AI)', () => {
  it('đi theo mọi liên kết, trang cùng bố cục chỉ giữ một; chụp 1440 và 390, giữ HTML, CSS, màu, chữ', async () => {
    const dir = mockup();
    const out = mkdtempSync(join(tmpdir(), 'ra-'));
    const b = fakeBrowser();
    const s = await captureSample({ dir, entry: 'index.html', outDir: out, open: b.open });
    expect(s.pages.map((p) => p.at)).toEqual(['index.html', 'index.html#/san-pham/1', 'index.html#/tai-khoan', 'index.html#/quan-tri']);
    expect(s.pages.every((p) => existsSync(join(out, p.shots.desktop)) && existsSync(join(out, p.shots.mobile)))).toBe(true);
    expect(s.pages[2]!.html).toContain('tai-khoan');
    expect(s).toMatchObject({ css: 'body{color:#111}', colors: { accent: '#1d4ed8' }, font: 'Inter', radius: 10 });
  });

  it('đã đọc rồi và file mẫu không đổi thì dùng lại, không mở trình duyệt; sửa mẫu thì đọc lại', async () => {
    const dir = mockup();
    const out = mkdtempSync(join(tmpdir(), 'ra-'));
    const first = await captureSample({ dir, entry: 'index.html', outDir: out, open: fakeBrowser().open });
    const again = await captureSample({ dir, entry: 'index.html', outDir: out, open: async () => { throw new Error('không được mở'); } });
    expect(again).toEqual(first);
    const before = sampleHash(dir);
    writeFileSync(join(dir, 'style.css'), 'body{color:red}');
    expect(sampleHash(dir)).not.toBe(before);
    const b = fakeBrowser();
    await captureSample({ dir, entry: 'index.html', outDir: out, open: b.open });
    expect(b.seen.length).toBeGreaterThan(0);
  });
});

describe('trang không có liên kết (đăng nhập, quản trị của mockup một trang)', () => {
  it('dò tên trang trong mã của mẫu; trang lạ rơi về trang báo không có thì bỏ; "#/" là trang đầu', async () => {
    const dir = mockup();
    writeFileSync(join(dir, 'app.js'), "const R = { '': () => home(), 'quan-tri': () => admin(), click: (e) => e }; PAGES['dang-nhap'] = () => login();");
    let at = '';
    const browser: SampleBrowser = {
      goto: async (url) => { if (url !== 'about:blank') { const u = new URL(url); at = `${u.pathname.slice(1)}${u.hash}`; } },
      read: async () => {
        const known = ['index.html', 'index.html#/', 'index.html#/quan-tri', 'index.html#/dang-nhap', 'index.html#/quan-tri/don', 'index.html#/gio-hang'];
        const sp = at.startsWith('index.html#/sp/');
        const sig = sp ? 'sp' : !known.includes(at) ? '404' : at === 'index.html#/' ? 'index.html' : at;
        const links = at === 'index.html' ? ['/index.html#/', '/index.html#/gio-hang', '/index.html#/sp/1', '/index.html#/sp/2'] : at === 'index.html#/quan-tri' ? ['/index.html#/quan-tri/don'] : [];
        return { links, title: 'M', heading: at, signature: sig, html: `<main>${at}</main>`, css: '', colors: { ground: '#ffffff', text: '#111111', accent: '#111111' }, font: 'Inter', radius: 8 };
      },
      shot: async (file) => writeFileSync(file, 'JPG'),
      close: async () => {},
    };
    const s = await captureSample({ dir, entry: 'index.html', outDir: mkdtempSync(join(tmpdir(), 'ra-')), open: async () => browser });
    expect(s.pages.map((p) => p.at).sort()).toEqual(['index.html', 'index.html#/dang-nhap', 'index.html#/gio-hang', 'index.html#/quan-tri', 'index.html#/quan-tri/don', 'index.html#/sp/1'].sort());
  });
});

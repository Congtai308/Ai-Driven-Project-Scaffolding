import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AiUnavailableError } from '../types';
import { findBrowser, inspectPage } from './browser';

const SKILLS = join(dirname(fileURLToPath(import.meta.url)), '../../../../../apps/extension/skills');
// Chụp thật chỉ chạy trên Windows (sản phẩm chỉ hỗ trợ Windows; Chrome trên Linux CI không khởi động được khi thiếu sandbox).
const browser = process.platform === 'win32' ? findBrowser() : null;

const page = (body: string, css = '') => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Quán cà phê Mộc</title><style>body{font:16px/1.5 system-ui;margin:0;padding:24px;color:#111;background:#fff}${css}</style></head><body><h1>Đặt món</h1>${body}</body></html>`;

describe('findBrowser', () => {
  it('ưu tiên Edge, rồi Chrome; CHROME_PATH trỏ file không có thì bỏ qua', () => {
    const got = findBrowser({ ...process.env, CHROME_PATH: 'Z:/khong-co.exe' });
    if (got) expect(got).toMatch(/msedge\.exe|chrome\.exe|chromium/i);
  });
});

describe('inspectPage', () => {
  it('không có trình duyệt: báo cần cài Edge, không chạy tiến trình con', async () => {
    await expect(inspectPage({ skillsDir: SKILLS, htmlPath: 'x.html', outDir: 'y', kind: 'app', browser: null })).rejects.toThrow(AiUnavailableError);
    await expect(inspectPage({ skillsDir: SKILLS, htmlPath: 'x.html', outDir: 'y', kind: 'app', browser: null })).rejects.toThrow(/Cài Edge rồi bấm Chạy tiếp/);
  });

  it.skipIf(!browser)('trang sạch: 3 ảnh, không lỗi, nút chính trong màn đầu, console sạch', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ux-insp-'));
    const html = join(dir, 'index.html');
    writeFileSync(html, page('<p>Chọn món rồi bấm đặt.</p><button data-primary style="height:44px">Đặt món</button>'));
    const r = await inspectPage({ skillsDir: SKILLS, htmlPath: html, outDir: join(dir, 'out'), kind: 'app', browser });
    expect(r.shots.map((s) => s.w).sort((a, b) => a - b)).toEqual([390, 768, 1440]);
    expect(r.primaryAboveFold).toBe(true);
    expect(r.consoleErrors).toEqual([]);
  }, 180_000);

  it.skipIf(!browser)('chữ chỉ lướt qua dưới thanh dính đáy không tính là bị che; che thật thì vẫn tính (S2-116)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ux-cover-'));
    const check = async (name: string, body: string) => {
      const html = join(dir, `${name}.html`);
      writeFileSync(html, page(body));
      return (await inspectPage({ skillsDir: SKILLS, htmlPath: html, outDir: join(dir, name), kind: 'page', browser })).fails.filter((f) => f.startsWith('covered-text'));
    };
    const filler = '<p style="height:900px">Đoạn dẫn.</p>';
    expect(await check('dock', `${filler}<h2 style="font-size:34px">Câu hỏi thường gặp</h2>${filler}<div style="position:fixed;left:0;right:0;bottom:0;height:120px;background:#111"></div>`)).toEqual([]);
    expect(await check('that', `${filler}<div style="position:relative"><h2 style="font-size:34px">Câu hỏi thường gặp</h2><div style="position:absolute;inset:0;background:#111"></div></div>${filler}`)).not.toEqual([]);
  }, 120_000);

  it.skipIf(!browser)('chữ trắng thừa kế trong viên nền trắng là lỗi; chữ rõ và chữ đang mờ dần thì không (S2-116)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ux-faint-'));
    const html = join(dir, 'index.html');
    writeFileSync(html, page('<div style="background:#111;color:#fff;padding:20px"><p>Chữ trắng trên nền đậm</p></div><div style="color:#fff"><span style="background:#fff">Xem giá trước khi đặt</span><p style="opacity:0">Câu đang ẩn chờ hiện</p></div>'));
    const r = await inspectPage({ skillsDir: SKILLS, htmlPath: html, outDir: join(dir, 'out'), kind: 'page', browser });
    const faint = r.fails.filter((f) => f.startsWith('faint-text'));
    expect(faint).toHaveLength(1);
    expect(faint[0]).toContain('Xem giá trước khi đặt');
  }, 120_000);

  it.skipIf(!browser)('trang lỗi: gom FAIL của inspect (blank-gap) và luật trái kiểu (shadow) không còn tính; console.assert sai; nút chính dưới nếp gập', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ux-insp-'));
    const html = join(dir, 'index.html');
    writeFileSync(html, page('<div style="height:1400px"></div><button data-primary class="b">Đặt</button><script>console.assert(1 === 2, "tổng sai")</script>', '.b{box-shadow:0 4px 12px rgba(0,0,0,.4)}'));
    const r = await inspectPage({ skillsDir: SKILLS, htmlPath: html, outDir: join(dir, 'out'), kind: 'app', browser });
    expect(r.fails.some((f) => f.startsWith('blank-gap'))).toBe(true);
    expect([...r.fails, ...r.warns].some((w) => w.startsWith('shadow'))).toBe(false);
    expect(r.primaryAboveFold).toBe(false);
    expect(r.consoleErrors.join(' ')).toMatch(/tổng sai/);
  }, 180_000);

  it.skipIf(!browser)('L-52: đo header lẫn nền và ô nhập bị thanh cố định che', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ux-insp-'));
    const bad = join(dir, 'bad.html');
    writeFileSync(bad, page('<header style="background:#fff;height:56px">Mộc</header><input id="ma" style="position:fixed;bottom:10px;left:20px"><div style="position:fixed;bottom:0;left:0;right:0;height:80px;background:#333"></div>'));
    const r = await inspectPage({ skillsDir: SKILLS, htmlPath: bad, outDir: join(dir, 'out'), kind: 'app', browser });
    expect(r.blends).toEqual(['header']);
    expect(r.covered!.join()).toContain('input#ma');

    const ok = join(dir, 'ok.html');
    writeFileSync(ok, page('<header style="background:#3b2016;color:#fff;height:56px">Mộc</header><label>Tên <input id="ten"></label><button data-primary style="height:44px">Lưu</button>'));
    const good = await inspectPage({ skillsDir: SKILLS, htmlPath: ok, outDir: join(dir, 'out2'), kind: 'app', browser });
    expect(good.blends).toEqual([]);
    expect(good.covered).toEqual([]);
  }, 180_000);
});

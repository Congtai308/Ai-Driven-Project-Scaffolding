import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeShell } from '../runtime/fake-shell';
import { captureSite, type SiteBrowser } from '../runtime/site-shots';
import { toSource } from '../sources';
import { exportSrs, srsDocx, withScreens } from './srs-export';

const dirs: string[] = [];
afterEach(async () => { await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true }))); });
const temp = async () => { const d = await mkdtemp(join(tmpdir(), 'srs-')); dirs.push(d); return d; };
/** JPEG tối thiểu đủ để đọc kích thước (SOI + SOF0 + EOI). */
const jpeg = (w: number, h: number) => Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9]);

const pages = [
  { route: '/', name: 'Trang chủ', auth: 'public', layout: 'shop', requirements: ['R01'] },
  { route: '/san-pham/:slug', name: 'Chi tiết', auth: 'public', layout: 'shop', requirements: ['R02'] },
  { route: '/login', name: 'Đăng nhập', auth: 'guest', layout: 'auth', requirements: [] },
  { route: '/tai-khoan', name: 'Tài khoản', auth: 'auth', layout: 'shop', requirements: ['R03'] },
  { route: '/quan-tri', name: 'Quản trị', auth: 'ADMIN', layout: 'admin', requirements: ['R04'] },
  { route: '*', name: 'Không tìm thấy', auth: 'public', layout: 'none', requirements: [] },
];
const accounts = [
  { email: 'admin@x.vn', password: 'a1', fullName: 'Quản trị', role: 'ADMIN' },
  { email: 'khach@x.vn', password: 'k1', fullName: 'Khách', role: 'CUSTOMER' },
];

/** Trình duyệt giả: nhớ ai đang đăng nhập; trang cần đăng nhập mà chưa đăng nhập thì chuyển sang /login. */
function fakeBrowser(h = 900) {
  const seen: string[] = [];
  let who: string | null = null;
  let path = '/';
  const open = async (): Promise<SiteBrowser> => ({
    goto: async (url) => {
      path = new URL(url).pathname;
      if ((path.startsWith('/quan-tri') || path.startsWith('/tai-khoan')) && !who) path = '/login';
      if (path === '/quan-tri' && who !== 'admin@x.vn') path = '/';
    },
    login: async (_api, a) => { who = a?.email ?? null; return true; },
    title: async () => 'Cửa hàng',
    path: async () => path,
    links: async () => (path === '/' ? ['/san-pham/may-in', '/login'] : []),
    shot: async (file, width) => { seen.push(`${path}@${width}:${who ?? 'khach-vang-lai'}`); await writeFile(file, jpeg(width, h)); },
    close: async () => undefined,
  });
  return { open, seen };
}
const running = () => fakeShell();

describe('chụp web đã build cho SRS (S2-137)', () => {
  it('đăng nhập đúng tài khoản theo trang, lấy link thật cho route có tham số, bỏ route *', async () => {
    const out = await temp();
    const b = fakeBrowser();
    const r = await captureSite({ khung: out, shell: running(), outDir: out, pages, accounts, open: b.open });
    expect(b.seen).toContain('/@1440:khach-vang-lai');
    expect(b.seen).toContain('/@390:khach-vang-lai');
    expect(b.seen).toContain('/san-pham/may-in@1440:khach-vang-lai');
    expect(b.seen).toContain('/login@1440:khach-vang-lai');
    expect(b.seen).toContain('/tai-khoan@1440:khach@x.vn');
    expect(b.seen).toContain('/quan-tri@1440:admin@x.vn');
    expect(r.shots.map((s) => s.page.route)).toEqual(['/', '/san-pham/:slug', '/login', '/tai-khoan', '/quan-tri']);
    expect(r.skipped).toEqual([]);
  });

  it('web đang chạy sẵn thì dùng luôn, không bật và không tắt; chưa chạy thì bật rồi tắt', async () => {
    const out = await temp();
    const up = running();
    await captureSite({ khung: out, shell: up, outDir: out, pages: pages.slice(0, 1), accounts, open: fakeBrowser().open });
    expect(up.calls).toEqual([]);
    const down = fakeShell({ http: [null, { status: 200, body: '' }] });
    await captureSite({ khung: out, shell: down, outDir: out, pages: pages.slice(0, 1), accounts, open: fakeBrowser().open, pollMs: 1 });
    expect(down.calls).toEqual(['npm run db:up', 'start npm run dev:all']);
  });

  it('hướng dẫn sử dụng cần chỗ khoanh: đo trên đúng trang vừa chụp (S2-151)', async () => {
    const out = await temp();
    const b = fakeBrowser();
    const asked: string[] = [];
    const open = async () => ({ ...(await b.open()), marks: async (terms: string[][]) => (asked.push(terms.flat().join()), terms.map(() => [1, 2, 3, 4])) });
    const r = await captureSite({ khung: out, shell: running(), outDir: out, pages: [pages[0]!, pages[2]!], accounts, open, marks: (route) => (route === '/' ? [['Đặt lịch']] : []) });
    expect(asked).toEqual(['Đặt lịch']);
    expect(r.shots[0]!.marks).toEqual([[1, 2, 3, 4]]);
    expect(r.shots[1]!.marks).toBeUndefined();
  });

  it('trang bị chuyển hướng thì ghi lý do, không đưa ảnh sai vào tài liệu', async () => {
    const out = await temp();
    const r = await captureSite({ khung: out, shell: running(), outDir: out, pages: [pages[1]!], accounts, open: fakeBrowser().open });
    expect(r.shots).toEqual([]);
    expect(r.skipped).toEqual([{ route: '/san-pham/:slug', why: 'không tìm thấy liên kết thật tới trang này' }]);
  });
});

const SRS = `# SRS – Cửa hàng

## 1. Giới thiệu
Web bán **phần mềm**.

| Mã | Tên |
|---|---|
| FR-01 | Đăng ký |

## 10. Giao diện
- Màu xanh.

## Hình minh họa giao diện
![cũ](anh-cu.png)
Hình minh họa cũ.

## 11. Yêu cầu phi chức năng
- Nhanh.
`;

describe('SRS nộp: thay hình minh họa bằng ảnh web thật (S2-137)', () => {
  it('bỏ chương hình minh họa cũ, chèn "Giao diện hệ thống" ngay sau mục Giao diện', () => {
    const md = withScreens(SRS);
    expect(md).not.toContain('Hình minh họa');
    expect(md).not.toContain('anh-cu.png');
    expect(md.indexOf('## 10. Giao diện')).toBeLessThan(md.indexOf('{{screens}}'));
    expect(md.indexOf('{{screens}}')).toBeLessThan(md.indexOf('## 11.'));
  });

  it('file Word đọc lại được: tiêu đề, bảng, chú thích ảnh có đường dẫn và mã yêu cầu; ảnh nằm trong file; ảnh dài được cắt khúc', async () => {
    const out = await temp();
    await writeFile(join(out, 's1.jpg'), jpeg(1440, 6000));
    const buf = await srsDocx({ title: 'Cửa hàng', markdown: withScreens(SRS), figures: [{ caption: 'Trang chủ — / (R01)', file: join(out, 's1.jpg'), mobile: false }] });
    const src = await toSource('a.docx', buf);
    expect(src.problem).toBeUndefined();
    for (const s of ['Giới thiệu', 'phần mềm', 'FR-01', 'Giao diện hệ thống', 'Trang chủ — / (R01)', 'phi chức năng']) expect(src.text).toContain(s);
    expect(src.text).not.toContain('{{screens}}');
    expect(src.text).not.toContain('**');
    expect(buf.includes('word/media/image1.jpg')).toBe(true);
  });

  it('exportSrs: dùng SRS người dùng đã đưa (.md), ghi docs/SRS-NOP.docx vào khung', async () => {
    const root = await temp();
    const aipso = join(root, '.aipso');
    const khung = join(root, 'khung');
    await mkdir(join(aipso, 'input', 'docs'), { recursive: true });
    await mkdir(khung, { recursive: true });
    await writeFile(join(aipso, 'input', 'topic.json'), JSON.stringify({ name: 'Cửa hàng', source: { kind: 'docs', files: ['SRS.md'] } }));
    await writeFile(join(aipso, 'input', 'docs', 'SRS.md'), SRS);
    await writeFile(join(khung, 'blueprint.json'), JSON.stringify({ pages, seed: { accounts } }));
    const r = await exportSrs({ aipsoDir: aipso, khung, shell: running(), open: fakeBrowser().open });
    expect(r.path).toBe('docs/SRS-NOP.docx');
    expect(r.screens).toBe(5);
    const text = (await toSource('a.docx', await readFile(join(khung, r.path)))).text;
    // SRS người dùng đưa dùng mã riêng (FR-xx): không chú thích mã nội bộ R.. kẻo người đọc không đối chiếu được.
    expect(text).toContain('Quản trị — /quan-tri');
    expect(text).not.toContain('(R04)');
    expect(text).toContain('Đăng ký');
  });

  it('không có SRS văn bản: dựng từ dữ liệu đã chốt (vai trò, chức năng, luồng, tiêu chí, dữ liệu, phi chức năng)', async () => {
    const root = await temp();
    const aipso = join(root, '.aipso');
    const khung = join(root, 'khung');
    await mkdir(join(aipso, 'input'), { recursive: true });
    await mkdir(join(aipso, 'spec'), { recursive: true });
    await mkdir(khung, { recursive: true });
    await writeFile(join(aipso, 'input', 'topic.json'), JSON.stringify({ name: 'Quán cà phê', description: 'Bán cà phê.', source: { kind: 'knowledge', system: 'x' } }));
    await writeFile(join(aipso, 'spec', 'spec.json'), JSON.stringify({ meta: {}, data: { requirements: [], nonFunctional: [{ id: 'NFR-01', statement: 'Tải nhanh', metric: 'dưới 2 giây' }] } }));
    await writeFile(join(khung, 'blueprint.json'), JSON.stringify({
      pages, seed: { accounts }, roles: [{ id: 'ADMIN', name: 'Quản trị', description: 'Quản lý' }],
      requirements: [{ id: 'R01', title: 'Xem thực đơn', description: 'Khách xem món.', flow: ['Mở trang chủ'], acceptance: ['Thấy danh sách món'] }],
      entities: [{ name: 'Drink', fields: [{ name: 'name', type: 'string', nullable: false }] }],
    }));
    const r = await exportSrs({ aipsoDir: aipso, khung, shell: running(), open: fakeBrowser().open });
    const text = (await toSource('a.docx', await readFile(join(khung, r.path)))).text;
    for (const t of ['Quản trị — /quan-tri (R04)', 'Quán cà phê', 'Quản trị', 'Xem thực đơn', 'Mở trang chủ', 'Thấy danh sách món', 'Drink', 'NFR-01', 'dưới 2 giây', 'Giao diện hệ thống']) expect(text).toContain(t);
  });
});

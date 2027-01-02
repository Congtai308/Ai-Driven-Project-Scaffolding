import { assembleBlueprint, ecommerceFixture } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { generatePackage } from '../generate';
import { NGINX } from '../team/runtime/deploy';

interface Res { statusCode: number; headers: Record<string, string>; body: string; next: boolean }
const PAGES = [
  { route: '/', title: '', index: true },
  { route: '/products', title: 'Sản phẩm', index: true },
  { route: '/products/:slug', title: 'Chi tiết sản phẩm', index: true, detail: '/products/:slug', list: '/products' },
  { route: '/login', title: 'Đăng nhập', index: false },
  { route: '/admin', title: 'Quản trị', index: false },
  { route: '/admin/products/:id', title: 'Sửa', index: false },
];
const CONFIG = { site: 'Cửa <Hàng>', description: 'Bán "key"\nbản quyền', pages: PAGES };
const TEMPLATE = '<html><head><title>x</title>\n<meta name="description" content="y" />\n</head><body></body></html>';

const API: Record<string, unknown> = {
  '/products/tool-a': { name: 'Tool <A> $&', shortDescription: 'Một   công cụ', imageUrl: '/uploads/a.png' },
  '/products?page=1&limit=100': { items: [{ slug: 'tool-a' }, { slug: 'tool b' }], total: 2 },
};
const calls: string[] = [];
const fakeFetch = async (url: string) => {
  const path = url.replace('http://self/api', '');
  calls.push(path);
  const body = API[path];
  return { ok: body !== undefined, status: body === undefined ? 404 : 200, json: async () => body };
};

/** Middleware thật của khung (stack pack), nạp qua đường dẫn động vì nằm ngoài package. */
async function server(template: string | null = TEMPLATE, siteUrl?: string) {
  const path = new URL('../../../../stack-packs/combos/react-nestjs-postgres/files/backend/src/common/seo.middleware.ts', import.meta.url).href;
  const m = (await import(/* @vite-ignore */ path)) as { seo: (c: object, o: object) => (req: object, res: object, next: () => void) => void };
  const run = m.seo(CONFIG, { api: 'http://self/api', pageSize: 100, template: () => template, fetch: fakeFetch, siteUrl });
  return (url: string, headers: Record<string, string> = {}) =>
    new Promise<Res>((done) => {
      const res = {
        statusCode: 200,
        headers: {} as Record<string, string>,
        setHeader(k: string, v: string) { this.headers[k.toLowerCase()] = v; },
        end(body = '') { done({ statusCode: this.statusCode, headers: this.headers, body, next: false }); },
      };
      run({ method: 'GET', originalUrl: url, headers: { host: 'shop.vn', 'x-forwarded-proto': 'https', ...headers } }, res, () => done({ statusCode: 0, headers: {}, body: '', next: true }));
    });
}

describe('SEO của khung sinh ra', () => {
  it('API thường không bị đụng tới', async () => {
    const get = await server();
    expect((await get('/api/products')).next).toBe(true);
  });

  it('trang công khai: tiêu đề, mô tả, thẻ chia sẻ; ký tự lạ được thoát', async () => {
    const get = await server();
    const r = await get('/api/seo/page', { 'x-page-path': '/products?page=2' });
    expect(r.headers['content-type']).toContain('text/html');
    expect(r.body).toContain('<title>Sản phẩm · Cửa &lt;Hàng&gt;</title>');
    expect(r.body).toContain('<meta name="description" content="Bán &quot;key&quot; bản quyền" />');
    expect(r.body).toContain('<meta property="og:title" content="Sản phẩm · Cửa &lt;Hàng&gt;" />');
    expect(r.body).toContain('<link rel="canonical" href="https://shop.vn/products" />');
    expect(r.body).not.toContain('noindex');
    expect(r.body.match(/name="description"/g)).toHaveLength(1);
    expect((await get('/api/seo/page', { 'x-page-path': '/' })).body).toContain('<title>Cửa &lt;Hàng&gt;</title>');
  });

  it('trang chi tiết lấy tên, mô tả, ảnh từ API công khai; không thấy thì không cho Google lưu', async () => {
    const get = await server();
    const r = await get('/api/seo/page', { 'x-page-path': '/products/tool-a' });
    expect(r.body).toContain('<title>Tool &lt;A&gt; $&amp; · Cửa &lt;Hàng&gt;</title>');
    expect(r.body).toContain('content="Một công cụ"');
    expect(r.body).toContain('<meta property="og:image" content="https://shop.vn/uploads/a.png" />');
    const meta = JSON.parse((await get('/api/seo/meta?path=%2Fproducts%2Ftool-a')).body) as Record<string, unknown>;
    expect(meta).toMatchObject({ title: 'Tool <A> $& · Cửa <Hàng>', index: true, image: 'https://shop.vn/uploads/a.png' });
    expect((await get('/api/seo/page', { 'x-page-path': '/products/khong-co' })).body).toContain('<meta name="robots" content="noindex" />');
  });

  it('trang riêng tư và đường dẫn lạ: noindex, không gọi API', async () => {
    const get = await server();
    calls.length = 0;
    for (const p of ['/login', '/admin/products/5', '/khong/ton/tai', '/products/%E0%A4%A']) {
      expect((await get('/api/seo/page', { 'x-page-path': p })).body).toContain('noindex');
    }
    expect(calls).toEqual([]);
  });

  it('dấu / ở cuối không tạo thành trang thứ hai', async () => {
    const get = await server();
    const r = await get('/api/seo/page', { 'x-page-path': '/products/' });
    expect(r.body).toContain('<link rel="canonical" href="https://shop.vn/products" />');
    expect(r.body).not.toContain('noindex');
  });

  it('chưa có file giao diện thì trả 404 để máy chủ web tự trả trang', async () => {
    const get = await server(null);
    expect((await get('/api/seo/page', { 'x-page-path': '/' })).statusCode).toBe(404);
  });

  it('robots.txt chặn trang riêng tư nhưng không chặn API và trang công khai; sitemap đủ trang thật', async () => {
    const get = await server(TEMPLATE, 'https://ten-mien.vn');
    const robots = (await get('/api/seo/robots.txt')).body;
    expect(robots).toContain('Disallow: /login');
    expect(robots).toContain('Disallow: /admin');
    expect(robots).not.toMatch(/Disallow: \/(api|products)|Disallow: \/\s*$/m);
    expect(robots).toContain('Sitemap: https://ten-mien.vn/sitemap.xml');
    const map = (await get('/api/seo/sitemap.xml')).body;
    for (const u of ['https://ten-mien.vn/</loc>', '/products</loc>', '/products/tool-a</loc>', '/products/tool%20b</loc>']) expect(map).toContain(u);
    expect(map).not.toMatch(/login|admin/);
  });

  it('Cloudflare chuyển tiếp qua http trong máy nhưng link công khai vẫn là https', async () => {
    const get = await server();
    const r = await get('/api/seo/robots.txt', { host: 'a-b.trycloudflare.com', 'x-forwarded-proto': 'http' });
    expect(r.body).toContain('Sitemap: https://a-b.trycloudflare.com/sitemap.xml');
  });
});

describe('khung sinh ra nối SEO', () => {
  it('trang chỉ công khai mới cho lưu; trang chi tiết nối đúng API; nginx và backend đều có', () => {
    const files = generatePackage(assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' })).files;
    const file = (p: string) => String(files.get(p) ?? '');
    const cfg = JSON.parse(file('backend/src/config/seo-pages.ts').split('SeoConfig = ')[1]!.replace(/;\s*$/, '')) as { pages: { route: string; index: boolean; detail?: string; list?: string }[] };
    expect(cfg.pages.find((p) => p.route === '/products/:id' || p.route === '/products/:code' || p.route === '/products/:slug')).toMatchObject({ index: true, detail: expect.stringContaining('/products/:'), list: '/products' });
    expect(cfg.pages.filter((p) => p.route.startsWith('/admin')).every((p) => !p.index)).toBe(true);
    expect(file('backend/src/main.ts')).toContain('app.use(seo(seoConfig');
    expect(file('frontend/src/main.tsx')).toContain('followSeo(router)');
    expect(NGINX).toContain('try_files $uri @page');
    expect(NGINX).toContain('error_page 404 429 500 502 503 504 = /index.html');
  });
});

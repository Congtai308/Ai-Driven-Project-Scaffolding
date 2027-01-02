import type { IncomingMessage, ServerResponse } from 'node:http';

/** Một trang của web (backend/src/config/seo-pages.ts). detail/list: API công khai lấy tên, ảnh cho trang chi tiết. */
export interface SeoPage {
  route: string;
  title: string;
  /** Cho Google lưu trang này. */
  index: boolean;
  detail?: string;
  list?: string;
}
export interface SeoConfig {
  site: string;
  description: string;
  pages: readonly SeoPage[];
}
export interface SeoOptions {
  /** Địa chỉ API của chính web này, ví dụ http://127.0.0.1:4000/api. */
  api: string;
  pageSize: number;
  /** index.html đã build; null khi chưa có. */
  template: () => string | null;
  /** Địa chỉ công khai của web; bỏ trống thì suy từ yêu cầu. */
  siteUrl?: string;
  fetch?: (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;
}

interface Meta {
  title: string;
  description: string;
  image: string | null;
  index: boolean;
}
type Req = IncomingMessage & { originalUrl?: string };
type Row = Record<string, unknown>;

const MAX_URLS = 5000;
const CACHE_MS = 60 * 60 * 1000;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const oneLine = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > 160 ? `${t.slice(0, 159)}…` : t;
};
const segments = (path: string) => path.split('/').filter(Boolean);
const row = (v: unknown): Row | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : null);
const text = (r: Row, keys: string[]) => keys.map((k) => r[k]).find((v): v is string => typeof v === 'string' && v.trim() !== '') ?? '';
const NAME = ['name', 'title', 'headline'];

/** Trang khớp đường dẫn; trang tĩnh được ưu tiên hơn trang có tham số (/products/new trước /products/:id). */
function match(pages: readonly SeoPage[], path: string): { page: SeoPage; params: string[] } | null {
  const parts = segments(path);
  const found = pages.flatMap((page) => {
    const want = segments(page.route);
    if (want.length !== parts.length || !want.every((s, i) => s.startsWith(':') || s === parts[i])) return [];
    return [{ page, params: parts.filter((_, i) => want[i]!.startsWith(':')) }];
  });
  return found.sort((a, b) => a.params.length - b.params.length)[0] ?? null;
}

/**
 * SEO của web: tiêu đề, mô tả, ảnh cho từng trang (máy chủ gắn sẵn vào HTML), robots.txt, sitemap.xml.
 * Chỉ trả lời /api/seo/*; dữ liệu lấy qua chính API công khai nên không lộ gì thêm. DO AIPSO SINH.
 */
export function seo(config: SeoConfig, options: SeoOptions) {
  const load = options.fetch ?? fetch;
  let cache: { at: number; paths: string[] } | null = null;

  const baseOf = (req: Req): string => {
    if (options.siteUrl) return options.siteUrl.replace(/\/+$/, '');
    const host = String(req.headers.host ?? 'localhost').replace(/[^\w.:[\]-]/g, '');
    // Link Cloudflare là https nhưng đoạn trong máy chạy http.
    const proto = host.endsWith('.trycloudflare.com') || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    return `${proto}://${host}`;
  };

  const get = async (path: string) => {
    const res = await load(`${options.api}${path}`);
    return { status: res.status, body: res.ok ? await res.json() : null };
  };

  async function metaOf(path: string, base: string): Promise<Meta> {
    const found = match(config.pages, path);
    const title = (name: string) => (name ? `${name} · ${config.site}` : config.site);
    const meta: Meta = { title: title(found?.page.title ?? ''), description: oneLine(config.description), image: null, index: found?.page.index ?? false };
    if (!found?.page.detail || !meta.index) return meta;
    let values: string[];
    try {
      values = found.params.map((p) => encodeURIComponent(decodeURIComponent(p)));
    } catch {
      return { ...meta, index: false };
    }
    try {
      let i = 0;
      const { status, body } = await get(found.page.detail.replace(/:[^/]+/g, () => values[i++] ?? ''));
      if (status === 404) return { ...meta, index: false };
      let data = row(body);
      // API trả { product: {...} } thì lấy phần bên trong.
      if (data && !text(data, NAME)) data = Object.values(data).map(row).find((v) => v && text(v, NAME)) ?? data;
      if (!data) return meta;
      const name = text(data, NAME);
      const images = Array.isArray(data.images) ? data.images[0] : undefined;
      const image = text(data, ['thumbnailUrl', 'imageUrl', 'coverUrl', 'thumbnail', 'image', 'cover']) || (typeof images === 'string' ? images : text(row(images) ?? {}, ['url', 'src']));
      return {
        ...meta,
        title: name ? title(name) : meta.title,
        description: oneLine(text(data, ['shortDescription', 'summary', 'description', 'excerpt'])) || meta.description,
        image: image.startsWith('/') ? `${base}${image}` : /^https?:\/\//.test(image) ? image : null,
      };
    } catch {
      // API đang bận: dùng thông tin chung.
      return meta;
    }
  }

  function html(template: string, meta: Meta, url: string): string {
    const tag = (attr: string, name: string, value: string) => `<meta ${attr}="${name}" content="${esc(value)}" />`;
    const tags = [
      tag('name', 'description', meta.description),
      tag('property', 'og:type', 'website'),
      tag('property', 'og:site_name', config.site),
      tag('property', 'og:title', meta.title),
      tag('property', 'og:description', meta.description),
      tag('property', 'og:url', url),
      ...(meta.image ? [tag('property', 'og:image', meta.image), tag('name', 'twitter:card', 'summary_large_image')] : []),
      ...(meta.index ? [`<link rel="canonical" href="${esc(url)}" />`] : [tag('name', 'robots', 'noindex')]),
    ].join('\n    ');
    return template
      .replace(/\s*<meta name="description"[^>]*>/i, '')
      .replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${esc(meta.title)}</title>`)
      .replace('</head>', () => `    ${tags}\n  </head>`);
  }

  async function sitemapPaths(): Promise<string[]> {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.paths;
    const paths = config.pages.filter((p) => p.index && !p.route.includes(':')).map((p) => p.route);
    let complete = true;
    for (const page of config.pages.filter((p) => p.index && p.list && p.detail)) {
      const param = /:([^/]+)$/.exec(page.detail!)?.[1] ?? 'id';
      const seen = new Set<string>();
      let limit = `&limit=${options.pageSize}`;
      for (let n = 1; n <= 100 && paths.length < MAX_URLS; n++) {
        let res = await get(`${page.list}?page=${n}${limit}`).catch(() => null);
        // API không nhận limit thì dùng cỡ trang mặc định.
        if (res?.status === 400 && limit) {
          limit = '';
          res = await get(`${page.list}?page=${n}`).catch(() => null);
        }
        if (!res?.body) {
          complete = false;
          break;
        }
        const body = res.body;
        const items = (Array.isArray(body) ? body : row(body)?.items) as unknown[] | undefined;
        const before = seen.size;
        for (const item of items ?? []) {
          const r = row(item);
          const value = r?.[param] ?? r?.slug ?? r?.id;
          if (value !== undefined && value !== null && !seen.has(String(value))) {
            seen.add(String(value));
            paths.push(page.route.replace(/:[^/]+$/, encodeURIComponent(String(value))));
          }
        }
        const total = Number(row(body)?.total ?? NaN);
        if (seen.size === before || Array.isArray(body) || seen.size >= total) break;
      }
    }
    if (complete) cache = { at: Date.now(), paths };
    return paths;
  }

  /** Chặn trang riêng tư; không chặn tiền tố đang chứa trang công khai, không chặn /api (Google cần để hiện trang). */
  function robots(base: string): string {
    const open = config.pages.filter((p) => p.index).map((p) => p.route);
    const closed = config.pages
      .filter((p) => !p.index && p.route !== '*')
      .map((p) => p.route.split('/:')[0]!)
      .filter((p) => p && p !== '/' && !open.some((o) => o === p || o.startsWith(`${p}/`)));
    const roots = [...new Set(closed)].filter((p, _, all) => !all.some((q) => p.startsWith(`${q}/`)));
    return ['User-agent: *', ...roots.map((p) => `Disallow: ${p}`), ...(roots.length ? [] : ['Disallow:']), `Sitemap: ${base}/sitemap.xml`, ''].join('\n');
  }

  return (req: Req, res: ServerResponse, next: () => void): void => {
    const url = new URL(req.originalUrl ?? req.url ?? '/', 'http://x');
    const what = req.method === 'GET' || req.method === 'HEAD' ? /^\/api\/seo\/(meta|page|robots\.txt|sitemap\.xml)$/.exec(url.pathname)?.[1] : undefined;
    if (!what) return next();
    const send = (type: string, body: string, status = 200) => {
      res.statusCode = status;
      res.setHeader('Content-Type', `${type}; charset=utf-8`);
      res.setHeader('Cache-Control', 'no-cache');
      res.end(body);
    };
    const base = baseOf(req);
    const run = async () => {
      if (what === 'robots.txt') return send('text/plain', robots(base));
      if (what === 'sitemap.xml') {
        const urls = (await sitemapPaths()).map((p) => `  <url><loc>${esc(`${base}${p}`)}</loc></url>`).join('\n');
        return send('application/xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
      }
      const asked = what === 'page' ? String(req.headers['x-page-path'] ?? '/') : (url.searchParams.get('path') ?? '/');
      const path = new URL(asked, 'http://x').pathname.replace(/(?<=.)\/+$/, '');
      const meta = await metaOf(path, base);
      if (what === 'meta') return send('application/json', JSON.stringify(meta));
      const template = options.template();
      if (!template) return send('text/plain', 'Not found', 404);
      return send('text/html', html(template, meta, `${base}${path}`));
    };
    run().catch(() => send('text/plain', 'Lỗi SEO', 503));
  };
}

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AGENT } from './photos';

/** Tải một ảnh; null khi lỗi (mất mạng, 404). */
export type FetchImage = (url: string) => Promise<Buffer | null>;

/** Chỉ ảnh của bộ ảnh taste (picsum.photos/id/<id>/<rộng>/<cao>, ảnh Unsplash): không tải link lạ có trong mockup. */
const PICSUM = /https:\/\/picsum\.photos\/id\/(\d{1,5})\/(\d{2,4})\/(\d{2,4})/g;
const UNSPLASH = /https:\/\/images\.unsplash\.com\/photo-([\w-]+)(?:\?[^"'\s)<>]*)?/g;
/** Ảnh tìm theo từ khóa (S2-125, photos.ts). */
const STOCK = /https:\/\/(?:cdn\.stocksnap\.io\/img-thumbs\/960w|images\.rawpixel\.com\/\w+|(?:thumb|upload)\.wikimedia\.org\/wikipedia\/commons)\/[\w+=%.,!~*/-]+\.jpe?g/gi;
const MAX_IMAGES = 80;

/** Tên file theo mã ảnh và kích thước xin trong URL. */
const unsplashFile = (id: string, url: string) => {
  const q = new URL(url.replaceAll('&amp;', '&')).searchParams;
  const size = [q.get('w'), q.get('h')].filter((x) => x && /^\d{1,4}$/.test(x)).join('x');
  return `u${id}${size ? `-${size}` : ''}.jpg`;
};

/** Tải ảnh qua fetch có sẵn của Node, tối đa 20 giây mỗi ảnh. */
export const fetchImageDefault: FetchImage = async (url) => {
  try {
    // Wikimedia từ chối tải ảnh nếu không khai báo trình gọi.
    const r = await fetch(url, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(20_000), redirect: 'follow' });
    if (!r.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) return null;
    return Buffer.from(await r.arrayBuffer());
  } catch {
    return null;
  }
};

/**
 * Ảnh trong mockup đã duyệt tải về `frontend/public/images/` (S2-81, người dùng chốt: web chạy offline như thiết kế
 * chuyên nghiệp). README ghi bảng đổi URL → đường dẫn `/images/...` cho trang và dữ liệu mẫu, kèm nguồn và giấy phép.
 * Ảnh đã có thì không tải lại; ảnh lỗi thì bỏ qua (trang dùng link gốc), không chặn build.
 */
export async function fetchMockupImages(khung: string, fetchImage: FetchImage = fetchImageDefault): Promise<{ saved: string[]; downloaded: number; failed: number }> {
  const dir = join(khung, 'docs', 'mockups');
  if (!existsSync(dir)) return { saved: [], downloaded: 0, failed: 0 };
  const urls = new Map<string, string>();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.html')).sort()) {
    const html = readFileSync(join(dir, f), 'utf8');
    for (const m of html.matchAll(PICSUM)) urls.set(m[0], `p${m[1]}-${m[2]}x${m[3]}.jpg`);
    for (const m of html.matchAll(UNSPLASH)) urls.set(m[0], unsplashFile(m[1]!, m[0]));
    for (const m of html.matchAll(STOCK)) urls.set(m[0], `s-${createHash('sha256').update(m[0]).digest('hex').slice(0, 12)}.jpg`);
  }
  if (!urls.size) return { saved: [], downloaded: 0, failed: 0 };
  const out = join(khung, 'frontend', 'public', 'images');
  mkdirSync(out, { recursive: true });
  const rows: [string, string][] = [];
  let failed = 0;
  let downloaded = 0;
  for (const [url, file] of [...urls].slice(0, MAX_IMAGES)) {
    if (!existsSync(join(out, file))) {
      const buf = await fetchImage(url.replaceAll('&amp;', '&'));
      if (!buf) {
        failed++;
        continue;
      }
      writeFileSync(join(out, file), buf);
      downloaded++;
    }
    rows.push([url, `/images/${file}`]);
  }
  rows.sort((a, b) => a[1].localeCompare(b[1]));
  writeFileSync(
    join(out, 'README.md'),
    [
      '# Ảnh của giao diện (DO AIPSO TẢI)',
      '',
      'Ảnh trong trang mẫu đã duyệt (`docs/mockups/`) tải sẵn về đây để web chạy không cần mạng. Trang và dữ liệu mẫu (seed)',
      'dùng đường dẫn `/images/...` ở cột phải thay cho link gốc. Nguồn: StockSnap, rawpixel, Wikimedia Commons (giấy phép CC0) hoặc Unsplash, trực tiếp hay qua Lorem Picsum theo',
      'giấy phép Unsplash (https://unsplash.com/license): dùng miễn phí, kể cả thương mại; thông tin tác giả ở',
      '`https://picsum.photos/id/<số>/info` hoặc trang ảnh trên unsplash.com.',
      '',
      '| Link gốc trong mockup | Đường dẫn trong web |',
      '|---|---|',
      ...rows.map(([u, p]) => `| ${u} | ${p} |`),
      ...(failed ? ['', `Chưa tải được ${failed} ảnh (mạng): trang dùng link gốc cho các ảnh đó.`] : []),
      '',
    ].join('\n'),
  );
  return { saved: rows.map(([, p]) => p), downloaded, failed };
}

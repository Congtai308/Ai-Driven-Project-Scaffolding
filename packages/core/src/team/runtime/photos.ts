import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Ảnh trong mockup theo từ khóa (S2-125): AI ghi chỗ giữ ảnh `https://photo.aipso/<từ-khóa>/<rộng>x<cao>[/số]`, code đổi
 * thành ảnh chụp thật giấy phép CC0 tìm trên Openverse (StockSnap, rawpixel), hết lượt hoặc không có thì Wikimedia
 * Commons. Cả hai không cần key; Openverse giới hạn ít lượt mỗi ngày. Chỉ từ khóa được gửi đi. Kết quả nhớ ở
 * `photos.json` để vẽ lại vẫn ra đúng ảnh cũ.
 */
export type PhotoSearch = (query: string) => Promise<string[]>;

export const AGENT = 'image-search-client/1.0 (desktop app; low volume)';

const SLOT = /https:\/\/photo\.aipso\/([a-z0-9-]{2,60})\/\d{2,4}x\d{2,4}(?:\/(\d{1,2}))?/gi;
const TRUSTED = /^https:\/\/(cdn\.stocksnap\.io\/img-thumbs\/960w\/[\w-]+\.jpg|images\.rawpixel\.com\/[\w]+\/[\w+=%.-]+\.jpg)$/;
const NOT_PHOTO = /illustration|clip ?art|vector|\bpng\b|vintage|archive|identifier/i;
/** Nền màu dịu khi không tìm được ảnh: không dấu nháy, khoảng trắng, ngoặc để đặt được trong src lẫn url(). */
const BLANK = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3" preserveAspectRatio="xMidYMid slice"><rect width="4" height="3" fill="#d8dde3"/></svg>')}`;

interface Result { url?: string; title?: string; width?: number; height?: number }

/** Ảnh dùng được trong kết quả Openverse, ảnh ngang xếp trước. */
export function parseResults(body: unknown): string[] {
  const seen = new Set<string>();
  const list = ((body as { results?: Result[] } | null)?.results ?? []).filter((r) => {
    const same = `${r.title}|${r.width}|${r.height}`;
    if (!r.url || !TRUSTED.test(r.url) || NOT_PHOTO.test(r.title ?? '') || seen.has(same)) return false;
    seen.add(same);
    return true;
  });
  const wide = (r: Result) => ((r.width ?? 0) >= (r.height ?? 0) ? 0 : 1);
  return list.sort((a, b) => wide(a) - wide(b)).map((r) => r.url!);
}

interface CommonsPage { index?: number; title?: string; imageinfo?: { thumburl?: string; width?: number; height?: number; mime?: string }[] }

const COMMONS = /^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\/[\w%.,!~*/-]+\.jpe?g$/i;
const NOT_COMMONS = /\bMET\b|painting|engraving|drawing|illustration|\bmap\b|logo|diagram|poster/i;

export function parseCommons(body: unknown): string[] {
  const error = (body as { error?: { info?: string } } | null)?.error;
  if (error) throw new Error(error.info ?? 'Commons lỗi');
  const pages = Object.values((body as { query?: { pages?: Record<string, CommonsPage> } } | null)?.query?.pages ?? {});
  return pages
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap((p) => {
      const i = p.imageinfo?.[0];
      const url = i?.thumburl?.split('?')[0];
      return url && i?.mime === 'image/jpeg' && COMMONS.test(url) && !NOT_COMMONS.test(p.title ?? '') ? [{ url, tall: (i.width ?? 0) < (i.height ?? 0) }] : [];
    })
    .sort((a, b) => Number(a.tall) - Number(b.tall))
    .map((x) => x.url);
}

const getJson = async (url: string): Promise<unknown> => {
  const r = await fetch(url, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r.json();
};

export const retried = (search: PhotoSearch, waits = [1_500, 4_000]): PhotoSearch => async (query) => {
  for (let i = 0; ; i++) {
    try {
      return await search(query);
    } catch (e) {
      if (i >= waits.length) throw e;
      await new Promise((done) => setTimeout(done, waits[i]));
    }
  }
};

export const searchCommons: PhotoSearch = async (query) => {
  const q = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '20',
    gsrsearch: `${query} filetype:bitmap haswbstatement:P275=Q6938433`, prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: '1280',
  });
  return parseCommons(await getJson(`https://commons.wikimedia.org/w/api.php?${q}`));
};

/** Nguồn đầu ra ảnh thì dùng; lỗi hoặc trống thì sang nguồn sau, nguồn cuối lỗi thì lỗi. */
export const firstFound = (...sources: PhotoSearch[]): PhotoSearch => async (query) => {
  for (const [i, search] of sources.entries()) {
    try {
      const urls = await search(query);
      if (urls.length || i === sources.length - 1) return urls;
    } catch (e) {
      if (i === sources.length - 1) throw e;
    }
  }
  return [];
};

export const searchOpenverse: PhotoSearch = async (query) => {
  const q = new URLSearchParams({ q: query, license: 'cc0', source: 'stocksnap,rawpixel', mature: 'false', page_size: '20' });
  return parseResults(await getJson(`https://api.openverse.org/v1/images/?${q}`));
};

export async function fillPhotos(text: string, o: { cacheDir: string; search?: PhotoSearch }): Promise<string> {
  const slots = [...text.matchAll(SLOT)];
  if (!slots.length) return text;
  const file = join(o.cacheDir, 'photos.json');
  let cache: Record<string, string[]> = {};
  try {
    if (existsSync(file)) cache = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string[]>;
  } catch {
    cache = {};
  }
  const search = o.search ?? firstFound(searchOpenverse, retried(searchCommons));
  const found = new Map<string, string[]>();
  for (const key of new Set(slots.map((m) => m[1]!.toLowerCase().replaceAll('-', ' ')))) {
    let urls = cache[key];
    if (!urls) {
      try {
        urls = await search(key);
        // Không ra cả cụm thì thử từng từ, từ cuối trước (thường là tên vật).
        const words = key.split(' ');
        if (words.length > 1) for (const w of words.reverse()) if (!urls.length) urls = await search(w);
        if (urls.length) cache[key] = urls;
      } catch {
        urls = [];
      }
    }
    found.set(key, urls);
  }
  mkdirSync(o.cacheDir, { recursive: true });
  writeFileSync(file, `${JSON.stringify(cache, null, 2)}\n`);
  return text.replace(SLOT, (_, k: string, n?: string) => {
    const urls = found.get(k.toLowerCase().replaceAll('-', ' '))!;
    return urls.length ? urls[(Math.max(1, Number(n ?? 1)) - 1) % urls.length]! : BLANK;
  });
}

import type { AcceptanceTest, Blueprint } from '@aipco/blueprint';

/**
 * Cảnh báo chất lượng (S2-113): kiểm bằng code, chỉ ghi vào báo cáo dự án. Không chặn, không đổi đầu ra của việc nào, nên không
 * làm dự án cũ chạy lại. Không suy ra chắc được thì im.
 */
export interface WarningReaders {
  aipso(rel: string): string | null;
  khung(rel: string): string | null;
}

const data = <T>(r: WarningReaders, rel: string): T | null => {
  try {
    return (JSON.parse(r.aipso(rel) ?? 'null') as { data?: T } | null)?.data ?? null;
  } catch {
    return null;
  }
};
const SHOWN = 10;
const list = (xs: string[]) => `${xs.slice(0, SHOWN).join(', ')}${xs.length > SHOWN ? ` và ${xs.length - SHOWN} mục khác` : ''}`;

/** Test luồng đúng gọi mã không có trong seed. Mỗi file test reset dữ liệu; sau một thao tác ghi thì không kiểm nữa. */
function seedCodes(bp: Blueprint, tests: AcceptanceTest[]): string[] {
  const rows = new Map(bp.seed.records.map((x) => [x.entity.toLowerCase(), x.rows as Record<string, unknown>[]]));
  const missing = (entity: string, field: string, value: unknown) => {
    const all = rows.get(entity.toLowerCase());
    if (!all?.length || typeof value !== 'string' || value.includes('{') || !all.some((x) => field in x)) return false;
    return !all.some((x) => String(x[field]) === value);
  };
  const out: string[] = [];
  const dirty = new Set<string>();
  for (const t of [...tests].sort((a, b) => a.id.localeCompare(b.id))) {
    const file = `${t.scope}/${t.level}`;
    for (const s of t.steps ?? []) {
      if (s.do === 'click' || s.do === 'fill' || s.do === 'select' || s.do === 'press' || s.do === 'upload') dirty.add(file);
      if (s.do !== 'request') continue;
      if (s.method === 'GET') continue;
      if (!dirty.has(file) && t.polarity === 'happy') {
        const path = s.path.split('?')[0]!.split('/');
        const e = bp.endpoints.find((x) => {
          const w = x.path.split('/');
          return x.method === s.method && w.length === path.length && w.every((p, i) => p.startsWith(':') || p === path[i]);
        });
        e?.path.split('/').forEach((p, i, w) => {
          if (!p.startsWith(':')) return;
          const name = (w[i - 1] ?? '').replace(/ies$/, 'y').replace(/s$/, '').replace(/-(\w)/g, (_, c: string) => c);
          if (missing(name, p.slice(1), path[i])) out.push(`${t.id} gọi ${s.path} với ${p.slice(1)} "${path[i]}"`);
        });
        for (const [k, v] of Object.entries((s as { body?: Record<string, unknown> }).body ?? {})) {
          const m = /^(\w+?)(Code|Id)$/.exec(k);
          if (m && missing(m[1]!, m[2]!.toLowerCase(), v)) out.push(`${t.id} gửi ${k} "${String(v)}"`);
        }
      }
      dirty.add(file);
    }
  }
  return out.length ? [`Dữ liệu: ${out.length} chỗ test dùng mã không có trong dữ liệu mẫu nên dễ trượt: ${list(out)}.`] : [];
}

function orphanApis(bp: Blueprint): string[] {
  const used = new Set(bp.pages.flatMap((p) => p.apis ?? []));
  const hidden = /refresh|logout|webhook|callback|\bipn\b|internal/i;
  const orphan = bp.endpoints.filter((e) => e.method !== 'GET' && !used.has(e.id) && !hidden.test(`${e.id} ${e.path}`) && e.requirements.some((x) => x !== 'SEC'));
  return orphan.length ? [`API không có trang nào gọi (người dùng không có nút để làm): ${list(orphan.map((e) => `${e.id} (${e.requirements.join(', ')})`))}.`] : [];
}

interface Mockup {
  name: string;
  layout: string;
  html: string;
}

function mockups(r: WarningReaders, bp: Blueprint): Mockup[] {
  const ui = data<{ chosen?: string | null; pages?: { id: string; name?: string; direction?: string; html: string }[] }>(r, 'design/ui/ui.json');
  const brief = data<{ pages?: { id: string; route?: string }[] }>(r, 'design/ui/brief.json');
  // Chỉ hướng đã chọn; hướng khác chỉ là bản xem thử.
  return (ui?.pages ?? []).filter((p) => !p.direction || p.direction === ui?.chosen).flatMap((p) => {
    const html = r.aipso(`design/ui/${p.html}`);
    const route = brief?.pages?.find((x) => x.id === p.id)?.route;
    return html ? [{ name: p.name || p.id, layout: bp.pages.find((x) => x.route === route)?.layout ?? '', html }] : [];
  });
}

const text = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

function menus(pages: Mockup[]): string[] {
  const out: string[] = [];
  for (const layout of [...new Set(pages.map((p) => p.layout))].filter(Boolean)) {
    const items = pages.filter((p) => p.layout === layout).flatMap((p) => {
      const nav = /<nav\b[^>]*>([\s\S]*?)<\/nav>/i.exec(p.html)?.[1];
      // Bỏ số đếm trên mục menu (giỏ hàng, thông báo).
      const links = nav ? [...nav.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => text(m[1]!).replace(/\s*\(?\d+\)?$/, '')).filter(Boolean) : [];
      return links.length ? [{ name: p.name, key: links.join(' · ') }] : [];
    });
    const count = new Map<string, number>();
    for (const x of items) count.set(x.key, (count.get(x.key) ?? 0) + 1);
    const [main, n] = [...count].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    if (n < 2) continue;
    const odd = items.filter((x) => x.key !== main).map((x) => x.name);
    if (odd.length) out.push(`Menu: ${odd.length} trang mẫu có menu khác các trang cùng loại (${main}): ${list(odd)}.`);
  }
  return out;
}

function money(pages: Mockup[]): string[] {
  const found = ([['₫', /\d\s?₫/], ['đ', /\d\s?đ(?![\p{L}])/u], ['VND', /\d\s?VN[DĐ]\b/]] as const).filter(([, re]) => pages.some((p) => re.test(text(p.html))));
  return found.length > 1 ? [`Ký hiệu tiền: các trang mẫu dùng lẫn ${found.map(([k]) => k).join(', ')}.`] : [];
}

function statusColors(r: WarningReaders, pages: Mockup[]): string[] {
  const labels = new Set((data<{ states?: { states: string[] }[] }>(r, 'spec/domain.json')?.states ?? []).flatMap((x) => x.states));
  const seen = new Map<string, Set<string>>();
  for (const p of pages)
    for (const m of p.html.matchAll(/<(span|em|b|strong|div|small|td)\b[^>]*\bclass="([^"]*)"[^>]*>\s*([^<]{1,40}?)\s*<\/\1>/g)) {
      if (!labels.has(m[3]!)) continue;
      (seen.get(m[3]!) ?? seen.set(m[3]!, new Set()).get(m[3]!)!).add(m[2]!.split(/\s+/).sort().join(' '));
    }
  const odd = [...seen].filter(([, c]) => c.size > 1).map(([k]) => `"${k}"`);
  return odd.length ? [`Màu trạng thái: cùng một trạng thái được vẽ nhiều kiểu giữa các trang mẫu: ${list(odd)}.`] : [];
}

/** Màu đổi chung sau khi vẽ (skin.css) mà DESIGN.md của khung chưa ghi: cần xem lại ở M11 và duyệt lại. */
function newColors(r: WarningReaders): string[] {
  const chosen = data<{ chosen?: string | null }>(r, 'design/ui/ui.json')?.chosen;
  const skin = chosen ? r.aipso(`design/ui/mockups/${chosen}/skin.css`) : null;
  const design = r.khung('docs/DESIGN.md')?.toLowerCase();
  if (!skin || !design) return [];
  const shared = r.aipso(`design/ui/mockups/${chosen}/shared.css`)?.toLowerCase() ?? '';
  const added = [...new Set((skin.match(/#[0-9a-f]{6}\b/gi) ?? []).map((c) => c.toLowerCase()))].filter((c) => !design.includes(c) && !shared.includes(c));
  return added.length ? [`Màu chung sửa sau ở M11 chưa có trong docs/DESIGN.md: ${list(added)}. Build làm theo skin.css; xem lại các trang ở M11 xem đúng ý chưa.`] : [];
}

export function qualityWarnings(r: WarningReaders, bp: Blueprint | null, tests: AcceptanceTest[]): string[] {
  if (!bp?.endpoints || !bp.seed || !bp.pages) return [];
  const pages = mockups(r, bp);
  // Cảnh báo không được làm hỏng báo cáo: dữ liệu cũ thiếu trường thì bỏ riêng mục đó.
  const checks = [() => seedCodes(bp, tests), () => orphanApis(bp), () => menus(pages), () => money(pages), () => statusColors(r, pages), () => newColors(r)];
  return checks.flatMap((c) => {
    try {
      return c();
    } catch {
      return [];
    }
  });
}

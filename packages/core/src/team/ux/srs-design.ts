/**
 * "Theo giao diện trong SRS" (S2-134): code đọc bảng màu và nguyên văn mục Giao diện của tài liệu yêu cầu, rồi gom màu
 * trong mockup về biến CSS trong một khối riêng. Đổi màu ở M11 chỉ viết lại khối đó, không vẽ lại, không gọi AI.
 */
import { SRS_COLOR_KEYS, type SrsColorKey, type SrsColors, type SrsDesign } from '@aipco/contracts';
import type { Source, SourceBlock } from '../sources/index';

export const SRS_VARS: Record<SrsColorKey, string> = {
  ground: '--srs-ground', surface: '--srs-surface', text: '--srs-text', muted: '--srs-muted',
  accent: '--srs-accent', accentInk: '--srs-accent-ink', highlight: '--srs-highlight',
};

/** Phần mô tả giao diện gửi kèm mỗi lời vẽ: chặn trần để một SRS dài không đội token mọi trang. */
export const SRS_GUIDE_MAX = 8000;

const COLOR_LABELS: Record<string, SrsColorKey> = {
  'màu nền': 'ground', 'màu mặt thẻ': 'surface', 'màu chữ': 'text', 'màu chữ phụ': 'muted',
  'màu thương hiệu': 'accent', 'màu chữ trên thương hiệu': 'accentInk', 'màu nhấn': 'highlight',
};

const norm = (s: string) => s.normalize('NFC').replace(/[*_`]/g, '').trim().toLowerCase();

/** "#abc", "`#AABBCC`" → "#aabbcc"; không phải mã màu thì null. */
function hexOf(v: string): string | null {
  const m = /#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i.exec(v);
  if (!m) return null;
  const h = m[1]!.toLowerCase();
  return `#${h.length === 3 ? [...h].map((c) => c + c).join('') : h}`;
}

const inkOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? '#111111' : '#ffffff';
};

/** Hai ô đầu của một dòng: ô bảng (docx, md) hoặc "Nhãn: giá trị". */
function pair(b: SourceBlock): [string, string] | null {
  const cells = b.cells ?? (b.text.includes('|') ? b.text.split('|').map((c) => c.trim()).filter(Boolean) : null);
  if (cells) return cells.length >= 2 ? [norm(cells[0]!), cells[1]!] : null;
  const at = b.text.indexOf(':');
  return at > 0 ? [norm(b.text.slice(0, at).replace(/^[-•+]\s*/, '')), b.text.slice(at + 1).trim()] : null;
}

/** Các khối thuộc mục có đề mục chứa "giao diện", tới đề mục cùng cấp hoặc cao hơn. */
function sections(blocks: SourceBlock[]): SourceBlock[][] {
  const out: SourceBlock[][] = [];
  for (let i = 0; i < blocks.length; i++) {
    const h = blocks[i]!;
    if (!h.heading || !norm(h.text).includes('giao diện')) continue;
    const end = blocks.findIndex((b, j) => j > i && !!b.heading && b.heading <= h.heading!);
    out.push(blocks.slice(i, end < 0 ? undefined : end));
  }
  return out;
}

/** Mục Giao diện đầu tiên có đủ màu nền, màu chữ và màu thương hiệu. Không có thì null. */
export function parseSrsDesign(sources: Source[]): SrsDesign | null {
  for (const s of sources) {
    for (const section of sections(s.blocks)) {
      const colors: Partial<SrsColors> = {};
      let font = '';
      let radius: number | null = null;
      for (const b of section) {
        const p = pair(b);
        if (!p) continue;
        const [label, value] = p;
        const key = COLOR_LABELS[label];
        const hex = hexOf(value);
        if (key && hex) colors[key] ??= hex;
        else if (label === 'phông tiêu đề') font ||= value.replace(/[*_`"]/g, '').trim();
        else if (label === 'bo góc') radius ??= /\d+/.test(value) ? Math.min(32, Number(/\d+/.exec(value)![0])) : null;
      }
      const { ground, text, accent } = colors;
      if (!ground || !text || !accent) continue;
      const guide = section.map((b) => (b.heading ? `${'#'.repeat(b.heading)} ${b.text}` : b.cells ? b.cells.join(' | ') : b.text)).join('\n');
      return {
        colors: { ground, text, accent, surface: colors.surface ?? ground, muted: colors.muted ?? text, accentInk: colors.accentInk ?? inkOn(accent), highlight: colors.highlight ?? accent },
        font: font || 'Be Vietnam Pro',
        radius: radius ?? 8,
        guide: guide.length > SRS_GUIDE_MAX ? `${guide.slice(0, SRS_GUIDE_MAX)}…` : guide,
      };
    }
  }
  return null;
}

const BLOCK = /\n?<style id="srs-colors">[\s\S]*?<\/style>/g;
const CSS_BLOCK = /\n?\/\* srs-colors \*\/[\s\S]*?\/\* \/srs-colors \*\//g;

/** Màu dùng được để thay: một mã chỉ thuộc đúng một vai (trắng vừa là mặt thẻ vừa là chữ trên nút thì để nguyên). */
function owners(base: SrsColors): Map<string, SrsColorKey> {
  const seen = new Map<string, SrsColorKey | null>();
  for (const k of SRS_COLOR_KEYS) seen.set(base[k], seen.has(base[k]) ? null : k);
  return new Map([...seen].filter((x): x is [string, SrsColorKey] => x[1] !== null));
}

function toVars(css: string, map: Map<string, SrsColorKey>): string {
  return css.replace(/#[0-9a-f]{6}(?![0-9a-f])/gi, (h) => {
    const k = map.get(h.toLowerCase());
    return k ? `var(${SRS_VARS[k]})` : h;
  });
}

const rootRule = (base: SrsColors, over: Partial<SrsColors>) => `:root{${SRS_COLOR_KEYS.map((k) => `${SRS_VARS[k]}:${over[k] ?? base[k]}`).join(';')}}`;

/** Thay mã màu trong CSS bằng biến và viết khối định nghĩa biến theo màu đang chọn. Chạy lại cho cùng kết quả. */
export function colorize(source: string, base: SrsColors, over: Partial<SrsColors> = {}, type: 'html' | 'css' = 'html'): string {
  const map = owners(base);
  if (type === 'css') return `${toVars(source.replace(CSS_BLOCK, ''), map)}\n/* srs-colors */${rootRule(base, over)}/* /srs-colors */`;
  const html = source
    .replace(BLOCK, '')
    .replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/gi, (_, a: string, css: string, z: string) => `${a}${toVars(css, map)}${z}`)
    .replace(/(\sstyle=")([^"]*)(")/gi, (_, a: string, css: string, z: string) => `${a}${toVars(css, map)}${z}`);
  // SVG viết màu ở thuộc tính fill/stroke: đè bằng bộ chọn thuộc tính, không sửa thẻ.
  const svg = [...map].flatMap(([hex, k]) => ['fill', 'stroke'].map((a) => `[${a}="${hex}" i]{${a}:var(${SRS_VARS[k]})}`)).join('');
  const block = `<style id="srs-colors">${rootRule(base, over)}${svg}</style>`;
  return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${block}</head>`) : `${html}${block}`;
}

/**
 * Dạng không phụ thuộc màu đang chọn (bỏ khối, biến trở lại mã gốc): dùng làm khóa để đổi màu không làm vẽ lại.
 * Bản chưa gom và bản đã gom màu cho cùng một dạng.
 */
export function canonColors(source: string, base: SrsColors, type: 'html' | 'css' = 'html'): string {
  let out = colorize(source, base, {}, type).replace(BLOCK, '').replace(CSS_BLOCK, '');
  for (const k of SRS_COLOR_KEYS) out = out.split(`var(${SRS_VARS[k]})`).join(base[k]);
  return out;
}

/** Nội dung input/ui-colors.json: chỉ giữ đúng vai màu và mã "#rrggbb". */
export function pickColors(raw: unknown): Partial<SrsColors> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(SRS_COLOR_KEYS.flatMap((k) => (typeof o[k] === 'string' && /^#[0-9a-f]{6}$/i.test(o[k]) ? [[k, (o[k] as string).toLowerCase()]] : [])));
}

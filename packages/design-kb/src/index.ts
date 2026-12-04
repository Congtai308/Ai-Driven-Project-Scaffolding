// Tra cứu dữ liệu ui-ux-pro-max (MIT, © 2024 Next Level Builder) bằng TypeScript, không cần Python (FR-70, NFR-16).
// Chuyển từ scripts/core.py bản 2.15.0: chuẩn hóa từ đồng nghĩa, BM25 (k1 1.5, b 0.75), ngưỡng theo loại, viết lại truy vấn
// theo loại, lọc phong cách đang dùng, khớp đúng tên phong cách. Chỉ 5 loại AIPSO dùng; kiểm bằng ca kiểm relevance gốc.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export type KbDomain = 'style' | 'color' | 'typography' | 'ux' | 'product';
export type KbRow = Record<string, string>;
export type UiStyle = 'ban-hang' | 'doanh-nghiep' | 'am-cung' | 'toi-gian';

const CONFIG: Record<KbDomain, { file: string; search: string[]; output: string[] }> = {
  style: {
    file: 'styles.csv',
    search: ['Style ID', 'Style Category', 'Aliases', 'Keywords', 'Best For', 'Type', 'AI Prompt Keywords'],
    output: ['Style ID', 'Style Category', 'Aliases', 'Status', 'Parent Style ID', 'Preferred Mode', 'Type', 'Keywords', 'Primary Colors', 'Effects & Animation', 'Best For', 'Light Mode ✓', 'Dark Mode ✓', 'Performance', 'Accessibility', 'Framework Compatibility', 'Complexity', 'AI Prompt Keywords', 'CSS/Technical Keywords', 'Implementation Checklist', 'Design System Variables'],
  },
  color: {
    file: 'colors.csv',
    search: ['Product Type', 'Notes'],
    output: ['Product Type', 'Primary', 'On Primary', 'Secondary', 'On Secondary', 'Accent', 'On Accent', 'Background', 'Foreground', 'Card', 'Card Foreground', 'Muted', 'Muted Foreground', 'Border', 'Destructive', 'On Destructive', 'Ring', 'Notes'],
  },
  product: {
    file: 'products.csv',
    search: ['Product Type', 'Keywords', 'Primary Style Recommendation', 'Key Considerations'],
    output: ['Product Type', 'Keywords', 'Primary Style Recommendation', 'Secondary Styles', 'Landing Page Pattern', 'Dashboard Style (if applicable)', 'Color Palette Focus'],
  },
  ux: {
    file: 'ux-guidelines.csv',
    search: ['Category', 'Issue', 'Description', 'Platform'],
    output: ['Category', 'Issue', 'Platform', 'Description', 'Do', "Don't", 'Code Example Good', 'Code Example Bad', 'Severity'],
  },
  typography: {
    file: 'typography.csv',
    search: ['Font Pairing Name', 'Category', 'Mood/Style Keywords', 'Best For', 'Heading Font', 'Body Font'],
    output: ['Font Pairing Name', 'Category', 'Heading Font', 'Body Font', 'Mood/Style Keywords', 'Best For', 'Google Fonts URL', 'CSS Import', 'Tailwind Config', 'Notes'],
  },
};

const MIN_SCORE: Record<KbDomain, number> = { style: 4.3, product: 6.0, color: 0, ux: 0, typography: 0 };

const REWRITES: Partial<Record<KbDomain, Record<string, string | null>>> = {
  color: Object.fromEntries(['color', 'palette', 'hex', 'rgb', 'token', 'semantic', 'destructive', 'muted', 'foreground'].map((t) => [t, null])),
  style: { css: null, implementation: null, variable: null, checklist: null, tailwind: null },
  ux: { ux: 'accessibility', usability: 'accessibility', wcag: 'accessibility' },
};

const STOPWORDS = new Set(['to', 'in', 'on', 'at', 'is', 'of', 'by', 'or', 'an', 'if', 'no', 'so', 'do', 'be', 'we', 'it', 'as', 'the', 'and', 'for', 'are', 'was']);
const SYNONYMS: Record<string, string> = {
  'q&a': 'question answer', 'e-commerce': 'ecommerce', 'dark-mode': 'dark', darkmode: 'dark', 'light-mode': 'light', lightmode: 'light',
  a11y: 'accessibility', nav: 'navigation', 'sign-up': 'signup', 'log-in': 'login', colour: 'color', colours: 'colors',
  customisation: 'customization', organisation: 'organization', behaviour: 'behavior', 'ux/ui': 'ux ui',
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const W = '\\p{L}\\p{N}_';
const SYNONYM_PATTERNS = Object.entries(SYNONYMS)
  .sort((a, b) => b[0].length - a[0].length)
  .map(([v, c]) => [new RegExp(`(?<![${W}])${esc(v)}(?![${W}])`, 'giu'), c] as const);

export function normalize(text: string): string {
  let s = String(text);
  for (const [re, c] of SYNONYM_PATTERNS) s = s.replace(re, c);
  return s;
}

export function tokenize(text: string): string[] {
  return normalize(String(text).toLowerCase())
    .replace(new RegExp(`[^${W}\\s]`, 'gu'), ' ')
    .split(/\s+/)
    .filter((w) => [...w].length >= 2 && !STOPWORDS.has(w));
}

/** BM25 như bản Python: idf = log((N − df + 0,5)/(df + 0,5) + 1). */
class Bm25 {
  private tf: Map<string, number>[] = [];
  private len: number[] = [];
  private avgdl = 1;
  readonly idf = new Map<string, number>();
  constructor(docs: string[], private k1 = 1.5, private b = 0.75) {
    const df = new Map<string, number>();
    for (const d of docs) {
      const toks = tokenize(d);
      this.len.push(toks.length);
      const tf = new Map<string, number>();
      for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
      this.tf.push(tf);
      for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    }
    const n = docs.length;
    this.avgdl = n ? this.len.reduce((a, x) => a + x, 0) / n || 1 : 1;
    for (const [t, f] of df) this.idf.set(t, Math.log((n - f + 0.5) / (f + 0.5) + 1));
  }
  score(query: string): { idx: number; score: number }[] {
    const q = tokenize(query);
    return this.tf
      .map((tf, idx) => {
        let s = 0;
        for (const t of q) {
          const idf = this.idf.get(t);
          if (idf === undefined) continue;
          const f = tf.get(t) ?? 0;
          s += (idf * (f * (this.k1 + 1))) / (f + this.k1 * (1 - this.b + (this.b * this.len[idx]!) / this.avgdl));
        }
        return { idx, score: s };
      })
      .sort((a, b) => b.score - a.score);
  }
}

/** CSV theo RFC 4180 (trường có ngoặc kép, dấu phẩy, xuống dòng) như csv.DictReader. */
export function parseCsv(text: string): KbRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (q) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => !(r.length === 1 && r[0] === ''));
  return body.map((r) => Object.fromEntries(head!.map((h, i) => [h, r[i] ?? ''])));
}

export interface Kb {
  rows: Record<KbDomain, KbRow[]>;
  index: Partial<Record<KbDomain, { data: KbRow[]; bm: Bm25 }>>;
}

export function loadKb(dataDir: string): Kb {
  const rows = Object.fromEntries((Object.keys(CONFIG) as KbDomain[]).map((d) => [d, parseCsv(readFileSync(join(dataDir, CONFIG[d].file), 'utf8'))])) as Record<KbDomain, KbRow[]>;
  return { rows, index: {} };
}

function indexOf(kb: Kb, d: KbDomain) {
  const hit = kb.index[d];
  if (hit) return hit;
  const data = d === 'style' ? kb.rows.style.filter((r) => (r.Status || 'active') === 'active') : kb.rows[d];
  const made = { data, bm: new Bm25(data.map((r) => CONFIG[d].search.map((c) => r[c] ?? '').join(' '))) };
  kb.index[d] = made;
  return made;
}

const project = (r: KbRow, cols: string[]) => Object.fromEntries(cols.filter((c) => c in r).map((c) => [c, r[c]!]));
const identities = (r: KbRow) => ['Style ID', 'Style Category', 'Aliases'].flatMap((f) => (f === 'Aliases' ? (r[f] ?? '').split('|') : [r[f] ?? ''])).map((x) => x.trim()).filter(Boolean);
const words = (s: string) => new Set(normalize(s).match(/[\p{L}\p{N}_]+/gu) ?? []);

/** Khớp đúng tên phong cách (Style ID, tên, bí danh) hoặc tên nằm trọn trong truy vấn; như _style_identity. */
function styleIdentity(rows: KbRow[], query: string): KbRow | null {
  const folded = query.trim().toLowerCase();
  const qt = words(folded);
  const generic = new Set(['app', 'design', 'interface', 'style', 'system', 'ui']);
  const cands: { k: [number, number, number]; row: KbRow }[] = [];
  for (const r of rows) {
    const ids = identities(r);
    if (ids.some((i) => i.toLowerCase() === folded)) return r;
    for (const id of ids) {
      const it = words(id.toLowerCase());
      if (it.size && [...it].every((t) => qt.has(t)) && [...it].some((t) => [...t].length >= 4)) {
        cands.push({ k: [[...it].filter((t) => !generic.has(t)).length, it.size, id.length], row: r });
      }
    }
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.k[0] - a.k[0] || b.k[1] - a.k[1]);
  const best = cands[0]!.k;
  const same = new Map(cands.filter((c) => c.k[0] === best[0] && c.k[1] === best[1] && c.k[2] === best[2]).map((c) => [c.row['Style ID'] ?? '', c.row]));
  return same.size === 1 ? [...same.values()][0]! : null;
}

/** Phong cách cũ (deprecated) trỏ về phong cách cha hoặc thay thế cùng loại. */
function styleDestination(rows: KbRow[], m: KbRow | null): KbRow | null {
  if (!m || (m.Status || 'active') !== 'deprecated') return m;
  const parent = (m['Parent Style ID'] ?? '').trim();
  if (parent) return rows.find((r) => r['Style ID'] === parent) ?? null;
  const rid = (m['Replacement ID'] ?? '').trim();
  if ((m['Replacement Domain'] ?? '').trim() === 'style' && rid) return rows.find((r) => r['Style ID'] === rid) ?? null;
  return null;
}

/** Từ khóa định tuyến theo loại, dùng cho viết lại truy vấn (như _domain_keywords, chỉ 3 loại có luật viết lại). */
const ROUTING: Partial<Record<KbDomain, string[]>> = {
  color: ['color', 'palette', 'hex', 'rgb', 'token', 'semantic', 'accent', 'destructive', 'muted', 'foreground'],
  style: ['style', 'design', 'ui', 'minimalism', 'glassmorphism', 'neumorphism', 'brutalism', 'dark mode', 'flat', 'aurora', 'css', 'implementation', 'variable', 'checklist', 'tailwind'],
  ux: ['ux', 'usability', 'accessibility', 'wcag', 'touch', 'scroll', 'animation', 'keyboard', 'navigation', 'mobile'],
};
const containsPhrase = (text: string, phrase: string) => (/[\p{L}\p{N}_]/u.test(phrase) ? new RegExp(`(?<![${W}])${esc(phrase)}(?![${W}])`, 'u').test(text) : text.includes(phrase));

function rewrite(query: string, d: KbDomain, bm: Bm25): string {
  const kws = ROUTING[d];
  if (!kws) return query;
  const n = normalize(query.toLowerCase());
  const extra = new Set<string>();
  for (const k of kws) {
    if (!containsPhrase(n, k)) continue;
    if (tokenize(k).some((t) => bm.idf.has(t))) continue;
    const r = REWRITES[d]?.[k];
    if (r) extra.add(r);
  }
  return extra.size ? `${query} ${[...extra].sort().join(' ')}` : query;
}

/** Tìm trong một loại; trả tối đa `max` dòng (cột đầu ra như bản gốc). Không đủ tin cậy thì trả rỗng. */
export function search(kb: Kb, query: string, domain: KbDomain, max = 3): KbRow[] {
  const cfg = CONFIG[domain];
  if (domain === 'style') {
    const exact = styleDestination(kb.rows.style, styleIdentity(kb.rows.style, query));
    if (exact) return [project(exact, cfg.output)];
  }
  const { data, bm } = indexOf(kb, domain);
  const q = rewrite(query, domain, bm);
  const ranked = bm.score(q);
  const top = ranked[0]?.score ?? 0;
  const qt = new Set(tokenize(q));
  const coverage = qt.size ? [...qt].filter((t) => bm.idf.has(t)).length / qt.size : 0;
  if (top <= MIN_SCORE[domain] || coverage < 0) return [];
  return ranked.slice(0, max).filter((r) => r.score > 0).map((r) => project(data[r.idx]!, cfg.output));
}

const STYLE_WORDS: Record<UiStyle, string> = {
  'ban-hang': 'ecommerce retail shop',
  'doanh-nghiep': 'corporate b2b professional',
  'am-cung': 'warm cozy cafe hospitality',
  'toi-gian': 'minimal clean',
};

export interface Recommendation {
  styles: KbRow[];
  palettes: KbRow[];
  fonts: KbRow[];
  ux: KbRow[];
}

/** Gợi ý theo phong cách người dùng chọn ở M1 và từ khóa tiếng Anh (AI đưa từ loại hệ thống). */
export function recommend(kb: Kb, o: { systemType: string; uiStyle: UiStyle; keywords?: string[] }): Recommendation {
  const q = [STYLE_WORDS[o.uiStyle], ...(o.keywords ?? [])].join(' ');
  const product = search(kb, q, 'product', 1)[0];
  const styleQ = [q, product?.['Primary Style Recommendation'] ?? ''].join(' ');
  return {
    styles: search(kb, styleQ, 'style', 3),
    palettes: search(kb, q, 'color', 2),
    fonts: search(kb, `${q} ${product?.['Color Palette Focus'] ?? ''}`, 'typography', 2),
    ux: search(kb, `${q} mobile accessibility touch`, 'ux', 5),
  };
}

const cut = (s: string | undefined, n = 160) => (s && s.length > n ? `${s.slice(0, n)}…` : (s ?? ''));

/** Bản tóm tắt gọn để đưa vào prompt (thay cho nguyên văn skill ~4k token). */
export function kbBrief(r: Recommendation): string {
  return [
    'Tra cứu ui-ux-pro-max (AIPSO chạy sẵn):',
    ...r.styles.map((s) => `- Phong cách: ${s['Style Category']} — ${cut(s.Keywords)}; hợp với: ${cut(s['Best For'], 100)}`),
    ...r.palettes.map((c) => `- Bảng màu (${c['Product Type']}): primary ${c.Primary}, secondary ${c.Secondary}, accent ${c.Accent}, nền ${c.Background}, chữ ${c.Foreground}, viền ${c.Border}. ${cut(c.Notes, 100)}`),
    ...r.fonts.map((f) => `- Cặp font: ${f['Font Pairing Name']} (tiêu đề ${f['Heading Font']}, nội dung ${f['Body Font']}) — ${cut(f['Mood/Style Keywords'], 100)}`),
    ...r.ux.map((u) => `- UX ${u.Category}: ${u.Issue}. Nên: ${cut(u.Do, 120)}. Tránh: ${cut(u["Don't"], 100)}`),
  ].join('\n');
}

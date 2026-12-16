import { extname } from 'node:path';
import { inflateRawSync } from 'node:zlib';

/** Một khối văn bản của tài liệu gốc, kèm vị trí để dẫn nguồn (UC-20). */
export interface SourceBlock {
  /** "đoạn 12", "bảng 1, dòng 3", "trang 4, dòng 7", "dòng 40". */
  loc: string;
  /** Đường đề mục chứa khối: "Yêu cầu chức năng > Thanh toán". */
  section: string;
  /** Có khi khối là đề mục (cấp 1, 2, …). */
  heading?: number;
  /** Có khi khối là một hàng bảng: số bảng (hàng đầu tiên của bảng là hàng tiêu đề) và các ô. */
  table?: number;
  cells?: string[];
  text: string;
}

export interface Source {
  name: string;
  blocks: SourceBlock[];
  /** Bản văn bản có đánh dấu vị trí, ghi vào .aipso/input/sources/ và đưa cho Agent Trích xuất. */
  text: string;
  /** Không đọc được (PDF ảnh chụp, .doc cũ, file hỏng): lời nhắn cho người dùng. */
  problem?: string;
}

/** Đánh dấu vị trí trong văn bản: ⟦đoạn 12⟧. Agent Trích xuất dẫn nguồn bằng đúng chuỗi trong dấu này. */
export const mark = (loc: string) => `⟦${loc}⟧`;

/* ------------------------------------------------------------ zip (đọc .docx, không cần thư viện) */
function zipEntry(buf: Buffer, wanted: string): Buffer | null {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('không phải file zip');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('mục lục zip hỏng');
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    if (name === wanted) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return inflateRawSync(data);
      throw new Error(`kiểu nén zip ${method} chưa hỗ trợ`);
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

/* ------------------------------------------------------------ Word (.docx) */
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()]!,
  );
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Chữ của một đoạn Word: các w:t, tab và xuống dòng thành khoảng trắng. */
function paraText(xml: string): string {
  return clean(
    decode(
      xml
        .replace(/<w:(tab|br|cr)\b[^>]*\/>/g, ' ')
        .match(/<w:t\b[^>]*>[^<]*<\/w:t>|<w:t\b[^>]*\/>| /g)
        ?.map((t) => t.replace(/<[^>]+>/g, ''))
        .join('') ?? '',
    ),
  );
}

/** Cấp đề mục: kiểu Heading1/Tieude2/Title hoặc outlineLvl. */
function headingLevel(xml: string): number | undefined {
  const style = xml.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/)?.[1] ?? '';
  const m = style.match(/^(?:heading|tieude|tiêuđề|u)\s*(\d)$/i);
  if (m) return Number(m[1]);
  if (/^title$/i.test(style)) return 1;
  const lvl = xml.match(/<w:outlineLvl\b[^>]*w:val="(\d)"/)?.[1];
  return lvl !== undefined ? Number(lvl) + 1 : undefined;
}

class Sections {
  #stack: string[] = [];
  enter(level: number, title: string): void {
    this.#stack = [...this.#stack.slice(0, level - 1), title];
  }
  get path(): string {
    return this.#stack.filter(Boolean).join(' > ');
  }
}

function docxBlocks(buf: Buffer): SourceBlock[] {
  const xml = zipEntry(buf, 'word/document.xml')?.toString('utf8');
  if (!xml) throw new Error('thiếu word/document.xml');
  const body = xml.slice(xml.indexOf('<w:body'));
  const blocks: SourceBlock[] = [];
  const sec = new Sections();
  let para = 0;
  let table = 0;
  for (const m of body.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p\/>|<w:p\b[\s\S]*?<\/w:p>/g)) {
    const x = m[0];
    if (x.startsWith('<w:tbl>')) {
      table++;
      let row = 0;
      for (const tr of x.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)) {
        const cells = [...tr[0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)].map((tc) => [...tc[0].matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)].map((pp) => paraText(pp[0])).filter(Boolean).join(' '));
        if (!cells.some(Boolean)) continue;
        row++;
        blocks.push({ loc: `bảng ${table}, dòng ${row}`, section: sec.path, table, cells, text: cells.join(' | ') });
      }
      continue;
    }
    const text = paraText(x);
    // Mục lục (kiểu TOC1, TOC2…) lặp lại đề mục kèm số trang: bỏ qua.
    if (!text || /<w:pStyle\b[^>]*w:val="(TOC|toc|Mucluc|MucLuc)/.test(x)) continue;
    para++;
    const level = headingLevel(x);
    if (level) sec.enter(level, text);
    blocks.push({ loc: `đoạn ${para}`, section: sec.path, ...(level ? { heading: level } : {}), text });
  }
  return blocks;
}

/* ------------------------------------------------------------ Markdown, văn bản */
function textBlocks(text: string, markdown: boolean): SourceBlock[] {
  const blocks: SourceBlock[] = [];
  const sec = new Sections();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const h = markdown ? line.match(/^(#{1,6})\s+(.*)$/) : null;
    if (h) sec.enter(h[1]!.length, clean(h[2]!));
    blocks.push({ loc: `dòng ${i + 1}`, section: sec.path, ...(h ? { heading: h[1]!.length } : {}), text: h ? clean(h[2]!) : clean(line) });
  });
  return blocks;
}

/* ------------------------------------------------------------ PDF có lớp chữ (FR-61) */
type PdfItem = { str?: string; hasEOL?: boolean; transform?: number[] };

async function pdfBlocks(buf: Buffer): Promise<SourceBlock[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // Nạp sẵn worker để pdf.js chạy "fake worker" trong cùng tiến trình, không cần tìm file pdf.worker.mjs
  // (extension đóng gói một file runner.cjs, không có node_modules).
  const g = globalThis as { pdfjsWorker?: unknown };
  g.pdfjsWorker ??= await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(buf), disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const lines: PdfLine[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const raw: { text: string; size: number }[] = [];
      let cur = '';
      let size = 0;
      let lastY: number | undefined;
      const push = () => {
        raw.push({ text: cur, size });
        cur = '';
        size = 0;
      };
      for (const it of content.items as PdfItem[]) {
        if (typeof it.str !== 'string') continue;
        const t = it.transform;
        const y = t?.[5];
        // Sang dòng mới khi pdf.js báo hết dòng hoặc tọa độ y đổi.
        if (lastY !== undefined && y !== undefined && Math.abs(y - lastY) > 2 && cur) push();
        cur += it.str;
        // Cỡ chữ của dòng: cỡ lớn nhất trong dòng (thang đứng của ma trận chữ), làm tròn 0,5 điểm.
        if (it.str.trim() && t) size = Math.max(size, Math.round(Math.hypot(t[2] ?? 0, t[3] ?? 0) * 2) / 2);
        lastY = y ?? lastY;
        if (it.hasEOL) push();
      }
      if (cur) push();
      let i = 0;
      for (const l of raw) {
        const text = clean(l.text);
        if (text) lines.push({ loc: `trang ${n}, dòng ${++i}`, text, size: l.size });
      }
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
  return pdfHeadings(lines);
}

interface PdfLine {
  loc: string;
  text: string;
  size: number;
}

/**
 * PDF không có kiểu đề mục như Word: đoán đề mục theo cỡ chữ. Cỡ chữ thân bài là cỡ có nhiều ký tự nhất;
 * dòng ngắn, chữ to hơn thân bài ít nhất 15% và không kết thúc như một câu là đề mục; cỡ càng to thì cấp càng cao.
 */
function pdfHeadings(lines: PdfLine[]): SourceBlock[] {
  const chars = new Map<number, number>();
  for (const l of lines) chars.set(l.size, (chars.get(l.size) ?? 0) + l.text.length);
  const body = [...chars].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
  const isHeading = (l: PdfLine) => body > 0 && l.size >= body * 1.15 && l.text.length <= 80 && /\p{L}/u.test(l.text) && !/[.,;]$/.test(l.text);
  const sizes = [...new Set(lines.filter(isHeading).map((l) => l.size))].sort((a, b) => b - a);
  const sec = new Sections();
  return lines.map((l) => {
    const level = isHeading(l) ? Math.min(sizes.indexOf(l.size) + 1, 6) : undefined;
    if (level) sec.enter(level, l.text);
    return { loc: l.loc, section: sec.path, ...(level ? { heading: level } : {}), text: l.text };
  });
}

/* ------------------------------------------------------------ chung */
export const SUPPORTED_DOCS = ['.docx', '.pdf', '.md', '.markdown', '.txt'] as const;

/** Hàng tiêu đề (hàng đầu tiên) của mỗi bảng trong tài liệu. */
function tableHeads(blocks: SourceBlock[]): Map<number, SourceBlock> {
  const heads = new Map<number, SourceBlock>();
  for (const b of blocks) if (b.table && b.cells && !heads.has(b.table)) heads.set(b.table, b);
  return heads;
}

const mdRow = (first: string, cells: string[]) => `| ${[first, ...cells.map((c) => c.replace(/\|/g, '\\|'))].join(' | ')} |`;

/**
 * Văn bản có vị trí, dạng Markdown: đề mục "#", mỗi dòng mở đầu bằng ⟦vị trí⟧. Bảng thành bảng Markdown, cột đầu là
 * vị trí của hàng; bảng bị chia sang phần sau thì lặp lại hàng tiêu đề (không kèm vị trí) để AI biết cột nào là gì.
 */
function render(blocks: SourceBlock[], heads = tableHeads(blocks)): string {
  const out: string[] = [];
  let table: number | undefined;
  for (const b of blocks) {
    if (!b.table || !b.cells) {
      table = undefined;
      out.push(`${b.heading ? `${'#'.repeat(b.heading)} ` : ''}${mark(b.loc)} ${b.text}`);
      continue;
    }
    if (b.table !== table) {
      table = b.table;
      const head = heads.get(b.table) ?? b;
      if (head !== b) out.push(mdRow('', head.cells!));
      else out.push(mdRow(mark(b.loc), b.cells));
      out.push(`|${' --- |'.repeat(head.cells!.length + 1)}`);
      if (head === b) continue;
    }
    out.push(mdRow(mark(b.loc), b.cells));
  }
  return out.join('\n');
}

/**
 * Mục không chứa yêu cầu (mục lục, lịch sử phiên bản, thuật ngữ, viết tắt, tài liệu tham khảo, lời nói đầu): không giao AI
 * đọc để bớt token. Chỉ khớp nguyên tên đề mục (bỏ số thứ tự), để không bỏ nhầm mục như "Định nghĩa trạng thái đơn".
 */
const SKIP_SECTION = new RegExp(
  '^(?:' +
    [
      'mục lục', 'table of contents', 'contents',
      'lịch sử (?:phiên bản|thay đổi|chỉnh sửa|cập nhật|sửa đổi)(?: tài liệu)?', '(?:revision|document|change|version) history',
      '(?:bảng |danh mục )?(?:các )?thuật ngữ(?:,? (?:và )?(?:(?:các )?từ viết tắt|viết tắt|định nghĩa))*',
      '(?:bảng |danh mục )?(?:các )?(?:từ )?viết tắt',
      'định nghĩa,? (?:các )?(?:thuật ngữ|từ viết tắt)(?:,? (?:và )?(?:(?:từ )?viết tắt|thuật ngữ))*',
      'glossary(?: of terms)?', 'definitions?,? acronyms(?:,? and abbreviations)?', 'acronyms(?: and abbreviations)?', 'abbreviations',
      'tài liệu tham khảo', 'references',
      'lời (?:nói đầu|mở đầu|cảm ơn)', 'acknowledge?ments', 'preface',
    ].join('|') +
    ')$',
  'i',
);
const isSkippedHeading = (title: string) =>
  SKIP_SECTION.test(title.normalize('NFC').replace(/^(?:\d+(?:\.\d+)*|[ivx]+)[.)]?\s+/i, '').replace(/[:.]\s*$/, '').trim());

/** Tách khối giao AI đọc và các mục bị bỏ (đường đề mục). Mục bị bỏ kéo tới đề mục cùng cấp hoặc cao hơn. */
function splitSkipped(blocks: SourceBlock[]): { kept: SourceBlock[]; skipped: string[] } {
  const kept: SourceBlock[] = [];
  const skipped: string[] = [];
  let skipLevel: number | undefined;
  for (const b of blocks) {
    if (b.heading) {
      if (skipLevel !== undefined && b.heading <= skipLevel) skipLevel = undefined;
      if (skipLevel === undefined && isSkippedHeading(b.text)) {
        skipLevel = b.heading;
        skipped.push(b.section);
      }
    }
    if (skipLevel === undefined) kept.push(b);
  }
  return { kept, skipped };
}

/** Các mục của tài liệu không giao AI đọc vì không chứa yêu cầu (hiện ở M2 để người dùng kiểm). */
export const skippedSections = (s: Source): string[] => splitSkipped(s.blocks).skipped;

/** Đọc một tài liệu yêu cầu thành các khối có vị trí. Không ném lỗi: tài liệu không đọc được thì có `problem`. */
export async function toSource(name: string, buf: Buffer): Promise<Source> {
  const ext = extname(name).toLowerCase();
  const fail = (problem: string): Source => ({ name, blocks: [], text: '', problem });
  if (ext === '.doc') return fail(`${name}: định dạng Word cũ (.doc) chưa đọc được. Mở bằng Word rồi lưu lại dạng .docx.`);
  if (!(SUPPORTED_DOCS as readonly string[]).includes(ext)) return fail(`${name}: định dạng ${ext || 'không rõ'} chưa hỗ trợ. Dùng .docx, .pdf có lớp chữ, .md hoặc .txt.`);
  let blocks: SourceBlock[];
  try {
    if (ext === '.docx') blocks = docxBlocks(buf);
    else if (ext === '.pdf') blocks = await pdfBlocks(buf);
    else blocks = textBlocks(buf.toString('utf8'), ext !== '.txt');
  } catch (e) {
    return fail(`${name}: không đọc được (${(e as Error).message}). Kiểm tra file có mở được không rồi đưa lại.`);
  }
  if (!blocks.length) {
    return fail(
      ext === '.pdf'
        ? `${name}: PDF không có lớp chữ (ảnh chụp hoặc bản quét). Đưa bản PDF xuất từ Word, hoặc file .docx.`
        : `${name}: tài liệu không có nội dung chữ.`,
    );
  }
  return { name, blocks, text: render(blocks) };
}

/** Một phần tài liệu giao cho một lượt Agent Trích xuất. */
export interface SourceChunk {
  id: string;
  file: string;
  section: string;
  /** Các vị trí có trong phần này: Agent chỉ được dẫn nguồn bằng các vị trí này. */
  locs: string[];
  text: string;
}

/**
 * Agent tổng chia tài liệu thành phần theo đề mục (UC-20 bước 1): đề mục cấp 1 luôn mở phần mới, phần dài
 * thì cắt theo giới hạn ký tự (2a); khối quá dài cắt nhỏ nhưng giữ vị trí. Tất định.
 */
export function chunkSources(sources: Source[], maxChars = 12_000): SourceChunk[] {
  const chunks: SourceChunk[] = [];
  for (const s of sources) {
    if (s.problem) continue;
    const head = `Tài liệu: ${s.name}\n`;
    const heads = tableHeads(s.blocks);
    let cur: SourceBlock[] = [];
    const flush = () => {
      if (!cur.length) return;
      chunks.push({ id: '', file: s.name, section: cur[0]!.section, locs: [...new Set(cur.map((b) => b.loc))], text: head + render(cur, heads) });
      cur = [];
    };
    for (const b of splitSkipped(s.blocks).kept) {
      const pieces: SourceBlock[] = [];
      const room = maxChars - head.length - mark(b.loc).length - 12;
      if (b.text.length <= room) pieces.push(b);
      else {
        // Khối quá dài (cả hàng bảng quá dài) cắt thành đoạn chữ thường, giữ vị trí.
        const { table: _t, cells: _c, ...plain } = b;
        for (let i = 0; i < b.text.length; i += room) pieces.push({ ...plain, text: b.text.slice(i, i + room) });
      }
      for (const piece of pieces) {
        // Đo bằng chính bản sẽ gửi (bảng có hàng kẻ và có thể lặp hàng tiêu đề), để phần không vượt giới hạn.
        if ((piece.heading === 1 && cur.length) || (cur.length && head.length + render([...cur, piece], heads).length > maxChars)) flush();
        cur.push(piece);
      }
    }
    flush();
  }
  return chunks.map((c, i) => ({ ...c, id: `P${String(i + 1).padStart(2, '0')}` }));
}

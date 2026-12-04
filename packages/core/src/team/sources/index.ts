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
        blocks.push({ loc: `bảng ${table}, dòng ${row}`, section: sec.path, text: cells.join(' | ') });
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
  const blocks: SourceBlock[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let cur = '';
      let lastY: number | undefined;
      for (const it of content.items as PdfItem[]) {
        if (typeof it.str !== 'string') continue;
        const y = it.transform?.[5];
        // Sang dòng mới khi pdf.js báo hết dòng hoặc tọa độ y đổi.
        if (lastY !== undefined && y !== undefined && Math.abs(y - lastY) > 2 && cur) {
          lines.push(cur);
          cur = '';
        }
        cur += it.str;
        lastY = y ?? lastY;
        if (it.hasEOL) {
          lines.push(cur);
          cur = '';
        }
      }
      if (cur) lines.push(cur);
      lines.map(clean).filter(Boolean).forEach((text, i) => blocks.push({ loc: `trang ${n}, dòng ${i + 1}`, section: '', text }));
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
  return blocks;
}

/* ------------------------------------------------------------ chung */
export const SUPPORTED_DOCS = ['.docx', '.pdf', '.md', '.markdown', '.txt'] as const;

function render(blocks: SourceBlock[]): string {
  return blocks.map((b) => `${b.heading ? `${'#'.repeat(b.heading)} ` : ''}${mark(b.loc)} ${b.text}`).join('\n');
}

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
    let cur: SourceBlock[] = [];
    let size = head.length;
    const flush = () => {
      if (!cur.length) return;
      chunks.push({ id: '', file: s.name, section: cur[0]!.section, locs: [...new Set(cur.map((b) => b.loc))], text: head + render(cur) });
      cur = [];
      size = head.length;
    };
    for (const b of s.blocks) {
      const pieces: SourceBlock[] = [];
      const room = maxChars - head.length - mark(b.loc).length - 12;
      for (let i = 0; i < b.text.length; i += room) pieces.push({ ...b, text: b.text.slice(i, i + room) });
      for (const piece of pieces) {
        const len = render([piece]).length + 1;
        if ((piece.heading === 1 && cur.length) || size + len > maxChars) flush();
        cur.push(piece);
        size += len;
      }
    }
    flush();
  }
  return chunks.map((c, i) => ({ ...c, id: `P${String(i + 1).padStart(2, '0')}` }));
}

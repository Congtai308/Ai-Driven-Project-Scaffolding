import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { ARTIFACT_PATHS, STORE_PATHS } from '@aipco/contracts';
import { ZipFile } from 'yazl';
import { captureSite, type SiteAccount, type SiteBrowser, type SitePage, type WebServe } from '../runtime/site-shots';
import type { Shell } from '../runtime/shell';

export const SRS_EXPORT_PATH = 'docs/SRS-NOP.docx';

export interface SrsFigure {
  caption: string;
  file: string;
  mobile: boolean;
}

const SCREENS = '{{screens}}';

/** Bỏ chương hình minh họa và ảnh cũ trong SRS; đặt chỗ cho "Giao diện hệ thống" ngay sau mục Giao diện (không có thì cuối). */
export function withScreens(md: string): string {
  const lines: string[] = [];
  let skip = 0;
  for (const line of md.replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      if (skip && h[1]!.length <= skip) skip = 0;
      if (/(hình|ảnh)\s.*(minh họa|giao diện)|giao diện minh họa/i.test(h[2]!)) skip = h[1]!.length;
    }
    if (!skip && !/^\s*!\[[^\]]*\]\([^)]*\)\s*$/.test(line)) lines.push(line);
  }
  const chapter = ['', '## Giao diện hệ thống', '', 'Ảnh chụp từ website đã xây dựng theo tài liệu này.', '', SCREENS, ''];
  const ui = lines.findIndex((l) => /^##\s+(\d+[.)]\s*)?giao diện\b/i.test(l));
  let at = lines.length;
  if (ui >= 0) {
    const next = lines.findIndex((l, i) => i > ui && /^#{1,2}\s/.test(l));
    if (next >= 0) at = next;
  }
  lines.splice(at, 0, ...chapter);
  return lines.join('\n');
}

/* ---------------------------------------------------------------- SRS từ dữ liệu */

const readJson = <T>(file: string): T | null => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
};
const cell = (s: unknown) => String(s ?? '').replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ');
const table = (head: string[], rows: unknown[][]) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`), ''].join('\n');

interface Bp {
  project?: { name?: string };
  pages?: SitePage[];
  seed?: { accounts: SiteAccount[] };
  roles?: { name: string; description?: string }[];
  requirements?: { id: string; title: string; description?: string; flow?: string[]; constraints?: string[]; acceptance?: string[] }[];
  entities?: { name: string; description?: string; fields: { name: string; type: string; nullable?: boolean; unique?: boolean }[] }[];
}

type Nfr = { id: string; statement: string; metric: string };

/** Đề không đưa SRS dạng văn bản: dựng SRS từ blueprint đã chốt và yêu cầu phi chức năng. */
function composeSrs(name: string, description: string, bp: Bp, nfr: Nfr[]): string {
  const reqs = bp.requirements ?? [];
  const out = [`# Đặc tả yêu cầu phần mềm (SRS) – ${name}`, '', '## 1. Giới thiệu', '', description || `Hệ thống ${name}.`, ''];
  if (bp.roles?.length) out.push('## 2. Vai trò', '', table(['Vai trò', 'Mô tả'], bp.roles.map((r) => [r.name, r.description ?? ''])));
  out.push('## 3. Danh sách chức năng', '', table(['Mã', 'Chức năng'], reqs.map((r) => [r.id, r.title])), '## 4. Đặc tả chức năng', '');
  for (const r of reqs) {
    const list = (title: string, items?: string[]) => (items?.length ? [`**${title}**`, '', ...items.map((x) => `- ${x}`), ''] : []);
    out.push(`### ${r.id} – ${r.title}`, '', ...(r.description ? [r.description, ''] : []), ...list('Luồng xử lý', r.flow), ...list('Ràng buộc', r.constraints), ...list('Tiêu chí chấp nhận', r.acceptance));
  }
  if (bp.entities?.length) {
    out.push('## 5. Dữ liệu', '');
    for (const e of bp.entities) out.push(`### ${e.name}`, '', table(['Trường', 'Kiểu', 'Bắt buộc', 'Duy nhất'], e.fields.map((f) => [f.name, f.type, f.nullable ? 'Không' : 'Có', f.unique ? 'Có' : ''])));
  }
  if (bp.pages?.length) out.push('## 6. Giao diện', '', table(['Trang', 'Đường dẫn', 'Yêu cầu'], bp.pages.map((p) => [p.name, p.route, p.requirements.join(', ')])));
  if (nfr.length) out.push('## 7. Yêu cầu phi chức năng', '', table(['Mã', 'Nội dung', 'Số đo'], nfr.map((n) => [n.id, n.statement, n.metric])));
  return out.join('\n');
}

/** Bản SRS người dùng đã đưa (.md, .txt); Word, PDF không giữ được bố cục khi ghép lại nên dựng từ dữ liệu. */
function givenSrs(aipsoDir: string): string | null {
  const dir = join(aipsoDir, STORE_PATHS.docs);
  const topic = readJson<{ source?: { kind: string; files?: string[] } }>(join(aipsoDir, STORE_PATHS.topic));
  if (topic?.source?.kind !== 'docs' || !existsSync(dir)) return null;
  const names = (topic.source.files ?? readdirSync(dir)).filter((f) => ['.md', '.txt'].includes(extname(f).toLowerCase()) && existsSync(join(dir, f)));
  return names.length ? names.map((f) => readFileSync(join(dir, f), 'utf8').replace(/^\uFEFF/, '')).join('\n\n') : null;
}

/* ---------------------------------------------------------------- Word */

/** Ký tự điều khiển không được phép trong XML (giữ tab, xuống dòng). */
const clean = (s: string) => [...s].filter((c) => c >= ' ' || c === '\t' || c === '\n' || c === '\r').join('');
const xml = (s: string) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const run = (text: string, pr = '') => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
/** **đậm** và `mã`. */
const inline = (s: string, pr = '') =>
  s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').split(/(\*\*[^*]+\*\*|`[^`]+`)/).filter(Boolean)
    .map((t) => (t.startsWith('**') ? run(t.slice(2, -2), `<w:b/>${pr}`) : t.startsWith('`') ? run(t.slice(1, -1), `<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>${pr}`) : run(t, pr)))
    .join('');
const para = (body: string, pPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${body}</w:p>`;
const style = (id: string) => `<w:pStyle w:val="${id}"/>`;

const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:color="A6B8D0"/>`).join('');
const TEXT_WIDTH = 9638;
function tableXml(rows: string[][]): string {
  const cols = Math.max(...rows.map((r) => r.length));
  const w = Math.floor(TEXT_WIDTH / cols);
  const tr = (r: string[], head: boolean) =>
    `<w:tr>${head ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${Array.from({ length: cols }, (_, i) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="DCE8F7"/>' : ''}</w:tcPr>${para(inline(r[i] ?? '', head ? '<w:b/>' : ''), style('Cell'))}</w:tc>`).join('')}</w:tr>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${w * cols}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>${rows.map((r, i) => tr(r, i === 0)).join('')}</w:tbl>${para('')}`;
}

/** Kích thước ảnh JPEG từ khung SOF; không đọc được thì coi như 1440×900. */
function jpegSize(b: Buffer): { w: number; h: number } {
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1]!;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return { w: 1440, h: 900 };
}

const EMU_W = 6_120_000;
const EMU_H = 8_280_000;
const MOBILE_W = 2_520_000;
const MAX_SLICES = 4;

/** Ảnh trong dòng; ảnh cao hơn một trang thì cắt khúc bằng srcRect (cùng một file ảnh). */
function pictures(rid: string, id: { n: number }, size: { w: number; h: number }, mobile: boolean): string {
  const cx = mobile ? MOBILE_W : EMU_W;
  const full = Math.round((cx * size.h) / size.w);
  const count = Math.min(MAX_SLICES, Math.max(1, Math.ceil(full / EMU_H)));
  return Array.from({ length: count }, (_, i) => {
    const top = i * EMU_H;
    const cy = Math.min(EMU_H, full - top);
    const crop = full > EMU_H ? `<a:srcRect t="${Math.round((top / full) * 100_000)}" b="${Math.round((Math.max(0, full - top - cy) / full) * 100_000)}"/>` : '';
    const n = ++id.n;
    return para(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Hình ${n}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Hình ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/>${crop}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="6350"><a:solidFill><a:srgbClr val="A6B8D0"/></a:solidFill></a:ln></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`, '<w:jc w:val="center"/>');
  }).join('');
}

function bodyXml(markdown: string, figures: SrsFigure[]): string {
  const id = { n: 0 };
  const figureXml = figures.map((f, i) => para(run(`Hình ${i + 1}. ${f.caption}`), style('Caption')) + pictures(`rIdImg${i + 1}`, id, jpegSize(readFileSync(f.file)), f.mobile)).join('');
  const out: string[] = [];
  const lines = markdown.split('\n');
  let code = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.startsWith('```')) { code = !code; continue; }
    if (code) { out.push(para(run(line), style('Code'))); continue; }
    if (line.trim() === SCREENS) { out.push(figureXml); continue; }
    if (/^\s*\|/.test(line)) {
      const rows: string[][] = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]!); i++) {
        if (!/^\s*\|[\s:|-]+\|?\s*$/.test(lines[i]!)) rows.push(lines[i]!.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      }
      i--;
      if (rows.length) out.push(tableXml(rows));
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { out.push(para(inline(h[2]!), style(h[1]!.length === 1 ? 'Title' : `Heading${Math.min(3, h[1]!.length - 1)}`))); continue; }
    const li = /^(\s*)([-*]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      const level = li[1]!.length >= 2 ? 1 : 0;
      const mark = /\d/.test(li[2]!) ? li[2]! : level ? '–' : '•';
      out.push(para(run(`${mark}\t`) + inline(li[3]!), `${style('List')}<w:ind w:left="${567 * (level + 1)}" w:hanging="340"/>`));
      continue;
    }
    if (line.trim() && !/^\s*-{3,}\s*$/.test(line)) out.push(para(inline(line.replace(/^>\s?/, ''))));
  }
  return out.join('');
}

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const heading = (id: string, name: string, size: number, extra = '', level = '') =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/>${extra}${level}</w:pPr><w:rPr><w:b/><w:color w:val="0B3D73"/><w:sz w:val="${size}"/></w:rPr></w:style>`;
const plain = (id: string, pPr: string, rPr = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${id}"/><w:basedOn w:val="Normal"/><w:pPr>${pPr}</w:pPr><w:rPr>${rPr}</w:rPr></w:style>`;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="26"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="288" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${heading('Title', 'Title', 36, '<w:jc w:val="center"/>')}${heading('Heading1', 'heading 1', 30, '', '<w:outlineLvl w:val="0"/>')}${heading('Heading2', 'heading 2', 28, '', '<w:outlineLvl w:val="1"/>')}${heading('Heading3', 'heading 3', 26, '', '<w:outlineLvl w:val="2"/>')}${plain('Cell', '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', '<w:sz w:val="22"/>')}${plain('List', '<w:spacing w:after="60"/>')}${plain('Code', '<w:spacing w:after="0"/><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/>', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="20"/>')}${plain('Caption', '<w:keepNext/><w:jc w:val="center"/>', '<w:i/><w:sz w:val="24"/>')}</w:styles>`;

/** File .docx (A4, lề 2 cm, số trang ở chân) từ markdown và ảnh; không cần thư viện ngoài yazl. */
export async function srsDocx(o: { title: string; markdown: string; figures: SrsFigure[] }): Promise<Buffer> {
  const rel = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
  const rels = (body: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`;
  const part = (name: string, type: string) => `<Override PartName="/word/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`;
  const markdown = /^#\s/m.test(o.markdown) ? o.markdown : `# ${o.title}\n\n${o.markdown}`;
  const files: [string, string | Buffer][] = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>${part('document', 'document.main')}${part('styles', 'styles')}${part('footer', 'footer')}</Types>`],
    ['_rels/.rels', rels(rel('rId1', 'officeDocument', 'word/document.xml'))],
    ['word/_rels/document.xml.rels', rels(rel('rIdStyles', 'styles', 'styles.xml') + rel('rIdFooter', 'footer', 'footer.xml') + o.figures.map((_, i) => rel(`rIdImg${i + 1}`, 'image', `media/image${i + 1}.jpg`)).join(''))],
    ['word/styles.xml', STYLES],
    ['word/footer.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${NS}>${para('<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>', '<w:jc w:val="center"/>')}</w:ftr>`],
    ['word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${bodyXml(markdown, o.figures)}<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ...o.figures.map((f, i): [string, Buffer] => [`word/media/image${i + 1}.jpg`, readFileSync(f.file)]),
  ];
  const zip = new ZipFile();
  for (const [name, data] of files) zip.addBuffer(Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8'), name);
  zip.end();
  const chunks: Buffer[] = [];
  for await (const c of zip.outputStream) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

/**
 * SRS nộp (S2-137): SRS người dùng đã đưa (hoặc dựng từ dữ liệu đã chốt) kèm ảnh chụp web vừa build, thay cho hình minh
 * họa cũ. Ghi docs/SRS-NOP.docx vào khung. Bằng code, không gọi AI.
 */
export async function exportSrs(o: { aipsoDir: string; khung: string; shell: Shell; open: () => Promise<SiteBrowser>; progress?: (s: string) => void; pollMs?: number; waitMs?: number; serve?: WebServe }): Promise<{ path: string; screens: number; skipped: { route: string; why: string }[] }> {
  const bp = readJson<Bp>(join(o.khung, 'blueprint.json'));
  if (!bp?.pages?.length) throw new Error('Chưa có khung (blueprint.json). Dựng khung và build xong rồi mới xuất SRS.');
  const captured = await captureSite({ khung: o.khung, shell: o.shell, outDir: join(o.aipsoDir, 'tmp', 'srs-shots'), pages: bp.pages, accounts: bp.seed?.accounts ?? [], open: o.open, ...(o.serve ? { serve: o.serve } : {}), ...(bp.project?.name ? { projectName: bp.project.name } : {}), ...(o.progress ? { progress: o.progress } : {}), ...(o.pollMs ? { pollMs: o.pollMs } : {}), ...(o.waitMs ? { waitMs: o.waitMs } : {}) });
  if (!captured.shots.length) throw new Error(`Không chụp được trang nào: ${captured.skipped.map((s) => `${s.route} (${s.why})`).join('; ')}`);
  const topic = readJson<{ name?: string; description?: string }>(join(o.aipsoDir, STORE_PATHS.topic));
  const name = topic?.name ?? bp.project?.name ?? 'Dự án';
  const nfr = readJson<{ data?: { nonFunctional?: Nfr[] } }>(join(o.aipsoDir, ARTIFACT_PATHS.spec))?.data?.nonFunctional ?? [];
  const given = givenSrs(o.aipsoDir);
  const markdown = withScreens(given ?? composeSrs(name, topic?.description ?? '', bp, nfr));
  // Mã R.. chỉ có nghĩa trong SRS dựng từ dữ liệu.
  const codes = (p: SitePage) => (!given && p.requirements.length ? ` (${p.requirements.join(', ')})` : '');
  const figures: SrsFigure[] = captured.shots.flatMap((s) => [
    { caption: `${s.page.name} — ${s.page.route}${codes(s.page)}`, file: s.file, mobile: false },
    ...(s.mobile ? [{ caption: `${s.page.name} trên điện thoại`, file: s.mobile, mobile: true }] : []),
  ]);
  const out = join(o.khung, SRS_EXPORT_PATH);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await srsDocx({ title: name, markdown, figures }));
  return { path: SRS_EXPORT_PATH, screens: captured.shots.length, skipped: captured.skipped };
}

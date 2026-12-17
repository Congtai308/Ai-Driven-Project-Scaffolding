/**
 * Sửa giao diện theo khối (yêu cầu bổ sung): mỗi khối lớn của trang mockup mang `data-part`; yêu cầu sửa một thành phần
 * thì AI chỉ nhận và trả HTML của khối đó, phần còn lại của trang giữ nguyên từng byte. Bộ quét thẻ đơn giản, không thêm
 * thư viện: mockup do Agent UX/UI viết (HTML một file, không có thẻ lạ).
 */

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);

interface El {
  tag: string;
  start: number;
  /** Vị trí ngay sau tên thẻ trong thẻ mở (chỗ chèn thuộc tính). */
  nameEnd: number;
  openEnd: number;
  end: number;
  attrs: string;
  children: El[];
}

function parse(html: string): El[] {
  const roots: El[] = [];
  const stack: El[] = [];
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*?)(\/?)>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) {
      // Thẻ đóng: đóng tới phần tử cùng tên gần nhất (bỏ qua thẻ quên đóng ở giữa).
      const at = stack.map((e) => e.tag).lastIndexOf(tag);
      if (at < 0) continue;
      while (stack.length > at) stack.pop()!.end = re.lastIndex;
      continue;
    }
    const el: El = { tag, start: m.index, nameEnd: m.index + 1 + m[2].length, openEnd: re.lastIndex, end: re.lastIndex, attrs: m[3] ?? '', children: [] };
    (stack.at(-1)?.children ?? roots).push(el);
    if (VOID.has(tag) || m[4]) continue;
    if (RAW.has(tag)) {
      const close = html.toLowerCase().indexOf(`</${tag}`, re.lastIndex);
      const gt = close < 0 ? html.length : html.indexOf('>', close) + 1;
      el.end = gt;
      re.lastIndex = gt;
      continue;
    }
    stack.push(el);
  }
  while (stack.length) stack.pop()!.end = html.length;
  return roots;
}

function walk(els: El[], f: (e: El) => void): void {
  for (const e of els) {
    f(e);
    walk(e.children, f);
  }
}

function find(els: El[], tag: string): El | null {
  let hit: El | null = null;
  walk(els, (e) => {
    if (!hit && e.tag === tag) hit = e;
  });
  return hit;
}

const partOf = (e: El) => /\sdata-part\s*=\s*"([^"]*)"/.exec(` ${e.attrs}`)?.[1] ?? null;

/** Gắn data-part tất định cho khối chưa có: header, footer, main-1, main-2… (không có <main>: body-1, body-2…). */
export function ensureParts(html: string): string {
  const roots = parse(html);
  const body = find(roots, 'body');
  const main = find(roots, 'main');
  const marks: { at: number; id: string }[] = [];
  const mark = (e: El, id: string) => {
    if (!partOf(e)) marks.push({ at: e.nameEnd, id });
  };
  if (main) {
    for (const e of body?.children ?? []) if (e.tag === 'header' || e.tag === 'footer') mark(e, e.tag);
    main.children.forEach((e, i) => mark(e, `main-${i + 1}`));
  } else {
    (body?.children ?? []).forEach((e, i) => mark(e, `body-${i + 1}`));
  }
  let out = html;
  for (const x of marks.sort((a, b) => b.at - a.at)) out = `${out.slice(0, x.at)} data-part="${x.id}"${out.slice(x.at)}`;
  return out;
}

const textOf = (s: string) => s.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Dàn ý trang: mã khối, thẻ, 80 ký tự chữ đầu (gửi AI thay cho cả trang). */
export function outline(html: string): { id: string; tag: string; text: string }[] {
  const out: { id: string; tag: string; text: string }[] = [];
  walk(parse(html), (e) => {
    const id = partOf(e);
    if (id) out.push({ id, tag: e.tag, text: textOf(html.slice(e.openEnd, e.end)).slice(0, 80) });
  });
  return out;
}

function partEl(html: string, id: string): El | null {
  let hit: El | null = null;
  walk(parse(html), (e) => {
    if (!hit && partOf(e) === id) hit = e;
  });
  return hit;
}

/** HTML đúng một khối (null: không có). */
export function partHtml(html: string, id: string): string | null {
  const e = partEl(html, id);
  return e ? html.slice(e.start, e.end) : null;
}

/** Thay đúng các khối (hoặc chèn khối mới sau `after`); phần ngoài khối giữ nguyên từng byte. */
export function replaceParts(html: string, parts: { id: string; html: string; after?: string }[]): string {
  let out = html;
  for (const p of parts) {
    const e = partEl(out, p.id);
    if (e) {
      out = `${out.slice(0, e.start)}${p.html}${out.slice(e.end)}`;
      continue;
    }
    const after = p.after ? partEl(out, p.after) : null;
    if (!after) throw new Error(`Không có khối ${p.id}${p.after ? ` hay ${p.after}` : ''} trong trang`);
    out = `${out.slice(0, after.end)}\n${p.html}${out.slice(after.end)}`;
  }
  return out;
}

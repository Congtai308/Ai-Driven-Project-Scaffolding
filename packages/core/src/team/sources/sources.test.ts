import { beforeAll, describe, expect, it } from 'vitest';
import { ZipFile } from 'yazl';
import { chunkSources, toSource } from './index';

/** Tạo file .docx tối thiểu (zip chứa word/document.xml) ngay trong test, không cần file mẫu nhị phân. */
async function docx(body: string): Promise<Buffer> {
  const zip = new ZipFile();
  zip.addBuffer(Buffer.from('<?xml version="1.0"?><Types/>'), '[Content_Types].xml');
  zip.addBuffer(
    Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`, 'utf8'),
    'word/document.xml',
  );
  zip.end();
  const parts: Buffer[] = [];
  for await (const c of zip.outputStream) parts.push(c as Buffer);
  return Buffer.concat(parts);
}
const p = (text: string, style?: string) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

/** PDF tối thiểu có lớp chữ (font Helvetica), mỗi trang một dòng. */
function pdf(pages: string[]): Buffer {
  const objs: string[] = [];
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach((t, i) => {
    const stream = t ? `BT /F1 12 Tf 72 720 Td (${t}) Tj ET` : '';
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

describe('chuyển tài liệu yêu cầu sang văn bản có vị trí (UC-20)', () => {
  // Lần đầu nạp pdf.js (vài MB) có thể mất hàng chục giây trên máy CI Windows đang chạy song song nhiều file test;
  // nạp sẵn ở đây với hạn riêng để hạn 30 giây của test chỉ tính phần đọc PDF.
  beforeAll(async () => {
    await toSource('nap-san.pdf', pdf(['x']));
  }, 120_000);

  it('Word: đề mục, đoạn, bảng; vị trí theo số đoạn; giữ tiếng Việt và ký tự XML', async () => {
    const buf = await docx(
      p('Yêu cầu chức năng 2', 'TOC1') +
        p('Yêu cầu chức năng', 'Heading1') +
        p('Khách đặt món tại bàn, tối đa 20 món &amp; ghi chú.') +
        p('Thanh toán', 'Heading2') +
        p('Nhân viên xác nhận đơn trong 5 phút.') +
        '<w:tbl><w:tr><w:tc>' + p('Vai trò') + '</w:tc><w:tc>' + p('Quyền') + '</w:tc></w:tr><w:tr><w:tc>' + p('Quản lý') + '</w:tc><w:tc>' + p('Sửa thực đơn') + '</w:tc></w:tr></w:tbl>',
    );
    const s = await toSource('SRS.docx', buf);
    expect(s.problem).toBeUndefined();
    expect(s.blocks).toEqual([
      { loc: 'đoạn 1', section: 'Yêu cầu chức năng', heading: 1, text: 'Yêu cầu chức năng' },
      { loc: 'đoạn 2', section: 'Yêu cầu chức năng', text: 'Khách đặt món tại bàn, tối đa 20 món & ghi chú.' },
      { loc: 'đoạn 3', section: 'Yêu cầu chức năng > Thanh toán', heading: 2, text: 'Thanh toán' },
      { loc: 'đoạn 4', section: 'Yêu cầu chức năng > Thanh toán', text: 'Nhân viên xác nhận đơn trong 5 phút.' },
      { loc: 'bảng 1, dòng 1', section: 'Yêu cầu chức năng > Thanh toán', text: 'Vai trò | Quyền' },
      { loc: 'bảng 1, dòng 2', section: 'Yêu cầu chức năng > Thanh toán', text: 'Quản lý | Sửa thực đơn' },
    ]);
    expect(s.text).toContain('⟦đoạn 2⟧ Khách đặt món tại bàn');
  });

  it('Markdown: đề mục #, vị trí theo dòng', async () => {
    const s = await toSource('PRD.md', Buffer.from('# Đặt món\n\nKhách chọn món.\n## Hủy đơn\n- Hủy trước khi pha\n', 'utf8'));
    expect(s.blocks.map((b) => [b.loc, b.section, b.text])).toEqual([
      ['dòng 1', 'Đặt món', 'Đặt món'],
      ['dòng 3', 'Đặt món', 'Khách chọn món.'],
      ['dòng 4', 'Đặt món > Hủy đơn', 'Hủy đơn'],
      ['dòng 5', 'Đặt món > Hủy đơn', '- Hủy trước khi pha'],
    ]);
  });

  it('PDF có lớp chữ: vị trí theo trang (FR-61)', async () => {
    const s = await toSource('SRS.pdf', pdf(['Customer orders at the table', 'Staff confirms within 5 minutes']));
    expect(s.problem).toBeUndefined();
    expect(s.blocks.map((b) => [b.loc, b.text])).toEqual([
      ['trang 1, dòng 1', 'Customer orders at the table'],
      ['trang 2, dòng 1', 'Staff confirms within 5 minutes'],
    ]);
  }, 30_000);

  it('PDF không có lớp chữ, Word cũ .doc, file hỏng: báo người dùng, đề nghị đưa bản có chữ (1a)', async () => {
    expect((await toSource('scan.pdf', pdf(['', '']))).problem).toMatch(/không có lớp chữ/);
    expect((await toSource('cu.doc', Buffer.from('xx'))).problem).toMatch(/\.docx/);
    expect((await toSource('hong.docx', Buffer.from('không phải zip'))).problem).toMatch(/không đọc được/);
    expect((await toSource('anh.png', Buffer.from('x'))).problem).toMatch(/chưa hỗ trợ/);
  });

  it('chia phần theo đề mục, mỗi phần không quá giới hạn ký tự, giữ vị trí', async () => {
    const md = ['# A', ...Array.from({ length: 30 }, (_, i) => `Yêu cầu A${i} ${'x'.repeat(40)}`), '# B', 'Yêu cầu B1'].join('\n');
    const s = await toSource('PRD.md', Buffer.from(md, 'utf8'));
    const chunks = chunkSources([s], 800);
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(800);
    // Đề mục B bắt đầu phần mới, không lẫn với A.
    const b = chunks.find((c) => c.text.includes('Yêu cầu B1'))!;
    expect(b.text).not.toContain('Yêu cầu A');
    expect(b.locs).toEqual(['dòng 32', 'dòng 33']);
    expect(chunks.map((c) => c.id)).toEqual(chunks.map((_, i) => `P${String(i + 1).padStart(2, '0')}`));
  });
});

/**
 * Chỉ mục CSDL khai trong SRS (S2-142): mục có đề mục chứa "chỉ mục", mỗi dòng "ENT-PRODUCT | status, status+createdAt"
 * (bảng) hoặc "- ENT-PRODUCT: …". Đọc bằng code, không gọi AI: phân tích của Agent thường bỏ chi tiết này, còn thiết kế dữ
 * liệu chỉ tự đánh chỉ mục cho khóa ngoại, và Build bị cấm sửa schema.prisma nên phải vào từ thiết kế.
 */
import type { DataDesign } from '@aipco/blueprint';
import type { DomainModel } from '@aipco/contracts';
import { entityName } from '../agents/convert';
import { isStatusName } from '../agents/data';
import type { Source, SourceBlock } from '../sources';

export interface IndexDecl {
  /** Mã ENT- của Mô hình nghiệp vụ. */
  entity: string;
  /** Một cột, hoặc nhiều cột theo thứ tự (chỉ mục ghép). */
  fields: string[];
}

const ROW = /^(?:[-•+]\s*)?(ENT-[A-Z][A-Z0-9_]*)\s*(?::|\|)\s*(.+)$/;

function declsOf(b: SourceBlock): IndexDecl[] {
  // Bảng Markdown là dòng chữ có '|' hai đầu; bảng Word có cells.
  const text = (b.cells ? b.cells.join(' | ') : b.text).replace(/[`*]/g, '').trim().replace(/^\|\s*|\s*\|$/g, '');
  const m = ROW.exec(text);
  if (!m) return [];
  return m[2]!
    .split(/[,;|]/)
    .map((x) => x.split('+').map((s) => s.trim()))
    .filter((fields) => fields.every((s) => /^[a-z][a-zA-Z0-9]*$/.test(s)))
    .map((fields) => ({ entity: m[1]!, fields }));
}

export function parseSrsIndexes(sources: Source[]): IndexDecl[] {
  const out: IndexDecl[] = [];
  for (const s of sources) {
    /** Cấp của đề mục "chỉ mục" đang mở; 0 là đang ở ngoài. */
    let level = 0;
    for (const b of s.blocks) {
      if (b.heading) {
        if (b.text.normalize('NFC').toLowerCase().includes('chỉ mục')) level = b.heading;
        else if (b.heading <= level) level = 0;
      } else if (level) out.push(...declsOf(b));
    }
  }
  return out;
}

/**
 * Ghi chỉ mục vào thiết kế dữ liệu: một cột thì bật `index` của cột, cột ghép và createdAt/updatedAt vào `indexes` của
 * bảng. Cột đã unique hoặc đã có chỉ mục thì bỏ qua; tên không có trong thiết kế thì trả ở `unknown`.
 */
export function applyIndexes<T extends Pick<DataDesign, 'entities'>>(data: T, domain: DomainModel, decls: readonly IndexDecl[]): { data: T; unknown: string[] } {
  const unknown: string[] = [];
  const out = structuredClone(data);
  for (const d of decls) {
    const source = domain.entities.find((e) => e.code === d.entity);
    const entity = source ? out.entities.find((e) => e.name === entityName(source.code)) : undefined;
    const names = entity
      ? d.fields.map((name) => {
          if (entity.timestamps && (name === 'createdAt' || name === 'updatedAt')) return name;
          // Trường tham chiếu trong khung thêm "Id" (user → userId).
          return (entity.fields.find((f) => f.name === name) ?? entity.fields.find((f) => f.type === 'ref' && f.name === `${name}Id`))?.name;
        })
      : [];
    if (!entity || names.some((n) => !n)) {
      unknown.push(`${d.entity}: ${d.fields.join('+')}`);
      continue;
    }
    const cols = names as string[];
    const single = cols.length === 1 ? entity.fields.find((f) => f.name === cols[0]) : undefined;
    if (single) {
      if (!single.unique && single.type !== 'id') single.index = true;
    } else if (!(entity.indexes ?? []).some((i) => i.join() === cols.join())) entity.indexes = [...(entity.indexes ?? []), cols];
  }
  return { data: out, unknown };
}

/**
 * Chỉ mục mọi khung đều có, SRS không cần ghi (S2-143): bảng có ngày tạo thì đánh theo cách danh sách thường truy vấn -
 * của một người, mới nhất trước; lọc trạng thái, mới nhất trước; không có trạng thái thì theo ngày tạo. Khóa ngoại và cột
 * unique đã có sẵn. Cột đứng đầu chỉ mục ghép thì bỏ chỉ mục đơn của nó.
 */
export function withDefaultIndexes<T extends Pick<DataDesign, 'entities'>>(data: T): T {
  const out = structuredClone(data);
  const account = out.entities.find((e) => e.fields.some((f) => f.name === 'passwordHash'))?.name;
  for (const e of out.entities) {
    if (!e.timestamps) continue;
    const owners = e.fields.filter((f) => f.type === 'ref' && f.ref?.entity === account && !f.unique);
    const status = e.fields.filter((f) => f.type === 'enum' && f.enum !== 'Role' && isStatusName(f.name) && !f.unique);
    const indexes = [...(e.indexes ?? [])];
    for (const f of [...owners, ...status]) {
      if (!indexes.some((i) => i.join() === `${f.name},createdAt`)) indexes.push([f.name, 'createdAt']);
      f.index = false;
    }
    if (!status.length && !indexes.some((i) => i.join() === 'createdAt')) indexes.push(['createdAt']);
    if (indexes.length) e.indexes = indexes;
  }
  return out;
}

import type { AcceptanceTest, Blueprint } from '@aipco/blueprint';

/**
 * Máy tính seed (S2-93): kiểm số kỳ vọng của test API ngay lúc sinh, bằng code, chỉ khi suy ra CHẮC CHẮN từ seed; trường hợp
 * không chắc thì bỏ qua (không báo nhầm). Mỗi file spec (cùng scope + level) reset DB về seed trước khi chạy, test trong file
 * chạy tuần tự: có thao tác ghi (API ghi, hoặc bấm/điền/chọn trên giao diện) đứng trước (cùng test hoặc test trước cùng file) thì dữ liệu đã đổi, không kiểm.
 *
 * - Admin/staff xem danh sách của endpoint quản trị, không lọc (chỉ limit/page): số phần tử = min(số bản ghi seed, limit).
 * - Danh sách khác: số phần tử không vượt số bản ghi seed (có thể bị lọc).
 * - equals "i.field" / "data.i.field": field có trong seed thì giá trị phải có trong seed.
 * - Test luồng đúng gọi chi tiết "/x/:code" với mã cụ thể: mã phải có trong seed.
 */
export function seedIssues(bp: Blueprint, tests: AcceptanceTest[]): { id: string; message: string }[] {
  const issues: { id: string; message: string }[] = [];
  const dirtyFiles = new Set<string>();
  const ordered = [...tests].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const t of ordered) {
    const file = `${t.scope}/${t.level}`;
    let dirty = dirtyFiles.has(file);
    for (const s of t.steps) {
      // Thao tác trên giao diện (bấm, điền, chọn, phím) có thể ghi dữ liệu (vd. form tạo sản phẩm): coi như đã đổi.
      if (s.do === 'click' || s.do === 'fill' || s.do === 'select' || s.do === 'press' || s.do === 'upload') dirty = true;
      if (s.do !== 'request') continue;
      if (s.method !== 'GET') {
        dirty = true;
        continue;
      }
      if (dirty || !s.expect || s.expect.status < 200 || s.expect.status >= 300) continue;
      for (const message of checkGet(bp, t, s)) issues.push({ id: t.id, message });
    }
    if (dirty) dirtyFiles.add(file);
  }
  return issues;
}

type Get = Extract<AcceptanceTest['steps'][number], { do: 'request' }>;

const plural = (name: string) => {
  const w = name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
  return [w, w.endsWith('y') ? `${w.slice(0, -1)}ies` : w.endsWith('s') ? `${w}es` : `${w}s`];
};

function matchEndpoint(bp: Blueprint, path: string) {
  const clean = path.split('?')[0]!;
  const hits = bp.endpoints.filter((e) => e.method === 'GET' && new RegExp(`^${e.path.replace(/:[^/]+/g, '[^/]+')}$`).test(clean));
  // Ưu tiên endpoint nhiều đoạn tĩnh nhất (/products/featured hơn /products/:code).
  return hits.sort((a, b) => b.path.split('/').filter((x) => x && !x.startsWith(':')).length - a.path.split('/').filter((x) => x && !x.startsWith(':')).length)[0];
}

function entityOf(bp: Blueprint, e: { path: string; response: string }) {
  const names = bp.seed.records.map((r) => r.entity);
  const byResponse = names.filter((n) => new RegExp(`\\b${n}\\b`).test(e.response));
  if (byResponse.length === 1) return byResponse[0];
  const seg = e.path.split('/').filter((x) => x && !x.startsWith(':')).at(-1) ?? '';
  return names.find((n) => plural(n).includes(seg));
}

function checkGet(bp: Blueprint, t: AcceptanceTest, s: Get): string[] {
  const e = matchEndpoint(bp, s.path);
  if (!e) return [];
  const entity = entityOf(bp, e);
  const rows = entity ? bp.seed.records.find((r) => r.entity === entity)?.rows : undefined;
  if (!entity || !rows?.length) return [];
  const out: string[] = [];
  const query = new URLSearchParams(s.path.split('?')[1] ?? '');
  const onlyPaging = [...query.keys()].every((k) => k === 'limit' || k === 'page');
  const limit = query.has('limit') ? Number(query.get('limit')) : Infinity;
  const isList = !/:[^/]+$/.test(e.path);
  const sees = isList && onlyPaging && (s.as === 'admin' || s.as === 'staff') && e.auth !== 'public' && e.path.startsWith('/admin/') && (query.get('page') ?? '1') === '1';
  const exact = Math.min(rows.length, limit);
  const listKeys = e.paged ? ['data'] : [''];
  if (isList) {
    for (const [k, n] of Object.entries(s.expect!.length ?? {})) {
      if (!listKeys.includes(k)) continue;
      if (sees && n !== exact) out.push(`${s.path}: kỳ vọng ${n} phần tử nhưng seed có ${rows.length} ${entity}${Number.isFinite(limit) ? ` (limit ${limit})` : ''} và quản trị thấy hết: phải là ${exact}`);
      if (!sees && n > rows.length) out.push(`${s.path}: kỳ vọng ${n} phần tử nhưng seed chỉ có ${rows.length} ${entity}`);
    }
    const total = s.expect!.equals?.['meta.total'];
    if (e.paged && typeof total === 'number' && onlyPaging) {
      if (sees && total !== rows.length) out.push(`${s.path}: kỳ vọng meta.total ${total} nhưng seed có ${rows.length} ${entity}`);
      if (!sees && total > rows.length) out.push(`${s.path}: kỳ vọng meta.total ${total} nhưng seed chỉ có ${rows.length} ${entity}`);
    }
  } else if (t.polarity === 'happy') {
    const param = e.path.split('/').at(-1)!.slice(1);
    const value = decodeURIComponent(s.path.split('?')[0]!.split('/').at(-1)!);
    if (rows.some((r) => param in r) && !value.startsWith('{') && !rows.some((r) => String(r[param]) === value)) out.push(`${s.path}: ${param} "${value}" không có trong seed ${entity}`);
  }
  for (const [path, v] of Object.entries(s.expect!.equals ?? {})) {
    const m = (isList ? (e.paged ? /^data\.\d+\.(\w+)$/ : /^\d+\.(\w+)$/) : /^(\w+)$/).exec(path);
    if (!m || (typeof v !== 'string' && typeof v !== 'number')) continue;
    const field = m[1]!;
    if (!rows.some((r) => field in r)) continue;
    if (!rows.some((r) => r[field] === v)) out.push(`${s.path}: ${path} = ${JSON.stringify(v)} không có trong seed ${entity}.${field}`);
  }
  return out;
}

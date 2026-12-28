import type { Confirmed, Extracted, SpecRequirement } from '@aipco/contracts';

/**
 * Chọn phần tài liệu liên quan tới một lô thay vì gửi cả tài liệu cho mọi lô (L-50). Đo trên SRS 699 yêu cầu, 162 nghìn ký tự:
 * mức 80 nghìn ký tự vẫn chứa 103/105 đoạn mà các lỗ hổng thật từng trích dẫn. Tất định, không gọi AI.
 */
export const DOC_BUDGET_CHARS = 80_000;
/** Quy tắc BR gửi kèm một lô Phản biện: quy tắc của lô luôn có, còn chỗ thì thêm quy tắc gần nội dung nhất. */
export const RULE_BUDGET_CHARS = 25_000;

const DOC_CODE = /\b(?:FR|UC|US|BR|NFR|ENT|ST)-[\w]+/g;
const NEAR_NOTE = 'Đây là phần tài liệu liên quan tới lô này, không phải cả tài liệu. Không thấy một điều ở đây KHÔNG có nghĩa tài liệu không nói tới.';

/** Từ đơn và cặp từ liền nhau: tiếng Việt cần cặp từ mới phân biệt được nghĩa. */
function grams(text: string): Set<string> {
  const w = text.toLowerCase().match(/[\p{L}\p{N}_/-]{2,}/gu) ?? [];
  return new Set([...w, ...w.slice(1).map((x, i) => `${w[i]} ${x}`)]);
}

interface Pickable<T> { item: T; text: string; size: number }

/** Giữ mọi mục bắt buộc, rồi lấy mục gần nội dung `query` nhất (từ hiếm nặng hơn) tới khi đủ `budget` ký tự; trả đúng thứ tự gốc. */
export function pickRelevant<T>(items: Pickable<T>[], query: string, must: (x: Pickable<T>) => boolean, budget: number): T[] {
  if (items.reduce((n, x) => n + x.size, 0) <= budget) return items.map((x) => x.item);
  const all = items.map((x) => grams(x.text));
  const df = new Map<string, number>();
  for (const g of all) for (const k of g) df.set(k, (df.get(k) ?? 0) + 1);
  const q = grams(query);
  const ranked = items.map((x, i) => {
    let score = 0;
    for (const k of all[i]!) if (q.has(k)) score += Math.log(items.length / df.get(k)!);
    return { x, i, need: must(x), score: score / Math.sqrt(all[i]!.size + 5) };
  }).sort((a, b) => Number(b.need) - Number(a.need) || b.score - a.score || a.i - b.i);
  let used = 0;
  const kept = ranked.filter((r) => {
    if (!r.need && used + r.x.size > budget) return false;
    used += r.x.size;
    return true;
  });
  return kept.sort((a, b) => a.i - b.i).map((r) => r.x.item);
}

/** Tài liệu cho một lô: đoạn nêu cùng mã (FR-15, UC-03…) với chức năng của lô luôn có, phần còn lại theo độ gần. */
export function docsFor(x: Extracted, query: string, budget = DOC_BUDGET_CHARS): Extracted & { ghiChu?: string } {
  const codes = new Set(query.match(DOC_CODE) ?? []);
  const items = x.items.map((i) => {
    const text = [i.source.section, i.action, ...i.data, ...i.constraints, i.quote].join(' ');
    return { item: i, text, size: JSON.stringify([i.role, i.action, i.data, i.constraints, i.source.loc]).length + (i.flags.length ? i.note.length : 0) + 60 };
  });
  const kept = pickRelevant(items, query, (p) => (p.text.match(DOC_CODE) ?? []).some((c) => codes.has(c)), budget);
  return kept.length === x.items.length ? x : { ...x, items: kept, ghiChu: NEAR_NOTE };
}

/** Nội dung của lô để chọn tài liệu: chức năng (có mã FR trong mô tả), requirement và phần thêm. */
export function batchQuery(features: Confirmed['features'], reqs: SpecRequirement[] = [], extra: string[] = []): string {
  return [...features.map((f) => `${f.name} ${f.description} ${f.module}`), ...reqs.map((r) => JSON.stringify(r)), ...extra].join('\n');
}

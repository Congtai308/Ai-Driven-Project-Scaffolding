import type { AcceptanceTest, Blueprint } from '@aipco/blueprint';
import { stableJson } from '../../util';

/**
 * Chốt chặn bằng code khi Agent Test sửa test trượt lúc build (S2-93). Agent Test là bên viết test nên không được tự quyết
 * "test sai" chỉ bằng lời: bản sửa phải giữ nguyên hành động, chỉ đổi kỳ vọng, và mỗi giá trị kỳ vọng mới phải có trong câu
 * căn cứ trích nguyên văn từ đặc tả (requirement, quy tắc BR, API) hoặc khớp seed. Không gọi AI.
 */

/** Căn cứ Agent Test đưa ra cho một test sửa. */
export interface FixBasis {
  source: 'requirement' | 'rule' | 'api' | 'seed';
  /** Mã requirement (R24), quy tắc (BR-03), endpoint id, hoặc tên entity của seed. */
  ref: string;
  /** Câu trích nguyên văn. */
  quote: string;
}

/** Tối đa phần test được Agent Test sửa trong cả dự án; vượt thì phần vượt coi là code sai (hoặc hỏi người dùng). */
export const MAX_FIXED_SHARE = 0.2;

const norm = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
const digits = (s: string) => s.replace(/[.,\s]/g, '');

/** Trường kỳ vọng của từng loại bước: chỉ các trường này được đổi. */
const EXPECT_FIELDS: Record<string, string[]> = {
  request: ['expect'],
  expectText: ['text'],
  expectContains: ['text'],
  expectEveryContains: ['text'],
  expectCount: ['count'],
  expectUrl: ['path'],
};
export const without = (step: Record<string, unknown>) => {
  const keys = EXPECT_FIELDS[String(step.do)] ?? [];
  return stableJson(Object.fromEntries(Object.entries(step).filter(([k]) => !keys.includes(k))));
};
/** Lá (chuỗi, số, boolean) của một giá trị, theo đường dẫn. */
const leaves = (v: unknown, path = ''): [string, string][] => {
  if (v === null || v === undefined) return [];
  if (typeof v === 'object') return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) => leaves(x, `${path}.${k}`));
  return [[path, String(v)]];
};
const expectLeaves = (t: AcceptanceTest) =>
  new Map(t.steps.flatMap((s, i) => (EXPECT_FIELDS[s.do] ?? []).flatMap((k) => leaves((s as Record<string, unknown>)[k], `${i}.${k}`))));

/** Giá trị code thật trả về, đọc từ lỗi Playwright ("Received: …"). */
export function receivedOf(error: string): string[] {
  return [...error.matchAll(/^\s*Received(?: string| value| array)?:\s*(.+)$/gm)].map((m) => m[1]!.trim().replace(/^["'](.*)["']$/, '$1'));
}

function haystack(bp: Blueprint, b: FixBasis): string | null {
  const text = (o: unknown) => `${leaves(o).map(([, v]) => v).join('\n')}\n${JSON.stringify(o)}`;
  if (b.source === 'requirement') {
    const r = bp.requirements.find((x) => x.id === b.ref);
    return r ? text(r) : null;
  }
  if (b.source === 'rule') {
    const r = (bp.businessRules ?? []).find((x) => x.code === b.ref);
    return r ? text(r) : null;
  }
  if (b.source === 'api') {
    const e = bp.endpoints.find((x) => x.id === b.ref);
    return e ? text(e) : null;
  }
  const rec = bp.seed.records.find((x) => x.entity === b.ref);
  return rec ? text(rec.rows) : null;
}

/** Số bản ghi seed của entity khớp câu căn cứ (cả bảng, và các dòng có chứa câu): con số hợp lệ cho kỳ vọng đếm. */
function seedCounts(bp: Blueprint, b: FixBasis): Set<string> {
  const rows = bp.seed.records.find((x) => x.entity === b.ref)?.rows ?? [];
  const q = norm(b.quote).replace(/\s/g, '');
  return new Set([rows.length, rows.filter((r) => norm(JSON.stringify(r)).replace(/\s/g, '').includes(q)).length].map(String));
}

/** Kiểm một bản sửa test của Agent Test. */
export function guardFix(orig: AcceptanceTest, fixed: AcceptanceTest, basis: FixBasis, ctx: { bp: Blueprint; received?: string[] }): { ok: true } | { ok: false; reason: string } {
  if (orig.steps.length !== fixed.steps.length || orig.steps.some((s, i) => without(s as Record<string, unknown>) !== without(fixed.steps[i] as Record<string, unknown>))) {
    return { ok: false, reason: 'Bản sửa đổi hành động của test (bước, đường dẫn, testid, vai trò, dữ liệu gửi); chỉ được đổi giá trị kỳ vọng' };
  }
  const hay = haystack(ctx.bp, basis);
  if (hay === null) return { ok: false, reason: `Căn cứ dẫn tới ${basis.ref} không có trong đặc tả` };
  if (!norm(hay).includes(norm(basis.quote)) && !norm(hay).replace(/\s/g, '').includes(norm(basis.quote).replace(/\s/g, ''))) {
    return { ok: false, reason: `Câu căn cứ không có nguyên văn trong ${basis.ref}: "${basis.quote.slice(0, 120)}"` };
  }
  const before = expectLeaves(orig);
  const changed = [...expectLeaves(fixed)].filter(([k, v]) => before.get(k) !== v).map(([, v]) => v);
  const quote = norm(basis.quote);
  const quoteNums = new Set((basis.quote.match(/\d[\d.,]*/g) ?? []).map(digits));
  const counts = basis.source === 'seed' ? seedCounts(ctx.bp, basis) : new Set<string>();
  const unsupported = changed.filter((v) => {
    if (/^-?\d+(\.\d+)?$/.test(v)) return !quoteNums.has(digits(v)) && !counts.has(v);
    return !quote.includes(norm(v));
  });
  if (!unsupported.length) return { ok: true };
  const copied = unsupported.filter((v) => (ctx.received ?? []).some((r) => norm(r) === norm(v)));
  return {
    ok: false,
    reason: copied.length
      ? `Giá trị kỳ vọng mới ${copied.join(', ')} chép theo code đang trả về, không có trong căn cứ đặc tả`
      : `Giá trị kỳ vọng mới ${unsupported.join(', ')} không có trong câu căn cứ`,
  };
}

/**
 * Trần số test được sửa (cộng dồn cả dự án): tối đa MAX_FIXED_SHARE tổng số test, ít nhất 1. Test đã sửa ở lần trước sửa
 * lại không tính thêm. Trả phần được sửa và phần vượt trần.
 */
export function capFixes(ids: string[], o: { alreadyFixed: number; total: number; previous?: string[] }): { keep: string[]; over: string[] } {
  const prev = new Set(o.previous ?? []);
  let room = Math.max(1, Math.floor(MAX_FIXED_SHARE * o.total)) - o.alreadyFixed;
  const keep: string[] = [];
  const over: string[] = [];
  for (const id of ids) {
    if (prev.has(id)) keep.push(id);
    else if (room > 0) {
      keep.push(id);
      room--;
    } else over.push(id);
  }
  return { keep, over };
}

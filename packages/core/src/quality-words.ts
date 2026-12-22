/**
 * Một danh sách từ chất lượng cho mọi cổng (S2-93): G1 (đơn nghĩa, ISO/IEC/IEEE 29148), cổng Tiêu chí chấp nhận và Thiết kế
 * (bannedIn), Validator gói (AMBIGUOUS). Sửa danh sách ở đây thì mọi cổng đổi cùng nhau, không lệch.
 *
 * - BANNED_WORDS: chữ Validator gói cấm trong tài liệu sinh ra (lỗi, chặn khung).
 * - VAGUE_WORDS: thêm các từ mơ hồ G1 chấm điểm. Thứ tự giữ nguyên vì prompt Spec liệt kê đúng danh sách này.
 */
export const BANNED_WORDS = ['tùy chọn', 'TBD', 'TODO', 'nếu cần', 'v.v'] as const;

export const VAGUE_WORDS = [
  'nhanh', 'nhanh chóng', 'dễ dùng', 'dễ sử dụng', 'thân thiện', 'phù hợp', 'hợp lý', 'tối ưu', 'hiệu quả', 'linh hoạt',
  'đẹp', 'đơn giản', 'v.v', 'nếu cần', 'một số', 'khoảng', 'tương đối', 'mạnh mẽ', 'hiện đại', 'tiện lợi',
  // Validator bộ khung (cổng G3) cũng cấm các từ này trong tài liệu sinh ra: bắt sớm ở G1, gửi đúng Spec sửa.
  'tùy chọn', 'TBD', 'TODO',
] as const;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Biểu thức một từ theo ranh giới chữ Unicode (không bắt "nhanh" trong "thanh"). */
export const wordSource = (w: string) => `(?:^|[^\\p{L}])${esc(w)}(?=$|[^\\p{L}])`;
const compile = (ws: readonly string[]) => ws.map((w) => ({ w, re: new RegExp(wordSource(w), 'iu') }));
const BANNED_RE = compile(BANNED_WORDS);
const VAGUE_RE = compile(VAGUE_WORDS);

/** Các từ trong danh sách xuất hiện trong text, theo thứ tự danh sách, không trùng. */
export function findWords(text: string, level: 'banned' | 'vague'): string[] {
  return (level === 'banned' ? BANNED_RE : VAGUE_RE).filter((x) => x.re.test(text)).map((x) => x.w);
}

/**
 * Tên requirement gộp nhiều hành vi (đơn nhất, 29148): nối bằng "và", "hoặc" hay ";". Dấu "/" và "," không tính:
 * "Đăng nhập / đăng xuất", "Thêm sản phẩm, danh mục" là một chức năng, trước đây bị trừ điểm nhầm.
 */
export function multiAction(title: string): boolean {
  return /\s(và|hoặc)\s|;/u.test(title);
}

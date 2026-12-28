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
/**
 * Từ chỉ mơ hồ trong một số ngữ cảnh (L-49, chạy thật 23/12: 22/22 phát hiện là bắt nhầm):
 * - "khoảng" chỉ mơ hồ khi ước lượng số ("khoảng 5 giây"); "khoảng trắng", "khoảng ngày", "ngoài khoảng 1 đến 10" là chữ chính xác.
 * - "một số" chỉ mơ hồ khi là lượng từ ("một số trang"); "bấm một số trên bảng" là một con số.
 */
const IN_CONTEXT: Partial<Record<string, string>> = {
  'khoảng': '(?:^|[^\\p{L}])(?<!(?:trong|ngoài|từ|thuộc)\\s)khoảng\\s+(?:chừng\\s+)?\\d[\\d.,]*(?![\\d.,]*\\s*(?:đến|tới|[–-])\\s*\\d)',
  'một số': '(?:^|[^\\p{L}])một số\\s+(?!(?:trên|trong|ở|để|từ|nguyên|dương|điện thoại|bất kỳ)(?!\\p{L}))\\p{L}',
};
const compile = (ws: readonly string[]) => ws.map((w) => ({ w, re: new RegExp(IN_CONTEXT[w] ?? wordSource(w), 'iu') }));
const BANNED_RE = compile(BANNED_WORDS);
const VAGUE_RE = compile(VAGUE_WORDS);

/** Các từ trong danh sách xuất hiện trong text, theo thứ tự danh sách, không trùng. */
export function findWords(text: string, level: 'banned' | 'vague'): string[] {
  return (level === 'banned' ? BANNED_RE : VAGUE_RE).filter((x) => x.re.test(text)).map((x) => x.w);
}

/** Động từ mở đầu một hành vi riêng ở vế sau của tên requirement. */
const ACTIONS = ['thêm', 'sửa', 'xóa', 'tạo', 'hủy', 'gửi', 'duyệt', 'xuất', 'in', 'cập nhật', 'đăng ký', 'đăng nhập', 'đăng xuất', 'đặt', 'thanh toán', 'xem', 'tải', 'lưu', 'nhập', 'đổi', 'khóa', 'mở', 'ẩn', 'hiện', 'hiển thị', 'gắn', 'trả lời', 'chuyển', 'hoàn', 'chọn', 'kiểm', 'tính', 'thông báo', 'từ chối', 'xác nhận'];
const ACTION_RE = new RegExp(`^(?:${ACTIONS.join('|')})(?!\\p{L})`, 'iu');
/** Một động từ điều khiển cả hai vế ("Chặn sửa và xóa nhật ký") là một hành vi. */
const GOVERNS_RE = /^(?:chặn|cấm|không cho|cho phép|kiểm|yêu cầu|ghi nhật ký)(?!\p{L})/iu;

/**
 * Tên requirement gộp nhiều hành vi (đơn nhất, 29148): ";" hoặc hai hành động nối bằng "và", "hoặc". Dấu "/" và "," không
 * tính ("Đăng nhập / đăng xuất" là một chức năng). Nối hai danh từ ("Sửa họ tên và số điện thoại"), hai điều kiện ("khi còn
 * hạn và đủ tiền") hay cặp tìm/lọc, bật/tắt là một hành vi: tách ra chỉ làm phình số requirement (L-49).
 */
export function multiAction(title: string): boolean {
  if (title.includes(';')) return true;
  if (GOVERNS_RE.test(title.trim())) return false;
  const [first, ...rest] = title.split(/\s(?:và|hoặc)\s/u);
  if (/\s(?:khi|nếu|theo)\s/u.test(first!)) return false;
  return rest.some((p) => ACTION_RE.test(p.trim()));
}

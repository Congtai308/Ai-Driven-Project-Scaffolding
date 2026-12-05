import { z } from 'zod';

/**
 * Bộ tri thức (M10, SRS mục 2.3 đầu vào "bộ tri thức"): chức năng bắt buộc, vai trò thường gặp và yêu cầu phi chức năng
 * mặc định theo loại hệ thống. Spec Agent dùng để không bỏ sót chức năng. Loại có sẵn nằm trong mã; loại "Của tôi" lưu ở
 * globalStorage/knowledge.json. Khi tạo dự án, loại đã chọn được chép vào .aipso/input/knowledge.json (dự án tự chứa).
 */

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

/** Mã từ tên: bỏ dấu, chữ thường, nối bằng dấu gạch. */
export const knowledgeId = (name: string) => fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'loai-he-thong';

const Name = z.string().trim().min(2, 'Tên loại hệ thống dài 2–60 ký tự').max(60, 'Tên loại hệ thống dài 2–60 ký tự');

export const KnowledgeSystem = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,59}$/, 'Mã chỉ gồm chữ thường không dấu, số và dấu gạch'),
  name: Name,
  /** Sao chép từ loại nào (hiện "sao chép từ …" ở M10). */
  copiedFrom: z.string().max(60).nullable(),
  features: z
    .array(z.string().trim().min(2, 'Mỗi chức năng dài 2–80 ký tự').max(80, 'Mỗi chức năng dài 2–80 ký tự'))
    .min(1, 'Cần ít nhất một chức năng bắt buộc')
    .max(60, 'Tối đa 60 chức năng bắt buộc')
    .refine((xs) => new Set(xs.map(fold)).size === xs.length, 'Chức năng bắt buộc bị trùng'),
  roles: z.array(z.object({ name: z.string().trim().min(1).max(40), does: z.string().trim().max(120) })).max(12, 'Tối đa 12 vai trò'),
  nfr: z.array(z.object({ label: z.string().trim().min(1).max(80), value: z.string().trim().min(1).max(60) })).max(20, 'Tối đa 20 yêu cầu phi chức năng'),
});
export type KnowledgeSystem = z.infer<typeof KnowledgeSystem>;

/** globalStorage/knowledge.json và file Xuất/Nhập: chỉ các loại "Của tôi". */
export const KnowledgeFile = z
  .object({ schemaVersion: z.literal(1), systems: z.array(KnowledgeSystem).max(50, 'Tối đa 50 loại hệ thống') })
  .refine((f) => new Set(f.systems.map((s) => fold(s.name))).size === f.systems.length, 'Hai loại hệ thống trùng tên')
  .refine((f) => new Set(f.systems.map((s) => s.id)).size === f.systems.length, 'Hai loại hệ thống trùng mã');
export type KnowledgeFile = z.infer<typeof KnowledgeFile>;

const roles = (...xs: [string, string][]) => xs.map(([name, does]) => ({ name, does }));
const nfr = (...xs: [string, string][]) => xs.map(([label, value]) => ({ label, value }));
const ACCOUNT = ['Đăng ký, đăng nhập', 'Quên mật khẩu', 'Phân quyền theo vai trò'];

/** Loại có sẵn (chỉ đọc; sao chép để sửa). */
export const BUILTIN_KNOWLEDGE: readonly KnowledgeSystem[] = [
  {
    id: 'ban-hang', name: 'Bán hàng', copiedFrom: null,
    features: ['Xem sản phẩm theo danh mục', 'Tìm và lọc sản phẩm', 'Chi tiết sản phẩm', 'Giỏ hàng', 'Đặt hàng', 'Thanh toán', 'Đơn của tôi', 'Hủy đơn', 'Quản lý sản phẩm, giá', 'Quản lý tồn kho', 'Quản lý đơn hàng', 'Doanh thu theo ngày', ...ACCOUNT, 'Nhật ký thao tác'],
    roles: roles(['Khách', 'xem, đặt hàng, xem đơn'], ['Nhân viên', 'xử lý đơn, cập nhật tồn kho'], ['Quản trị', 'sản phẩm, giá, doanh thu, tài khoản']),
    nfr: nfr(['Số người dùng cùng lúc', '200'], ['Thời gian phản hồi API', 'dưới 500 ms'], ['Phiên đăng nhập', '8 giờ'], ['Giới hạn tần suất', '60 lần/phút']),
  },
  {
    id: 'ban-hang-do-uong', name: 'Bán hàng đồ uống', copiedFrom: 'Bán hàng',
    features: ['Xem menu theo danh mục', 'Đặt món mang đi', 'Hẹn giờ lấy', 'Giỏ hàng', 'Thanh toán', 'Đơn của tôi', 'Hủy đơn', 'Nhân viên nhận đơn', 'Báo pha xong', 'Quản lý menu, giá', 'Hết món', 'Doanh thu theo ngày', 'Món bán chạy', ...ACCOUNT, 'Nhật ký thao tác'],
    roles: roles(['Khách', 'đặt món, xem đơn'], ['Nhân viên', 'nhận đơn, báo pha xong'], ['Chủ quán', 'menu, giá, doanh thu']),
    nfr: nfr(['Số người dùng cùng lúc', '200'], ['Thời gian phản hồi API', 'dưới 500 ms'], ['Phiên đăng nhập', '8 giờ'], ['Giới hạn tần suất', '60 lần/phút']),
  },
  {
    id: 'dat-lich-hen', name: 'Đặt lịch hẹn', copiedFrom: null,
    features: ['Xem dịch vụ', 'Xem lịch trống', 'Đặt lịch hẹn', 'Đổi lịch hẹn', 'Hủy lịch hẹn', 'Lịch hẹn của tôi', 'Nhắc lịch', 'Quản lý dịch vụ, giá', 'Quản lý ca làm việc', 'Xác nhận lịch hẹn', ...ACCOUNT],
    roles: roles(['Khách', 'đặt, đổi, hủy lịch'], ['Nhân viên', 'xem lịch, xác nhận, ghi chú'], ['Quản lý', 'dịch vụ, ca làm, báo cáo']),
    nfr: nfr(['Số người dùng cùng lúc', '100'], ['Thời gian phản hồi API', 'dưới 500 ms'], ['Không trùng lịch', 'kiểm khi đặt'], ['Phiên đăng nhập', '8 giờ']),
  },
  {
    id: 'quan-ly-noi-bo', name: 'Quản lý nội bộ', copiedFrom: null,
    features: ['Quản lý nhân viên', 'Phòng ban', 'Chấm công', 'Nghỉ phép', 'Duyệt đơn', 'Công việc được giao', 'Thông báo nội bộ', 'Tài liệu nội bộ', 'Báo cáo theo tháng', ...ACCOUNT, 'Nhật ký thao tác'],
    roles: roles(['Nhân viên', 'chấm công, xin nghỉ, xem việc'], ['Trưởng nhóm', 'giao việc, duyệt đơn'], ['Quản trị', 'nhân sự, phòng ban, báo cáo']),
    nfr: nfr(['Số người dùng cùng lúc', '100'], ['Thời gian phản hồi API', 'dưới 500 ms'], ['Phiên đăng nhập', '8 giờ'], ['Lưu nhật ký', '12 tháng']),
  },
  {
    id: 'hoc-tap-truc-tuyen', name: 'Học tập trực tuyến', copiedFrom: null,
    features: ['Xem khóa học', 'Đăng ký khóa học', 'Học bài giảng', 'Làm bài kiểm tra', 'Chấm điểm tự động', 'Tiến độ học', 'Chứng chỉ', 'Hỏi đáp', 'Quản lý khóa học', 'Quản lý bài giảng', 'Thống kê học viên', ...ACCOUNT],
    roles: roles(['Học viên', 'học, làm bài, xem tiến độ'], ['Giảng viên', 'bài giảng, bài kiểm tra, trả lời'], ['Quản trị', 'khóa học, tài khoản, thống kê']),
    nfr: nfr(['Số người dùng cùng lúc', '300'], ['Thời gian phản hồi API', 'dưới 500 ms'], ['Phiên đăng nhập', '24 giờ'], ['Dung lượng tệp tải lên', 'tối đa 20 MB']),
  },
  {
    id: 'tin-tuc-noi-dung', name: 'Tin tức, nội dung', copiedFrom: null,
    features: ['Xem bài viết theo chuyên mục', 'Tìm bài viết', 'Chi tiết bài viết', 'Bình luận', 'Viết bài', 'Duyệt bài', 'Lên lịch đăng', 'Quản lý chuyên mục', 'Bài nổi bật', ...ACCOUNT],
    roles: roles(['Độc giả', 'đọc, tìm, bình luận'], ['Biên tập viên', 'viết, sửa bài'], ['Quản trị', 'duyệt bài, chuyên mục, tài khoản']),
    nfr: nfr(['Số người dùng cùng lúc', '500'], ['Thời gian phản hồi trang', 'dưới 1 giây'], ['Phiên đăng nhập', '8 giờ'], ['Giới hạn tần suất', '60 lần/phút']),
  },
];

/** Tìm loại theo tên (không phân biệt dấu, hoa thường): "Của tôi" trước, rồi có sẵn. */
export function findKnowledge(name: string, mine: readonly KnowledgeSystem[]): KnowledgeSystem | null {
  const n = fold(name);
  return mine.find((k) => fold(k.name) === n) ?? BUILTIN_KNOWLEDGE.find((k) => fold(k.name) === n) ?? null;
}

/** Tên chưa dùng (so với có sẵn và của tôi): "X", "X (nhập 2)", "X (nhập 3)"… */
export function freeName(base: string, taken: Iterable<string>, tag = 'nhập'): string {
  const used = new Set([...taken].map(fold));
  if (!used.has(fold(base))) return base;
  for (let i = 2; ; i++) {
    const n = `${base} (${tag} ${i})`.slice(0, 60);
    if (!used.has(fold(n))) return n;
  }
}

/** Mã chưa dùng: id, id-2, id-3… */
export function freeId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) if (!used.has(`${base.slice(0, 55)}-${i}`)) return `${base.slice(0, 55)}-${i}`;
}

/** Gộp loại nhập vào "Của tôi": trùng tên với có sẵn hoặc của tôi thì đổi tên, mã luôn không trùng. */
export function mergeKnowledge(mine: readonly KnowledgeSystem[], incoming: readonly KnowledgeSystem[]): KnowledgeSystem[] {
  const out = [...mine];
  for (const k of incoming) {
    const name = freeName(k.name, [...BUILTIN_KNOWLEDGE, ...out].map((x) => x.name));
    const id = freeId(knowledgeId(name), [...BUILTIN_KNOWLEDGE, ...out].map((x) => x.id));
    out.push({ ...k, name, id });
  }
  return out;
}

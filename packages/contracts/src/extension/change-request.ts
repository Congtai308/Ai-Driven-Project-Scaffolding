import type { DomainModel } from './artifacts.js';

/**
 * Yêu cầu gõ ở M11 có thể đổi nghiệp vụ (vd. "thêm size XL") chứ không chỉ giao diện. Agent UX/UI chỉ sửa mockup,
 * nên yêu cầu loại này phải về chủ dữ liệu (Spec, Mô hình nghiệp vụ) bằng phiếu, sửa tại nguồn (SRS mục 2.2).
 * Nhận diện không dùng AI: có động từ thay đổi và nhắc tới khái niệm của đề. Người dùng luôn được hỏi lại trước khi mở phiếu.
 */

const fold = (s: string) =>
  ` ${s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;

/** Động từ thay đổi (đã bỏ dấu). */
const CHANGE_VERBS = ['them', 'bot', 'bo', 'xoa', 'doi', 'thay', 'sua', 'cho phep', 'khong cho', 'tang', 'giam', 'chi nhan', 'bat buoc', 'gioi han'];
/** Khái niệm nghiệp vụ chung, có mặt ở mọi đề. */
const GENERIC_TERMS = ['chức năng', 'quy tắc', 'vai trò', 'phân quyền', 'trạng thái', 'trường dữ liệu', 'tối đa', 'tối thiểu', 'giới hạn', 'bắt buộc'];

/** Từ khóa nghiệp vụ của đề: tên thực thể, nhãn trường, trạng thái, vai trò (đủ dài để không khớp nhầm). */
export function businessTermsOf(domain: Pick<DomainModel, 'entities' | 'roles' | 'states'>): string[] {
  const terms = [
    ...domain.entities.flatMap((e) => [e.name, ...e.fields.map((f) => f.label)]),
    ...domain.states.flatMap((s) => s.states),
    ...domain.roles.map((r) => r.name),
  ];
  return [...new Set(terms.map((t) => t.trim()).filter((t) => fold(t).trim().length >= 3))];
}

/** Từ khóa nghiệp vụ mà yêu cầu nhắc tới cùng một động từ thay đổi; null = chỉ về giao diện. */
export function businessChangeHint(text: string, terms: readonly string[]): string | null {
  const t = fold(text);
  if (!CHANGE_VERBS.some((v) => t.includes(` ${v} `))) return null;
  return [...terms, ...GENERIC_TERMS].find((x) => t.includes(fold(x))) ?? null;
}

/** Nội dung phiếu gửi Spec và Mô hình nghiệp vụ khi người dùng xác nhận đổi nghiệp vụ ở M11. */
export function changeTicketDetail(text: string): string {
  return (
    `Người dùng yêu cầu ở màn duyệt giao diện (M11): "${text}". Người dùng đã xác nhận đây là thay đổi nghiệp vụ, ` +
    'ưu tiên hơn tài liệu yêu cầu gốc. Cập nhật requirement, ràng buộc, trường dữ liệu, giá trị enum và quy tắc liên quan ' +
    'cho khớp yêu cầu này; giữ nguyên mã chuẩn (R-, ENT-, BR-, ST-) của phần không đổi.'
  );
}

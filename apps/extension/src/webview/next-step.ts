/** Thanh "Bước tiếp theo" (S2-150): một nút chính cho màn thiếu nút, hoặc nút nằm tít cuối trang. */
import type { ProjectView } from '@aipco/contracts';
import { icon } from './art.js';
import { testCriteria, verdict } from './criteria.js';

export const nextBar = (text: string, label: string, attr: string): string =>
  `<div class="nx-bar"><div><small>Bước tiếp theo</small><b>${text}</b></div><button type="button" class="cta" ${attr}>${icon('play')}${label}</button></div>`;

/** Tổng quan của web đã build xong; chưa xong thì đã có nút Build ở đầu trang. */
export function overviewNext(v: ProjectView): string {
  const done = (v.build?.parts ?? []).some((p) => p.part === '_integration' && p.g4.passed);
  if (!done || v.busy) return '';
  if (!v.testRun) return nextBar('Web đã build xong. Kiểm lại toàn bộ trước khi đưa cho người khác.', 'Chạy kiểm thử', 'data-action="handover.test"');
  if (verdict(testCriteria(v)) === 'fail') return nextBar('Có tiêu chí kiểm thử chưa đạt.', 'Xem tiêu chí', 'data-ptab="test"');
  if (v.deploy?.state === 'busy') return '';
  if (v.deploy?.state !== 'on') return nextBar('Kiểm thử không có lỗi. Đóng gói để người khác dùng được.', 'Deploy', 'data-action="build.deploy"');
  const made = v.docs?.guide && !v.docs.guide.stale;
  return nextBar('Web đang chạy. Giao kèm tài liệu cho người dùng.', made ? 'Mở hướng dẫn sử dụng' : 'Xuất hướng dẫn sử dụng', `data-action="handover.${made ? 'open' : 'make'}" data-kind="guide"`);
}

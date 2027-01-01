/** Tiêu chí kiểm thử một web do AIPSO làm (S2-150): dựa vào đâu, ngưỡng nào đạt, kết quả hiện tại. Không dùng AI chấm. */
import type { ProjectView } from '@aipco/contracts';

export interface Criterion { id: string; name: string; basis: string; threshold: string; result: string; pass: boolean | null; optional?: boolean }

const G1 = 85;
const ratio = (ok: number, all: number) => `${ok}/${all}`;

export function testCriteria(v: ProjectView): Criterion[] {
  const parts = v.build?.parts ?? [];
  const integ = parts.find((p) => p.part === '_integration');
  const val = v.scaffold?.validator;
  const g3 = v.g3?.steps ?? [];
  const acc = [...parts].reverse().map((p) => p.g4.acceptance).find(Boolean);
  const run = v.testRun?.steps ?? [];
  const all = (ok: number, n: number) => (n ? ok === n : null);
  const g4ok = parts.filter((p) => p.g4.passed).length;
  const runOk = run.filter((s) => s.ok).length;
  const g3ok = g3.filter((s) => s.ok).length;
  return [
    { id: 'g1', name: 'G1 · Chất lượng yêu cầu', basis: 'Luật ISO/IEC/IEEE 29148, code chấm từng yêu cầu', threshold: `từ ${G1}/100`, result: v.review ? `${Math.round(v.review.score)}/100` : 'chưa chấm', pass: v.review ? v.review.score >= G1 : null },
    { id: 'spec', name: 'Bản thiết kế nhất quán', basis: 'Validator so chéo yêu cầu, bảng dữ liệu, API, trang', threshold: '0 lỗi', result: val ? `${val.errors} lỗi, ${val.warnings} cảnh báo` : 'chưa có khung', pass: val ? val.errors === 0 : null },
    { id: 'g3', name: 'G3 · Khung chạy được', basis: 'Mã thoát của lệnh cài, lint, typecheck, build, test, health', threshold: 'mọi bước đạt', result: g3.length ? ratio(g3ok, g3.length) : 'chưa chạy', pass: all(g3ok, g3.length) },
    { id: 'g4', name: 'G4 · Từng phần đã build', basis: 'Lint, typecheck, build, test sau mỗi phần', threshold: 'mọi phần đạt', result: parts.length ? `${ratio(g4ok, parts.length)} phần` : 'chưa build', pass: integ ? g4ok === parts.length : null },
    { id: 'hdsd', name: 'Tài liệu hướng dẫn trong web', basis: 'Đối chiếu tiêu đề của docs/HDSD.md', threshold: 'không thiếu mục', result: integ ? (integ.g4.hdsdMissing.length ? `thiếu ${integ.g4.hdsdMissing.join(', ')}` : 'đủ') : 'chưa build', pass: integ ? integ.g4.hdsdMissing.length === 0 : null },
    { id: 'now', name: 'Chạy lại trên mã hiện tại', basis: 'Mã thoát của lint, typecheck, build, test (nút Chạy kiểm thử)', threshold: '4/4 đạt', result: run.length ? ratio(runOk, run.length) : 'chưa chạy', pass: all(runOk, run.length), optional: true },
    { id: 'acceptance', name: 'Test nghiệm thu (tùy chọn)', basis: 'Playwright, sinh từ tiêu chí Given-When-Then trước khi có code', threshold: '100% test đạt', result: acc ? ratio(acc.passed, acc.total) : 'không bật', pass: acc ? acc.ok : null, optional: true },
    { id: 'ui', name: 'Giao diện', basis: 'Người dùng duyệt mockup (người chấm, không phải máy)', threshold: 'đã duyệt', result: v.uiApproved ? 'đã duyệt' : 'chưa duyệt', pass: v.uiApproved ? true : null, optional: true },
  ];
}

/** fail: có tiêu chí trượt; missing: tiêu chí bắt buộc chưa chạy; pass: còn lại. */
export function verdict(list: Criterion[]): 'pass' | 'fail' | 'missing' {
  if (list.some((c) => c.pass === false)) return 'fail';
  return list.some((c) => !c.optional && c.pass === null) ? 'missing' : 'pass';
}
export const VERDICT_TEXT = { pass: 'ĐẠT', fail: 'KHÔNG ĐẠT', missing: 'CHƯA ĐỦ DỮ LIỆU' } as const;

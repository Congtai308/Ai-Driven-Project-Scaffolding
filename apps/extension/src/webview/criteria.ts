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
    ...(v.seo ? [{ id: 'seo', name: 'Chuẩn SEO', basis: 'Web có tiêu đề riêng từng trang, sơ đồ trang; ảnh có chữ mô tả (code đọc mã nguồn)', threshold: 'có đủ', result: !v.seo.ready ? 'chưa có' : v.seo.noAlt.length ? `thiếu mô tả ảnh ở ${v.seo.noAlt.length} trang` : 'đạt', pass: v.seo.ready ? v.seo.noAlt.length === 0 : null, optional: true }] : []),
    { id: 'ui', name: 'Giao diện', basis: 'Người dùng duyệt mockup (người chấm, không phải máy)', threshold: 'đã duyệt', result: v.uiApproved ? 'đã duyệt' : 'chưa duyệt', pass: v.uiApproved ? true : null, optional: true },
  ];
}

/** fail: có tiêu chí trượt; missing: tiêu chí bắt buộc chưa chạy; pass: còn lại. */
export function verdict(list: Criterion[]): 'pass' | 'fail' | 'missing' {
  if (list.some((c) => c.pass === false)) return 'fail';
  return list.some((c) => !c.optional && c.pass === null) ? 'missing' : 'pass';
}
export const VERDICT_PASS = { pass: true, fail: false, missing: null } as const;
export const VERDICT_TEXT = { pass: 'ĐẠT', fail: 'KHÔNG ĐẠT', missing: 'CHƯA ĐỦ DỮ LIỆU' } as const;

export interface TestQuestion { q: string; res: string; pass: boolean | null; check: string; when: string; tech: string }

/** Gộp tiêu chí thành câu hỏi cho người không rành kỹ thuật (S2-151); mỗi tiêu chí thuộc đúng một câu nên không câu nào che lỗi. */
export function testQuestions(list: Criterion[]): TestQuestion[] {
  const by = new Map(list.map((c) => [c.id, c]));
  const word = (c: Criterion, ok: string) => (c.pass === null ? 'Chưa thử' : c.pass ? ok : c.result);
  const parts = (c: Criterion) => (c.pass === null ? 'Chưa làm' : `${c.pass ? 'Đủ' : 'Mới đạt'} ${c.result}`);
  const groups: [string, string[], (c: Criterion) => string, string, string, string][] = [
    ['Yêu cầu có rõ ràng không?', ['g1', 'spec'], (c) => (c.pass === null ? 'Chưa chấm' : `${c.result} điểm`), 'Từng yêu cầu viết có đủ ý, không hiểu được hai kiểu, và thử được.', `Được từ ${G1} điểm trở lên và bản thiết kế không có lỗi.`, 'ISO/IEC/IEEE 29148 và Validator, chấm bằng code.'],
    ['Web có bật lên được không?', ['g3'], (c) => word(c, 'Bật được'), 'Máy tự cài và mở web như người dùng thật.', 'Các bước đều không báo lỗi.', 'G3: cài đặt, lint, typecheck, build, test, health.'],
    ['Đã làm đủ chức năng chưa?', ['g4', 'hdsd'], parts, 'Từng phần của web được làm và kiểm riêng, có tài liệu hướng dẫn.', 'Không phần nào còn lỗi.', 'G4: lint, typecheck, build, test từng phần; docs/HDSD.md.'],
    ['Hôm nay chạy lại còn tốt không?', ['now'], (c) => (c.pass === null ? 'Chưa thử' : `${c.result} lượt đạt`), 'Kiểm lại trên bản web mới nhất.', 'Cả 4 lượt đều đạt.', 'lint, typecheck, build, test.'],
    ['Người dùng thử thao tác có đúng không?', ['acceptance'], (c) => `${c.result} ca đúng`, 'Máy đóng vai người dùng, bấm từng chức năng.', 'Mọi ca đều đúng.', 'Playwright, sinh từ tiêu chí Given-When-Then trước khi có code.'],
    ['Web có dễ tìm trên Google không?', ['seo'], (c) => (c.pass === null ? 'Chưa có' : c.pass ? 'Đạt chuẩn' : c.result), 'Mỗi trang có tên và mô tả riêng, gửi link hiện ảnh, Google biết web có trang nào.', 'Có đủ, ảnh nào cũng có chữ mô tả. Vị trí trên Google còn tùy nội dung và thời gian.', 'robots.txt, sitemap.xml, thẻ Open Graph, thuộc tính alt.'],
    ['Giao diện đã được duyệt chưa?', ['ui'], (c) => (c.pass ? 'Đã duyệt' : 'Chưa duyệt'), 'Bạn đã xem hình các trang trước khi làm.', 'Bạn đã bấm duyệt.', 'Người chấm, không phải máy.'],
  ];
  return groups.flatMap(([q, ids, res, check, when, tech]) => {
    const items = ids.map((id) => by.get(id)).filter((c): c is Criterion => !!c);
    // Test nghiệm thu không bật thì không hỏi.
    if (!items.length || (ids[0] === 'acceptance' && items[0]!.pass === null)) return [];
    const bad = items.find((c) => c.pass === false);
    const pass = bad ? false : items.some((c) => c.pass === null) ? null : true;
    const first = items[0]!;
    return [{ q, check, when, tech, pass, res: bad && bad !== first ? bad.result : res(first) }];
  });
}

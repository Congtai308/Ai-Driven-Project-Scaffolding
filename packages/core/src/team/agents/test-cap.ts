import type { AcceptanceTest } from '@aipco/blueprint';

/**
 * Trần số test mỗi requirement (S2-120): đo trên 980 test thật, có requirement tới 21 test, mỗi quy tắc nhập một test rồi lặp
 * lại trên giao diện. Chỉ áp cho test AI vừa sinh, không cắt test dự án đã có.
 */
export const TEST_COUNT_RULES = [
  'SỐ LƯỢNG TEST (ghi đè các yêu cầu số lượng ở trên; phần thừa bị code cắt):',
  '- Gộp mọi lỗi nhập dữ liệu của cùng một API vào MỘT test "negative" nhiều bước request (mỗi bước một giá trị sai, kiểm thông báo của nó); không viết mỗi trường hoặc mỗi giới hạn một test.',
  '- Mỗi yêu cầu tối đa: level "api" 2 happy + 4 negative; level "e2e" 1 happy + 1 negative; level "security" 1.',
  '- "e2e" chỉ kiểm luồng chính trên giao diện; không lặp lại các ca kiểm dữ liệu đã kiểm qua API.',
  '- Scenario hay edge case giống nhau về bước thì gộp vào một test.',
  '- CHỈ kiểm hành vi đã ghi trong requirement, scenario hoặc thiết kế (endpoint, trang, rules); không tự nghĩ thêm chức năng, ca hay yêu cầu chất lượng tài liệu không nêu (lô SEC người dùng bật thì theo nhiệm vụ của lô).',
].join('\n');

/** Endpoint được gọi; id và biến trong đường dẫn coi như nhau. */
const calls = (t: AcceptanceTest) =>
  (t.steps as { do: string; method?: string; path?: string }[])
    .filter((s) => s.do === 'request')
    .map((s) => `${s.method} ${s.path!.split(/[?#]/)[0]!.replace(/\{\{[^}]+\}\}|\b\d+\b/g, ':x')}`);

/** Giữ theo thứ tự AI viết; quá trần vẫn giữ test gọi endpoint chưa test nào gọi, để không mất phủ. */
export function capTests(tests: AcceptanceTest[], edge: boolean): AcceptanceTest[] {
  const n = new Map<string, number>();
  const covered = new Set<string>();
  return tests.filter((t) => {
    if (t.scope === 'SEC') return true;
    const max = t.level === 'security' || t.level === 'e2e' ? 1 : !edge ? 1 : t.polarity === 'happy' ? 2 : 4;
    const key = `${t.scope} ${t.level} ${t.level === 'security' ? '' : t.polarity}`;
    const used = calls(t).map((c) => `${t.scope} ${c}`);
    const count = n.get(key) ?? 0;
    if (count >= max && !used.some((c) => !covered.has(c))) return false;
    n.set(key, count + 1);
    for (const c of used) covered.add(c);
    return true;
  });
}

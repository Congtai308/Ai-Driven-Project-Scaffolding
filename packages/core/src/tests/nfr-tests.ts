import type { AcceptanceTest, Blueprint } from '@aipco/blueprint';

/**
 * Test cho yêu cầu phi chức năng có số đo (S2-95), sinh bằng code từ cấu hình đã ánh xạ (mapNfr), không dùng AI. Chỉ sinh khi
 * kiểm được chắc chắn và phần đó do Build viết code:
 * - Phân trang (PAGE_SIZE, PAGE_SIZE_MAX): danh sách công khai có phân trang trả meta.limit đúng mặc định; limit vượt tối đa thì
 *   dùng mức tối đa (docs/ARCHITECTURE.md mục 6 ghi rõ quy tắc này).
 * Không sinh: giới hạn tần suất (middleware do AIPSO viết sẵn; gửi dồn yêu cầu làm các file test sau bị 429), CORS (test bảo
 * mật SEC đã kiểm), thời hạn JWT, độ trễ (đo trên máy dev chập chờn). Báo cáo dự án ghi NFR nào có test, NFR nào không.
 */
export function nfrTests(bp: Blueprint, existing: Pick<AcceptanceTest, 'id'>[]): AcceptanceTest[] {
  const out: AcceptanceTest[] = [];
  const taken = new Set(existing.map((t) => t.id));
  const nextId = (scope: string) => {
    for (let n = 90; n <= 99; n++) if (!taken.has(`AT-${scope}-${n}`)) return `AT-${scope}-${n}`;
    return null;
  };
  const page = bp.nfrTrace.find((x) => x.setting.includes('PAGE_SIZE'));
  // Quy ước phân trang của thiết kế phải trả meta.limit thì mới kiểm được.
  if (page && /meta\s*:\s*\{[^}]*\blimit\b/.test(bp.api.pagination)) {
    const ep = [...bp.endpoints].sort((a, b) => (a.id < b.id ? -1 : 1)).find((e) => e.method === 'GET' && e.paged && e.auth === 'public' && !e.path.includes(':'));
    const scope = ep?.requirements[0];
    const id = scope ? nextId(scope) : null;
    if (ep && scope && id) {
      const c = bp.runtimeConfig;
      const get = (path: string, limit: number) => ({ do: 'request' as const, as: 'none' as const, method: 'GET' as const, path, headers: {}, save: {}, expect: { status: 200, equals: { 'meta.limit': limit }, truthy: [], absentKeys: [], length: {} } });
      out.push({
        id, scope, level: 'api', polarity: 'happy',
        title: `${page.id} phân trang mặc định ${c.pageSize}, tối đa ${c.pageSizeMax}`,
        when: `Gọi ${ep.path} không có limit, rồi với limit ${c.pageSizeMax + 1}`,
        then: `meta.limit lần lượt là ${c.pageSize} và ${c.pageSizeMax}`,
        steps: [get(ep.path, c.pageSize), get(`${ep.path}?limit=${c.pageSizeMax + 1}`, c.pageSizeMax)],
      });
    }
  }
  return out;
}

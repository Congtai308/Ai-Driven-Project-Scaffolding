import type { AcceptanceTest, Blueprint } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { qualityWarnings } from './quality-warnings';

const bp = {
  endpoints: [
    { id: 'order.list', module: 'order', method: 'GET', path: '/admin/orders', requirements: ['R01'] },
    { id: 'order.confirm', module: 'order', method: 'POST', path: '/admin/orders/:code/confirm', requirements: ['R02'] },
    { id: 'order.create', module: 'order', method: 'POST', path: '/orders', requirements: ['R03'] },
    { id: 'auth.refresh', module: 'auth', method: 'POST', path: '/auth/refresh', requirements: ['R04'] },
  ],
  pages: [
    { route: '/', name: 'Trang chủ', layout: 'shop', apis: ['order.create'] },
    { route: '/a', name: 'A', layout: 'shop', apis: [] },
    { route: '/b', name: 'B', layout: 'shop', apis: [] },
  ],
  seed: { records: [{ entity: 'Order', rows: [{ code: 'DH-01' }] }, { entity: 'Product', rows: [{ code: 'SP-01' }] }] },
} as unknown as Blueprint;
const req = (method: string, path: string, body?: Record<string, unknown>) => ({ do: 'request', as: 'admin', method, path, ...(body ? { body } : {}), expect: { status: 200 } });
const t = (id: string, polarity: 'happy' | 'negative', ...steps: unknown[]) => ({ id, scope: id.split('-')[1], level: 'api', polarity, steps }) as unknown as AcceptanceTest;
const nav = (links: string[], extra = '') => `<nav>${links.map((l) => `<a href="#">${l}</a>`).join('')}</nav>${extra}`;

function run(o: { tests?: AcceptanceTest[]; htmls?: string[]; skin?: string; design?: string }) {
  const routes = ['/', '/a', '/b'];
  const files = new Map<string, string>([
    ['design/ui/brief.json', JSON.stringify({ data: { pages: routes.map((route, i) => ({ id: `p${i}`, route })) } })],
    ['design/ui/ui.json', JSON.stringify({ data: { chosen: 'x', pages: (o.htmls ?? []).map((_, i) => ({ id: `p${i}`, name: `Trang ${i}`, html: `mockups/x/p${i}.html` })) } })],
    ['spec/domain.json', JSON.stringify({ data: { states: [{ states: ['Chờ duyệt', 'Đã duyệt'] }] } })],
    ...(o.htmls ?? []).map((h, i) => [`design/ui/mockups/x/p${i}.html`, h] as [string, string]),
    ...(o.skin ? [['design/ui/mockups/x/skin.css', o.skin] as [string, string]] : []),
  ]);
  return qualityWarnings({ aipso: (f) => files.get(f) ?? null, khung: (f) => (f === 'docs/DESIGN.md' ? (o.design ?? null) : null) }, bp, o.tests ?? []);
}
const only = (xs: string[], start: string) => xs.filter((x) => x.startsWith(start));

describe('cảnh báo chất lượng bằng code (S2-113)', () => {
  it('test luồng đúng dùng mã không có trong dữ liệu mẫu', () => {
    const w = run({ tests: [t('AT-R02-01', 'happy', req('POST', '/admin/orders/DH-99/confirm')), t('AT-R03-01', 'happy', req('POST', '/orders', { productCode: 'SP-99' }))] });
    expect(only(w, 'Dữ liệu')).toEqual([expect.stringMatching(/2 chỗ.*AT-R02-01.*SP-99/)]);
  });

  it('không báo: mã có trong seed, biến {{}}, ca lỗi, hoặc dữ liệu đã đổi bởi bước tạo trước đó', () => {
    const w = run({
      tests: [
        t('AT-R02-01', 'happy', req('POST', '/admin/orders/DH-01/confirm')),
        t('AT-R02-02', 'negative', req('POST', '/admin/orders/DH-99/confirm')),
        t('AT-R03-01', 'happy', req('POST', '/orders', { productCode: '{{code}}' })),
        t('AT-R05-01', 'happy', req('POST', '/orders', { productCode: 'SP-01' }), req('POST', '/admin/orders/DH-02/confirm')),
      ],
    });
    expect(only(w, 'Dữ liệu')).toEqual([]);
  });

  it('API thao tác không trang nào gọi; bỏ qua GET và làm mới phiên', () => {
    expect(only(run({}), 'API')).toEqual([expect.stringContaining('order.confirm')]);
  });

  it('menu khác đa số trang cùng bố cục, ký hiệu tiền lẫn lộn, màu trạng thái khác nhau', () => {
    const w = run({
      htmls: [
        nav(['Trang chủ', 'Đơn'], '<p>10.000 ₫</p><span class="badge warn">Chờ duyệt</span>'),
        nav(['Trang chủ', 'Đơn'], '<p>20.000 ₫</p>'),
        nav(['Trang chủ'], '<p>30.000 VND</p><span class="badge ok">Chờ duyệt</span>'),
      ],
    });
    expect(only(w, 'Menu')).toEqual([expect.stringContaining('Trang 2')]);
    expect(only(w, 'Ký hiệu tiền')).toHaveLength(1);
    expect(only(w, 'Màu trạng thái')).toEqual([expect.stringContaining('Chờ duyệt')]);
  });

  it('màu thêm sau (skin.css) chưa có trong DESIGN.md', () => {
    expect(only(run({ skin: 'a{color:#FF0000}b{color:#111111}', design: '| chữ | #111111 |' }), 'Màu chung')).toEqual([expect.stringContaining('#ff0000')]);
    expect(only(run({ skin: 'a{color:#111111}', design: '#111111' }), 'Màu chung')).toEqual([]);
  });

  it('thiếu dữ liệu thì im, không ném lỗi', () => {
    expect(qualityWarnings({ aipso: () => null, khung: () => null }, null, [])).toEqual([]);
  });
});

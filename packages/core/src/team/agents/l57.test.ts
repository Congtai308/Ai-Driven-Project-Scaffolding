import type { AcceptanceTest, Blueprint } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { inZone } from '../runtime/zones';
import { dataMatchesDomain, domainToData } from './data';
import { sample } from './fixtures';
import { guardIssues } from './test';

describe('L-57: khung không được lấy giá trị vòng đời cho trường danh sách khác', () => {
  const withType = () => {
    const s = sample();
    const order = s.domain.entities.find((e) => e.code === 'ENT-ORDER')!;
    order.fields.push({ name: 'productType', label: 'Loại', type: 'enum', required: true, unique: false, rule: 'Giá trị: Key bản quyền, Tool, Mã nguồn' });
    return s;
  };

  it('thực thể một vòng đời: trường trạng thái lấy vòng đời, trường khác giữ giá trị của chính nó', () => {
    const { data, lifecycles } = domainToData(withType().domain);
    expect(data.enums.find((e) => e.name === 'OrderProductType')!.values).toEqual(['KEY_BAN_QUYEN', 'TOOL', 'MA_NGUON']);
    expect(data.enums.find((e) => e.name === 'OrderStatus')!.values).toEqual(['CHO_PHA', 'DA_XONG']);
    expect(lifecycles.map((l) => l.field)).toEqual(['status']);
  });

  it('cổng thiết kế dữ liệu báo khi giá trị enum lệch đặc tả', () => {
    const s = withType();
    const { data } = domainToData(s.domain);
    expect(dataMatchesDomain(s.domain, data)).toEqual([]);
    data.enums.find((e) => e.name === 'OrderProductType')!.values = ['CHO_PHA', 'DA_XONG'];
    data.enums.find((e) => e.name === 'OrderProductType')!.labels = {};
    expect(dataMatchesDomain(s.domain, data).join()).toContain('productType');
    // Mã ngắn theo API (KEY thay vì KEY_BAN_QUYEN) vẫn đạt khi nhãn đúng.
    const e = data.enums.find((x) => x.name === 'OrderProductType')!;
    e.values = ['KEY', 'TOOL', 'CODE'];
    e.labels = { KEY: 'Key bản quyền', TOOL: 'Tool', CODE: 'Mã nguồn' };
    expect(dataMatchesDomain(s.domain, data)).toEqual([]);
  });
});

describe('L-57: xin sửa thư mục chung thì được ghi file mới trong đó', () => {
  it('đường dẫn là thư mục khớp mọi file bên dưới; đường dẫn file vẫn khớp đúng file', () => {
    expect(inZone('backend/prisma/migrations/2_x/migration.sql', ['backend/prisma/migrations'])).toBe(true);
    expect(inZone('backend/prisma/migrations-khac/a.sql', ['backend/prisma/migrations'])).toBe(false);
    expect(inZone('frontend/src/router.tsx', ['frontend/src/router.tsx'])).toBe(true);
  });
});

describe('L-57: test giao diện không được mở trang cần quyền mà không đăng nhập đúng vai', () => {
  const bp = {
    pages: [{ route: '/cart', auth: 'CUSTOMER' }, { route: '/products/:slug', auth: 'public' }],
    auth: { actors: { admin: { email: 'a@x' }, customer: { email: 'c@x' } } },
    seed: { accounts: [{ email: 'a@x', role: 'ADMIN' }, { email: 'c@x', role: 'CUSTOMER' }] },
  } as unknown as Blueprint;
  const t = (steps: unknown[]) => ({ id: 'AT-R01-01', level: 'e2e', steps }) as AcceptanceTest;
  const goto = { do: 'goto', path: '/cart' };
  const see = { do: 'expectVisible', testid: 'cart-terms-link' };

  it('chưa đăng nhập hoặc sai vai rồi đòi thấy nội dung trang: lỗi', () => {
    expect(guardIssues(bp, [t([goto, see])])).toHaveLength(1);
    expect(guardIssues(bp, [t([{ do: 'login', as: 'admin' }, goto, see])])).toHaveLength(1);
  });

  it('đăng nhập bằng cách điền form, hoặc bước gọi API: không báo nhầm', () => {
    const form = { ...bp, auth: { ...bp.auth, loginTestids: { submit: 'login-submit' } } } as Blueprint;
    expect(guardIssues(form, [t([{ do: 'goto', path: '/login' }, { do: 'click', testid: 'login-submit' }, goto, see])])).toEqual([]);
    expect(guardIssues(bp, [t([goto, { do: 'request', method: 'GET' }])])).toEqual([]);
  });

  it('đúng vai, trang công khai, hoặc kiểm việc bị chuyển hướng: hợp lệ', () => {
    expect(guardIssues(bp, [t([{ do: 'login', as: 'customer' }, goto, see])])).toEqual([]);
    expect(guardIssues(bp, [t([{ do: 'goto', path: '/products/abc?x=1' }, see])])).toEqual([]);
    expect(guardIssues(bp, [t([goto, { do: 'expectUrl', path: '/login' }, { do: 'expectVisible', testid: 'login-submit' }])])).toEqual([]);
  });
});

import type { DomainModel } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderPrismaSchema } from '../../scaffold/s1';
import { domainToData } from '../agents/data';
import { toSource } from '../sources';
import { applyIndexes, parseSrsIndexes, withDefaultIndexes } from './indexes';

const f = (name: string, type: string, extra: object = {}) => ({ name, label: name, type, required: true, unique: false, rule: '', ...extra });
const domain = {
  roles: [{ code: 'ROLE-ADMIN', name: 'Quản trị', kind: 'admin', description: '' }],
  entities: [
    { code: 'ENT-PRODUCT', name: 'Sản phẩm', module: 'catalog', description: '', fields: [f('name', 'text'), f('slug', 'text', { unique: true }), f('status', 'enum', { rule: 'Giá trị: Bản nháp, Đang bán' })] },
    { code: 'ENT-ORDER', name: 'Đơn hàng', module: 'orders', description: '', fields: [f('user', 'ref', { rule: 'tham chiếu ENT-USER' }), f('status', 'enum', { rule: 'Giá trị: Mới, Xong' })] },
  ],
  permissions: [],
  rules: [],
  states: [],
} as unknown as DomainModel;

const parse = async (md: string) => parseSrsIndexes([await toSource('SRS.md', Buffer.from(md))]);
const entity = (d: ReturnType<typeof domainToData>['data'], name: string) => d.entities.find((e) => e.name === name)!;

describe('chỉ mục khai trong SRS', () => {
  it('đọc bảng và dòng gạch đầu dòng dưới đề mục "Chỉ mục", bỏ qua chỗ khác', async () => {
    const md = '# SRS\n\n## 5. Dữ liệu\n\n| ENT-PRODUCT | name |\n|---|---|\n\n### Chỉ mục cơ sở dữ liệu\n\n| Bảng | Chỉ mục |\n|---|---|\n| ENT-PRODUCT | status, createdAt, `status + createdAt` |\n\n- ENT-ORDER: user+status\n\n## 6. Khác\n\n- ENT-ORDER: createdAt\n';
    expect(await parse(md)).toEqual([
      { entity: 'ENT-PRODUCT', fields: ['status'] },
      { entity: 'ENT-PRODUCT', fields: ['createdAt'] },
      { entity: 'ENT-PRODUCT', fields: ['status', 'createdAt'] },
      { entity: 'ENT-ORDER', fields: ['user', 'status'] },
    ]);
  });

  it('không có mục "Chỉ mục" thì rỗng', async () => {
    expect(await parse('# SRS\n\n## 5. Dữ liệu\n\n- ENT-ORDER: status\n')).toEqual([]);
  });

  it('ghi vào thiết kế và schema.prisma, đổi tên trường ref theo khung, không ghi trùng', () => {
    const { data } = domainToData(domain);
    const out = applyIndexes(data, domain, [
      { entity: 'ENT-PRODUCT', fields: ['status'] },
      { entity: 'ENT-PRODUCT', fields: ['createdAt'] },
      { entity: 'ENT-PRODUCT', fields: ['status', 'createdAt'] },
      { entity: 'ENT-PRODUCT', fields: ['status', 'createdAt'] },
      { entity: 'ENT-PRODUCT', fields: ['slug'] },
      { entity: 'ENT-ORDER', fields: ['user'] },
      { entity: 'ENT-ORDER', fields: ['user', 'status'] },
    ]);
    const product = entity(out.data, 'Product');
    expect(product.fields.find((x) => x.name === 'status')!.index).toBe(true);
    expect(product.fields.find((x) => x.name === 'slug')!.index).toBe(false);
    expect(product.indexes).toEqual([['createdAt'], ['status', 'createdAt']]);
    const userRef = entity(out.data, 'Order').fields.find((x) => x.type === 'ref')!.name;
    expect(entity(out.data, 'Order').indexes).toEqual([[userRef, 'status']]);
    expect(out.unknown).toEqual([]);
    const schema = renderPrismaSchema({ enums: out.data.enums, entities: out.data.entities } as never);
    expect(schema).toContain('@@index([status, createdAt])');
    expect(schema).toContain('@@index([createdAt])');
    expect(schema.match(new RegExp(`@@index\\(\\[${userRef}\\]\\)`, 'g'))).toHaveLength(1);
  });

  it('tên bảng hoặc trường không có thì báo lại, không ghi', () => {
    const { data } = domainToData(domain);
    const out = applyIndexes(data, domain, [{ entity: 'ENT-KHONG', fields: ['a'] }, { entity: 'ENT-ORDER', fields: ['status', 'khongCo'] }]);
    expect(out.unknown).toEqual(['ENT-KHONG: a', 'ENT-ORDER: status+khongCo']);
    expect(out.data).toEqual(data);
  });
});

describe('chỉ mục mặc định (S2-143)', () => {
  const f = (name: string, type: string, more: object = {}) => ({ name, type, nullable: false, unique: false, index: false, ...more });
  const ref = (name: string, entity: string, more: object = {}) => f(name, 'ref', { index: true, ref: { entity, onDelete: 'restrict' }, ...more });
  const table = (name: string, fields: object[], more: object = {}) => ({ name, table: name.toLowerCase(), timestamps: true, fields: [f('id', 'id'), ...fields], uniques: [], ...more });
  const run = (...entities: object[]) => withDefaultIndexes({ entities: [table('User', [f('passwordHash', 'string')]), ...entities] as never }).entities as { indexes?: string[][]; fields: { name: string; index: boolean }[] }[];

  it('trạng thái + ngày tạo, người dùng + ngày tạo; bỏ chỉ mục đơn đã nằm trong chỉ mục ghép', () => {
    const [user, order] = run(table('Order', [ref('userId', 'User'), f('status', 'enum', { enum: 'OrderStatus' }), ref('couponId', 'Coupon')]));
    expect(user!.indexes).toEqual([['createdAt']]);
    expect(order!.indexes).toEqual([['userId', 'createdAt'], ['status', 'createdAt']]);
    expect(order!.fields.map((x) => [x.name, x.index])).toEqual([['id', false], ['userId', false], ['status', false], ['couponId', true]]);
  });

  it('không trùng chỉ mục đã khai trong SRS, cột unique và bảng không có ngày tạo để yên', () => {
    const [, cart, log] = run(
      table('Cart', [ref('userId', 'User', { unique: true, index: false })], { indexes: [['createdAt']] }),
      table('Log', [f('status', 'enum', { enum: 'LogStatus' })], { timestamps: false }),
    );
    expect(cart!.indexes).toEqual([['createdAt']]);
    expect(log!.indexes).toBeUndefined();
  });
});


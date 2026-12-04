import { DataDesign } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { actorsFrom, dataMatchesDomain, domainToData, enumValue } from './data';
import { sample } from './fixtures';

describe('thiết kế dữ liệu lấy spec/domain.json làm nguồn, không thiết kế lại entity', () => {
  it('giá trị enum ASCII viết HOA, giữ nhãn tiếng Việt', () => {
    expect(enumValue('Chờ pha')).toBe('CHO_PHA');
    expect(enumValue('Đã giao (COD)')).toBe('DA_GIAO_COD');
    expect(enumValue('CUSTOMER')).toBe('CUSTOMER');
  });

  it('mỗi entity, trường của Mô hình nghiệp vụ có đúng một bản trong thiết kế dữ liệu', () => {
    const s = sample();
    s.domain.roles.push({ code: 'ROLE-BARISTA', name: 'Pha chế', kind: 'staff', description: '' });
    const { data, lifecycles } = domainToData(s.domain);
    expect(DataDesign.safeParse(data).success).toBe(true);
    expect(data.entities.map((e) => e.name)).toEqual(['User', 'Order']);

    const order = data.entities.find((e) => e.name === 'Order')!;
    expect(order.table).toBe('orders');
    expect(order.fields.map((f) => f.name)).toEqual(['id', 'customerId', 'status']);
    expect(order.fields[1]).toMatchObject({ type: 'ref', ref: { entity: 'User', onDelete: 'restrict' }, index: true, nullable: false });
    // Trạng thái lấy từ vòng đời ST-ORDER, nhãn tiếng Việt giữ nguyên.
    expect(order.fields[2]).toMatchObject({ type: 'enum', enum: 'OrderStatus' });
    expect(data.enums.find((e) => e.name === 'OrderStatus')).toEqual({ name: 'OrderStatus', values: ['CHO_PHA', 'DA_XONG'], labels: { CHO_PHA: 'Chờ pha', DA_XONG: 'Đã xong' } });
    expect(lifecycles).toEqual([
      { code: 'ST-ORDER', entity: 'Order', field: 'status', enum: 'OrderStatus', module: 'orders', transitions: [{ from: 'CHO_PHA', to: 'DA_XONG', by: 'STAFF', requirement: 'R02' }] },
    ]);

    // User: trường của Mô hình nghiệp vụ + phần bắt buộc để đăng nhập; độ dài lấy từ rule.
    const user = data.entities.find((e) => e.name === 'User')!;
    expect(user.fields.map((f) => f.name)).toEqual(['id', 'email', 'passwordHash', 'fullName', 'role']);
    expect(user.fields[1]).toMatchObject({ type: 'string', max: 120, unique: true });
    // Vai trò đúng các vai trò nghiệp vụ có tài khoản, không gộp vào 4 loại cố định.
    expect(data.enums.find((e) => e.name === 'Role')!.values).toEqual(['CUSTOMER', 'STAFF', 'BARISTA']);
    expect(data.seed.accounts.map((a) => [a.role, a.email])).toEqual([
      ['CUSTOMER', 'customer@example.com'],
      ['CUSTOMER', 'customer2@example.com'],
      ['STAFF', 'staff@example.com'],
      ['BARISTA', 'barista@example.com'],
    ]);
    expect(dataMatchesDomain(s.domain, data)).toEqual([]);
  });

  it('cổng kiểm khớp bắt entity, trường thêm bớt so với Mô hình nghiệp vụ', () => {
    const s = sample();
    const { data } = domainToData(s.domain);
    const bad = structuredClone(data);
    bad.entities = bad.entities.filter((e) => e.name !== 'Order');
    bad.entities[0]!.fields.push({ name: 'nickname', type: 'string', max: 40, nullable: true, unique: false, index: false });
    bad.entities.push({ name: 'Coupon', table: 'coupons', timestamps: true, fields: [{ name: 'id', type: 'id', nullable: false, unique: false, index: false }], uniques: [] });
    expect(dataMatchesDomain(s.domain, bad)).toEqual([
      'User.nickname không có trong Mô hình nghiệp vụ (ENT-USER)',
      'ENT-ORDER (Order) có trong Mô hình nghiệp vụ nhưng thiếu trong thiết kế dữ liệu',
      'Coupon không có trong Mô hình nghiệp vụ',
    ]);
  });

  it('tài khoản thử nghiệm của bộ test lấy đúng từ seed theo loại vai trò', () => {
    const s = sample();
    s.domain.roles.push({ code: 'ROLE-OWNER', name: 'Chủ quán', kind: 'admin', description: '' });
    const { data } = domainToData(s.domain);
    expect(actorsFrom(data.seed.accounts, s.domain.roles)).toEqual({
      admin: { email: 'owner@example.com', password: 'Demo@123' },
      customer: { email: 'customer@example.com', password: 'Demo@123' },
      customer2: { email: 'customer2@example.com', password: 'Demo@123' },
      staff: { email: 'staff@example.com', password: 'Demo@123' },
    });
  });
});

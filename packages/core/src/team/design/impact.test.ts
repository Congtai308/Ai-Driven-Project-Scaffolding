import { describe, expect, it } from 'vitest';
import { linkedTo, semanticChanges, type LinkWorld } from './impact';

const req = (id: string, extra: Record<string, unknown> = {}) => ({ id, featureId: 'F01', title: id, roles: ['ROLE-KHACH'], story: 's', description: 'd', flow: ['1'], result: 'r', errors: [], constraints: [], priority: 'must', ...extra });
const spec = (...r: ReturnType<typeof req>[]) => ({ requirements: r, nonFunctional: [] }) as never;
const domain = (rule: string, to = 'Đã hủy') => ({ rules: [{ code: 'BR-01', statement: rule, requirements: ['R01'] }], states: [{ code: 'ST-DON', entity: 'ENT-DON', states: ['Mới', 'Đã hủy'], transitions: [{ from: 'Mới', to, by: 'ROLE-KHACH', requirement: 'R01' }] }], entities: [{ code: 'ENT-DON', name: 'Đơn hàng', module: 'don' }] }) as never;
const modules = new Map([['R01', 'don'], ['R02', 'hoan']]);

describe('nghiệp vụ đổi giữa hai bản đặc tả (L-72)', () => {
  it('nêu requirement, quy tắc, trạng thái đổi kèm module sở hữu; không đổi thì rỗng', () => {
    const a = { spec: spec(req('R01'), req('R02')), domain: domain('hủy được') };
    expect(semanticChanges(a, a, modules)).toEqual([]);
    const b = { spec: spec(req('R01', { result: 'khác' }), req('R02')), domain: domain('đã thanh toán thì không hủy', 'Mới') };
    expect(semanticChanges(a, b, modules).map((c) => [c.ma, c.modules])).toEqual([['R01', ['don']], ['BR-01', ['don']], ['ST-DON', ['don']]]);
  });

  it('không tìm được bản cũ thì không đoán', () => {
    expect(semanticChanges({}, { spec: spec(req('R01')), domain: domain('x') }, modules)).toEqual([]);
  });

  it('module dính tới: chính nó, khai phụ thuộc, gọi API, bảng có quan hệ, nhắc tên dữ liệu; còn lại thì không', () => {
    const world: LinkWorld = {
      dependsOn: new Map([['phu', ['don']]]),
      calls: new Map([['goi', ['don']]]),
      tables: new Map([['bang', ['don']]]),
      text: new Map([['chu', 'Hoàn tiền cho đơn hàng đã hủy'], ['khac', 'Xem banner']]),
      names: new Map([['don', ['Đơn hàng']], ['kho', ['Phiếu kho']]]),
    };
    const change = { ma: 'BR-01', modules: ['don'], sau: 'đã thanh toán thì không hủy' };
    expect(['don', 'phu', 'goi', 'bang', 'chu', 'khac', 'kho'].filter((m) => linkedTo(m, change, world))).toEqual(['don', 'phu', 'goi', 'bang', 'chu']);
    // Thay đổi của đơn hàng nhắc tới dữ liệu của kho thì kho cũng dính.
    expect(linkedTo('kho', { ...change, sau: 'hủy đơn thì hoàn phiếu kho' }, world)).toBe(true);
  });
});

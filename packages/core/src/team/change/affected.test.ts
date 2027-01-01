import { assembleBlueprint, ecommerceFixture } from '@aipco/blueprint';
import type { SpecDoc } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { moduleLayout, pinOf } from '../../assemble/modules';
import { affectedParts, changedRequirements } from './affected';

const req = (id: string, over = {}) => ({ id, featureId: 'F01', title: `Việc ${id}`, priority: 'Must', roles: ['ROLE-CUSTOMER'], story: 's', description: 'd', preconditions: [], flow: ['b'], result: 'r', errors: [], constraints: [], fe: '', be: '', db: '', ...over }) as SpecDoc['requirements'][number];
const bp = assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' });
const pin = { ...bp, layoutPin: pinOf(bp) };

describe('changedRequirements', () => {
  it('thêm, sửa, bỏ theo mã', () => {
    const prev: SpecDoc = { requirements: [req('R01'), req('R02'), req('R03')], nonFunctional: [] };
    const next: SpecDoc = { requirements: [req('R01'), req('R02', { constraints: ['tối đa 500 ký tự'] }), req('R07')], nonFunctional: [] };
    expect(changedRequirements(prev, next)).toEqual({ added: ['R07'], modified: ['R02'], removed: ['R03'] });
  });
});

describe('affectedParts', () => {
  it('thêm trường vào bảng của module orders: orders bị ảnh hưởng, file chung đổi (schema Prisma)', () => {
    const next = { ...pin, entities: bp.entities.map((e) => (e.name === 'Order' ? { ...e, fields: [...e.fields, { ...e.fields.at(-1)!, name: 'giftNote' }] } : e)) };
    const a = affectedParts(bp, next, { requirements: [], uiPages: [] });
    expect(a.modules).toContain('orders');
    expect(a.sharedFiles).toBe(true);
    expect(a.newModules).toEqual([]);
  });

  it('chỉ sửa giao diện một trang: chỉ module chủ trang đó, không đụng file chung', () => {
    const route = bp.pages.find((p) => p.route === '/products/:code')!.route;
    const owner = moduleLayout(bp).pageOwner.get(route)!;
    const a = affectedParts(bp, pin, { requirements: [], uiPages: [route] });
    expect(a).toEqual({ modules: [owner], newModules: [], pages: [route], sharedFiles: false });
  });

  it('requirement sửa: module sở hữu requirement đó', () => {
    const a = affectedParts(bp, pin, { requirements: ['R13'], uiPages: [] });
    expect(a.modules).toEqual(['reviews']);
    expect(a.sharedFiles).toBe(false);
  });

  it('thêm module mới có route mới: newModules, file chung đổi (router)', () => {
    const reviews = bp.modules.find((m) => m.id === 'reviews')!;
    const ep = { ...bp.endpoints.find((e) => e.id === 'reviews.list')!, id: 'comments.list', module: 'comments', path: '/comments' };
    const page = { ...bp.pages.find((p) => p.route === '/products/:code')!, route: '/binh-luan', apis: ['comments.list'] };
    const next = { ...pin, modules: [...bp.modules, { ...reviews, id: 'comments', requirements: ['R42'] }], endpoints: [...bp.endpoints, ep], pages: [...bp.pages, page] };
    const a = affectedParts(bp, next, { requirements: ['R42'], uiPages: [] });
    expect(a.newModules).toEqual(['comments']);
    expect(a.modules).not.toContain('comments');
    expect(a.pages).toEqual(['/binh-luan']);
    expect(a.sharedFiles).toBe(true);
  });

  it('không đổi gì: rỗng', () => {
    expect(affectedParts(bp, pin, { requirements: [], uiPages: [] })).toEqual({ modules: [], newModules: [], pages: [], sharedFiles: false });
  });
});

describe('chỉ mục không làm module phải build lại (S2-143)', () => {
  it('bảng chỉ khác chỉ mục thì coi như không đổi', () => {
    const next = { ...bp, entities: bp.entities.map((e) => ({ ...e, indexes: [['createdAt']], fields: e.fields.map((x) => ({ ...x, index: !x.index })) })) };
    expect(affectedParts(bp, next, { requirements: [], uiPages: [] })).toEqual({ modules: [], newModules: [], pages: [], sharedFiles: false });
  });
});

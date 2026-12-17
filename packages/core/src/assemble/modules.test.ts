import { assembleBlueprint, ecommerceFixture } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { generatePackage } from '../generate';
import { pageComponent } from '../scaffold/s1';
import { buildPlan, moduleLayout, pinOf } from './modules';

const bp = assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' });

describe('buildPlan: nền tảng → module → tích hợp', () => {
  const plan = buildPlan(bp);
  const tasks = generatePackage(bp).tasks;

  it('nền tảng là T01–T03, tích hợp là task cuối, mỗi module một task', () => {
    expect(plan.foundation.taskIds).toEqual(['T01', 'T02', 'T03']);
    expect(plan.integration.taskIds).toEqual([tasks.at(-1)!.id]);
    expect(tasks).toHaveLength(3 + plan.modules.length + 1);
    for (const m of plan.modules) expect(m.taskIds).toHaveLength(1);
  });

  it('module theo thứ tự phụ thuộc', () => {
    const seen = new Set<string>();
    for (const m of plan.modules) {
      for (const d of m.dependsOn) expect(seen.has(d) || !plan.modules.some((x) => x.moduleId === d)).toBe(true);
      seen.add(m.moduleId!);
    }
  });

  it('vùng sở hữu không chồng nhau; mỗi trang (khác core) thuộc đúng một phần', () => {
    const owner = new Map<string, string>();
    for (const p of [plan.foundation, ...plan.modules]) {
      for (const z of p.zone) {
        expect(owner.has(z), `${z} thuộc cả ${owner.get(z)} và ${p.key}`).toBe(false);
        owner.set(z, p.key);
      }
    }
    for (const pg of bp.pages.filter((p) => p.group !== 'core')) {
      const file = `frontend/src/features/${pg.group}/${pageComponent(pg.route)}.tsx`;
      expect([plan.foundation, ...plan.modules].filter((p) => p.zone.includes(file)).length, pg.route).toBe(1);
    }
    for (const m of plan.modules) {
      expect(m.zone).toContain(`backend/src/modules/${m.moduleId}/**`);
      expect(m.zone).toContain(`frontend/src/features/_${m.moduleId}/**`);
      expect(m.restricted).toBe(true);
    }
    expect(plan.foundation.zone).toContain('frontend/src/features/core/**');
  });

  it('trang quản trị chia theo module, không dồn cả nhóm admin vào một module', () => {
    const adminOwners = new Set(bp.pages.filter((p) => p.group === 'admin').map((p) => [plan.foundation, ...plan.modules].find((x) => x.zone.includes(`frontend/src/features/admin/${pageComponent(p.route)}.tsx`))!.key));
    expect(adminOwners.size).toBeGreaterThan(3);
  });

  it('module đăng nhập thuộc nền tảng, không thành task module riêng', () => {
    const auth = bp.auth.loginEndpoint.split('/')[1]!;
    expect(plan.modules.some((m) => m.moduleId === auth)).toBe(false);
    expect(plan.foundation.zone).toContain(`backend/src/modules/${auth}/**`);
  });
});

describe('ghim bố cục module (yêu cầu bổ sung, S2-75)', () => {
  // Module mới "comments" chen vào giữa danh sách module, dùng sản phẩm; trang chi tiết sản phẩm gọi 4 endpoint của nó
  // (nhiều hơn mọi module cũ) nên không ghim thì đổi chủ trang và đẩy mã task của module đứng sau.
  const ce = (id: string, method: 'GET' | 'POST' | 'DELETE', path: string) => ({ ...bp.endpoints.find((e) => e.id === 'reviews.list')!, id, module: 'comments', method, path });
  const comments = { ...bp.modules.find((m) => m.id === 'reviews')!, id: 'comments', name: 'Bình luận', requirements: [], entities: ['Product'], dependsOn: ['products'] };
  const at = bp.modules.findIndex((m) => m.id === 'reviews');
  const ids = ['comments.list', 'comments.create', 'comments.like', 'comments.delete'];
  const detail = bp.pages.find((p) => p.route === '/products/:code')!;
  const bp2 = {
    ...bp,
    modules: [...bp.modules.slice(0, at), comments, ...bp.modules.slice(at)],
    endpoints: [...bp.endpoints, ce(ids[0]!, 'GET', '/comments'), ce(ids[1]!, 'POST', '/comments'), ce(ids[2]!, 'POST', '/comments/:id/like'), ce(ids[3]!, 'DELETE', '/comments/:id')],
    pages: [...bp.pages.map((p) => (p === detail ? { ...p, apis: [...p.apis, ...ids] } : p)), { ...detail, route: '/binh-luan', apis: [ids[0]!] }],
  };

  it('không ghim: kết quả như trước (dự án chưa có CR không đổi)', () => {
    expect(moduleLayout({ ...bp, layoutPin: undefined })).toEqual(moduleLayout(bp));
  });

  it('có ghim: module cũ giữ mã task, module mới nhận mã kế tiếp, trang cũ giữ chủ cũ, trang mới tính như thường', () => {
    const before = buildPlan(bp);
    const pinned = buildPlan({ ...bp2, layoutPin: pinOf(bp) });
    const tid = (p: typeof before, id: string) => p.modules.find((m) => m.moduleId === id)?.taskIds[0];
    for (const m of before.modules) expect(tid(pinned, m.moduleId!)).toBe(m.taskIds[0]);
    expect(tid(pinned, 'comments')).toBe(`T${String(4 + before.modules.length).padStart(2, '0')}`);
    const layout = moduleLayout({ ...bp2, layoutPin: pinOf(bp) });
    expect(layout.pageOwner.get('/products/:code')).toBe(moduleLayout(bp).pageOwner.get('/products/:code'));
    expect(layout.pageOwner.get('/binh-luan')).toBe('comments');
    // Không ghim thì trang chi tiết đổi sang chủ mới (lý do cần ghim).
    expect(moduleLayout(bp2).pageOwner.get('/products/:code')).toBe('comments');
  });

  it('module bị bỏ khỏi bản mới thì không còn trong thứ tự ghim', () => {
    const without = { ...bp, modules: bp.modules.filter((m) => m.id !== 'wishlist'), endpoints: bp.endpoints.filter((e) => e.module !== 'wishlist'), pages: bp.pages.map((p) => ({ ...p, apis: p.apis.filter((a) => !a.startsWith('wishlist.')) })) };
    expect(moduleLayout({ ...without, layoutPin: pinOf(bp) }).ordered.map((m) => m.id)).not.toContain('wishlist');
  });
});

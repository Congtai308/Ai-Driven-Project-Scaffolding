import { describe, expect, it } from 'vitest';
import type { AgentContext, CallRequest } from '../types';
import { designByModule, DESIGN_PROMPTS, levelsOf, newDesignMemo, routeFeedback, type ByModuleInput } from './by-module';

/** Mã requirement theo module (R10, R11… cấp lần lượt). */
const RID = new Map<string, string>();
const R = (id: string) => RID.get(id) ?? (RID.set(id, `R${10 + RID.size}`), RID.get(id)!);
const mod = (id: string, deps: string[] = [], reqs: string[] = [R(id)]) => ({ id, name: `Module ${id}`, responsibility: id, requirements: reqs, entities: [], dependsOn: deps, internal: false, transactions: [] });
const ep = (id: string, module: string, path: string) => ({ id, module, method: 'GET' as const, path, auth: 'public', requirements: [R(module)], summary: id, query: [], body: [], status: 200, response: '{}', paged: false, errors: [], notes: [] });
const page = (route: string, req: string) => ({ route, name: route, auth: 'public', group: 'g', requirements: [req], layout: 'shop' as const, description: 'd', apis: [], testids: [], messages: [], behaviors: [] });
const core = {
  defaults: {}, api: { baseUrl: 'http://localhost:4000/api', errorFormat: 'e', pagination: 'p', objects: [] },
  endpoints: [ep('auth.login', 'auth', '/auth/login')], ui: { testids: [], rules: [], formats: [] },
  auth: { loginEndpoint: '/auth/login', registerEndpoint: '/auth/register', tokenField: 'accessToken', loginRoute: '/login', loginTestids: { email: 'login-email', password: 'login-password', submit: 'login-submit' }, registerBody: {}, actors: { admin: { email: 'a@a.vn', password: 'x' }, customer: { email: 'c@a.vn', password: 'x' }, customer2: { email: 'd@a.vn', password: 'x' } } },
  pages: [page('/login', R('auth'))],
};

function input(mods: ReturnType<typeof mod>[]): ByModuleInput {
  return {
    project: { name: 'Đề lớn' } as ByModuleInput['project'],
    analysis: { project: { slug: 'x', type: 't', summary: 's', goal: 'g' }, roles: [{ id: 'ADMIN', name: 'Quản trị', description: '', kind: 'admin' }], requirements: mods.map((m) => ({ id: R(m.id), title: m.id })), modules: mods, clarifications: [] } as unknown as ByModuleInput['analysis'],
    data: { enums: [], entities: [], seed: { accounts: [{ role: 'ADMIN', email: 'a@a.vn', password: 'x' }], records: [], rules: [] } } as unknown as ByModuleInput['data'],
    answers: {},
    ports: { api: 'http://localhost:4000/api', frontend: 'http://localhost:3000' },
  };
}

function fakeCtx() {
  const calls: CallRequest[] = [];
  const order: string[] = [];
  const ctx = {
    inputs: {}, feedback: [], level: 'normal',
    call: async (r: CallRequest) => {
      calls.push(r);
      const d = JSON.parse(r.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!);
      if (r.promptVersion === DESIGN_PROMPTS.core) return { text: JSON.stringify(core), tokensIn: 1, tokensOut: 1, cacheHit: false };
      const id = d.module.id as string;
      order.push(`${r.promptVersion === DESIGN_PROMPTS.api ? 'api' : 'ui'}:${id}`);
      if (r.promptVersion === DESIGN_PROMPTS.api) return { text: JSON.stringify({ endpoints: [ep(`${id}.list`, 'sai-module', `/${id}`)] }), tokensIn: 1, tokensOut: 1, cacheHit: false };
      return { text: JSON.stringify({ pages: [page(`/${id}`, R(id))] }), tokensIn: 1, tokensOut: 1, cacheHit: false };
    },
  } as unknown as AgentContext;
  return { ctx, calls, order };
}

describe('Thiết kế theo từng module (S2-78)', () => {
  it('đề 30 module: 1 lượt nền + 30 API + 30 trang; không lượt nào vượt 32k token ra; API module phụ thuộc chạy sau module nó dùng', async () => {
    const mods = Array.from({ length: 30 }, (_, i) => mod(`m${String(i).padStart(2, '0')}`, i ? [`m${String(Math.floor((i - 1) / 3)).padStart(2, '0')}`] : []));
    const { ctx, calls, order } = fakeCtx();
    const out = await designByModule(ctx, input(mods));
    expect(calls.filter((c) => c.promptVersion === DESIGN_PROMPTS.core)).toHaveLength(1);
    expect(calls.filter((c) => c.promptVersion === DESIGN_PROMPTS.api)).toHaveLength(30);
    expect(calls.filter((c) => c.promptVersion === DESIGN_PROMPTS.ui)).toHaveLength(30);
    expect(Math.max(...calls.map((c) => c.maxTokens ?? 0))).toBeLessThanOrEqual(32_000);
    for (const m of mods) for (const d of m.dependsOn) expect(order.indexOf(`api:${d}`)).toBeLessThan(order.indexOf(`api:${m.id}`));
    // Ghép: endpoint luôn đúng module đang thiết kế; trang không trùng.
    expect(out.endpoints).toHaveLength(31);
    expect(out.endpoints.filter((e) => e.id !== 'auth.login').every((e) => e.id.startsWith(`${e.module}.`))).toBe(true);
    expect(out.pages).toHaveLength(31);
  });

  it('API module sau nhận danh sách endpoint của module trước (không trùng); lượt trang thấy endpoint của mọi module', async () => {
    const { ctx, calls } = fakeCtx();
    await designByModule(ctx, input([mod('a'), mod('b', ['a'])]));
    const apiB = calls.find((c) => c.promptVersion === DESIGN_PROMPTS.api && c.user.includes('"id":"b"'))!;
    expect(apiB.user).toContain('"a.list"');
    const uiA = calls.find((c) => c.promptVersion === DESIGN_PROMPTS.ui && c.user.includes('"module":{"id":"a"'))!;
    expect(uiA.user).toContain('"b.list"');
  });

  it('tầng phụ thuộc', () => {
    expect(levelsOf([mod('c', ['b']), mod('a'), mod('b', ['a'])]).map((l) => l.map((m) => m.id))).toEqual([['a'], ['b'], ['c']]);
  });

  it('gán lỗi cổng về module: id endpoint, route trang, mã requirement, vị trí pages.N; không gán được thì về lượt nền', () => {
    const mods = [mod('a'), mod('b')];
    const r = routeFeedback(
      ['[api] b.list thiếu lỗi 404', '[trang] /a thiếu testid', 'Chữ bị cấm ở iface.pages.1.description', `${R('b')} chưa có endpoint`, '[auth] thiếu actors'],
      { mods, endpoints: [ep('a.list', 'a', '/a'), ep('b.list', 'b', '/b')], pages: [page('/a', R('a')), page('/b', R('b'))] },
    );
    expect(r.get('a')).toEqual(['[trang] /a thiếu testid']);
    expect(r.get('b')).toEqual(['[api] b.list thiếu lỗi 404', 'Chữ bị cấm ở iface.pages.1.description', `${R('b')} chưa có endpoint`]);
    expect(r.get('core')).toEqual(['[auth] thiếu actors']);
  });

  it('làm lại theo cổng: chỉ module có lỗi hỏi lại (module khác dùng kết quả lần trước)', async () => {
    const memo = newDesignMemo();
    const first = fakeCtx();
    await designByModule(first.ctx, input([mod('a'), mod('b')]), memo);
    const again = fakeCtx();
    await designByModule({ ...again.ctx, feedback: ['[api] b.list thiếu lỗi 404'] }, input([mod('a'), mod('b')]), memo);
    expect(again.order).toEqual(['api:b', 'ui:b']);
    expect(again.calls.find((c) => c.promptVersion === DESIGN_PROMPTS.api)!.user).toContain('b.list thiếu lỗi 404');
  });

  it('yêu cầu bổ sung: module giữ nguyên không gọi AI, lượt nền lấy từ bản trước; chỉ module đổi được thiết kế lại', async () => {
    const prev = { ...core, endpoints: [...core.endpoints, ep('a.list', 'a', '/a'), ep('b.list', 'b', '/b')], pages: [page('/login', R('x')), page('/a', R('a')), page('/b', R('b'))] };
    const { ctx, order, calls } = fakeCtx();
    const out = await designByModule(ctx, { ...input([mod('a'), mod('b'), mod('c', ['a'])]), reuse: { iface: prev, keep: new Set(['a', 'b']) } });
    expect(calls.some((c) => c.promptVersion === DESIGN_PROMPTS.core)).toBe(false);
    expect(order).toEqual(['api:c', 'ui:c']);
    expect(out.endpoints.map((e) => e.id)).toEqual(['a.list', 'b.list', 'c.list']);
    expect(out.pages.map((p) => p.route)).toEqual(['/login', '/a', '/b', '/c']);
  });

  it('lần sau (đặc tả đổi một module): chỉ module đó hỏi AI, phần khác lấy từ bản thiết kế trước', async () => {
    const first = newDesignMemo();
    const out = await designByModule(fakeCtx().ctx, input([mod('a'), mod('b', ['a']), mod('c')]), first);
    const before = JSON.parse(JSON.stringify(first.parts));

    const changed = input([mod('a'), mod('b', ['a']), mod('c')]);
    changed.analysis.requirements[1]!.title = 'b đổi';
    // Danh sách chức năng của dự án đổi theo nhưng không làm lượt nền chạy lại.
    changed.project = { ...changed.project, description: 'mô tả khác' } as ByModuleInput['project'];
    const again = fakeCtx();
    const next = await designByModule(again.ctx, { ...changed, before }, newDesignMemo());
    expect(again.order).toEqual(['api:b', 'ui:b']);
    expect(again.calls).toHaveLength(2);
    expect(next).toEqual(out);
  });

  it('lỗi cổng nêu một module thì module đó hỏi lại, không lấy từ bản trước', async () => {
    const first = newDesignMemo();
    await designByModule(fakeCtx().ctx, input([mod('a'), mod('b')]), first);
    const memo = newDesignMemo();
    memo.last = { endpoints: [ep('a.list', 'a', '/a'), ep('b.list', 'b', '/b')], pages: [] };
    const again = fakeCtx();
    await designByModule({ ...again.ctx, feedback: ['[api] b.list thiếu lỗi 404'] }, { ...input([mod('a'), mod('b')]), before: first.parts }, memo);
    expect(again.order).toEqual(['api:b', 'ui:b']);
  });
});

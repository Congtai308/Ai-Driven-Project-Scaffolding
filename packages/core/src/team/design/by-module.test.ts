import { describe, expect, it } from 'vitest';
import type { AgentContext, CallRequest } from '../types';
import { mergeEndpoints, mergePages } from './drift';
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
    // API đăng nhập không thuộc module nào đang thiết kế vẫn được giữ.
    expect(out.endpoints.map((e) => e.id)).toEqual(['auth.login', 'a.list', 'b.list', 'c.list']);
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

describe('phần giữ lại không lệch với phần đã đổi (L-71)', () => {
  type Sent = { version: string; module: string; data: Record<string, unknown> & { trangHienTai?: { route: string }[]; bangLienQuan?: { name: string }[] } };
  /** AI giả: `shape` là response của b.list; trang của a gọi b.list. Lượt sửa lệch cố tình đổi route, id để kiểm code chặn. */
  function world(o: { shape: string; objects?: { name: string; shape: string }[]; aUses?: string }) {
    const sent: Sent[] = [];
    const ctx = {
      inputs: {}, feedback: [], level: 'normal',
      call: async (r: CallRequest) => {
        const d = JSON.parse(r.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!);
        const reply = (x: unknown) => ({ text: JSON.stringify(x), tokensIn: 1, tokensOut: 1, cacheHit: false });
        if (r.promptVersion === DESIGN_PROMPTS.core) return reply(core);
        const id = d.module.id as string;
        sent.push({ version: r.promptVersion, module: id, data: d });
        if (r.promptVersion === DESIGN_PROMPTS.api) {
          const e = { ...ep(`${id}.list`, id, `/${id}`), response: id === 'b' ? o.shape : (o.aUses ?? '{}') };
          if (d.apiHienTai) return reply({ endpoints: [{ ...e, path: '/duong-khac', response: '{ sửa }' }, ep(`${id}.them`, id, `/${id}/them`)] });
          return reply({ endpoints: [e], objects: id === 'b' ? (o.objects ?? []) : [] });
        }
        const pg = { ...page(`/${id}`, R(id)), apis: id === 'a' ? ['a.list', 'b.list'] : [`${id}.list`], testids: [{ id: `${id}-bang`, element: 'bảng' }] };
        if (d.trangHienTai) return reply({ pages: [{ ...pg, description: 'đã sửa theo API mới', testids: [{ id: `${id}-moi`, element: 'mới' }] }, page('/trang-la', R(id))] });
        return reply({ pages: [pg] });
      },
    } as unknown as AgentContext;
    return { ctx, sent };
  }
  const changedB = (mods: ReturnType<typeof mod>[]) => {
    const i = input(mods);
    i.analysis.requirements[1]!.title = 'b đổi';
    return i;
  };
  const two = () => [mod('a'), mod('b')];

  it('API module khác đổi hình dạng trả về: trang đang gọi nó được sửa phần lệch, nhận hợp đồng mới, giữ route và testid', async () => {
    const first = newDesignMemo();
    await designByModule(world({ shape: '{ name }' }).ctx, input(two()), first);
    const w = world({ shape: '{ title }' });
    const memo = newDesignMemo();
    const out = await designByModule(w.ctx, { ...changedB(two()), before: first.parts }, memo);
    expect(w.sent.map((x) => `${x.version === DESIGN_PROMPTS.api ? 'api' : 'ui'}:${x.module}`)).toEqual(['api:b', 'ui:a', 'ui:b']);
    const fix = w.sent.find((x) => x.module === 'a')!.data;
    expect((fix.endpointKhacDangDung as unknown[])[0]).toMatchObject({ id: 'b.list', response: '{ title }' });
    expect(fix.trangHienTai![0]!.route).toBe('/a');
    const a = out.pages.find((p) => p.route === '/a')!;
    expect(a.description).toBe('đã sửa theo API mới');
    expect(a.testids!.map((t) => t.id)).toEqual(['a-bang', 'a-moi']);
    expect(out.pages.map((p) => p.route)).not.toContain('/trang-la');

    // Lần nữa không đổi gì thêm: không gọi AI.
    const w2 = world({ shape: '{ title }' });
    await designByModule(w2.ctx, { ...changedB(two()), before: memo.parts }, newDesignMemo());
    expect(w2.sent).toEqual([]);
  });

  it('bảng của module khác có quan hệ đổi: API được sửa phần lệch, giữ id và đường dẫn, không thêm endpoint', async () => {
    const table = (name: string, fields: unknown[]) => ({ name, table: name.toLowerCase(), fields });
    const make = (field: string) => {
      const i = input(two());
      i.analysis.modules[0]!.entities = ['Order'];
      i.analysis.modules[1]!.entities = ['Product'];
      i.data.entities = [table('Order', [{ name: 'productId', type: 'Int', ref: { entity: 'Product', onDelete: 'restrict' } }]), table('Product', [{ name: field, type: 'String' }])] as never;
      return i;
    };
    const first = newDesignMemo();
    await designByModule(world({ shape: '{}' }).ctx, make('name'), first);
    const w = world({ shape: '{}' });
    const out = await designByModule(w.ctx, { ...make('title'), before: first.parts }, newDesignMemo());
    const a = w.sent.find((x) => x.module === 'a' && x.version === DESIGN_PROMPTS.api)!;
    expect(a.data.bangLienQuan![0]!.name).toBe('Product');
    expect(out.endpoints.filter((e) => e.module === 'a').map((e) => [e.id, e.path, e.response])).toEqual([['a.list', '/a', '{ sửa }']]);
  });

  it('object dùng chung bị module chủ bỏ mà phần giữ lại còn dùng: giữ định nghĩa cũ, không tốn token', async () => {
    const first = newDesignMemo();
    await designByModule(world({ shape: '{ name }', aUses: 'Product[]', objects: [{ name: 'Product', shape: '{ name }' }] }).ctx, input(two()), first);
    const out = await designByModule(world({ shape: '{ name }', aUses: 'Product[]', objects: [] }).ctx, { ...changedB(two()), before: first.parts }, newDesignMemo());
    expect(out.api.objects).toContainEqual({ name: 'Product', shape: '{ name }' });
  });

  it('yêu cầu bổ sung: module được giữ mà trang gọi API vừa đổi thì sửa phần lệch', async () => {
    const prev = await designByModule(world({ shape: '{ name }' }).ctx, input(two()));
    const w = world({ shape: '{ title }' });
    await designByModule(w.ctx, { ...changedB(two()), reuse: { iface: prev, keep: new Set(['a']) } });
    expect(w.sent.map((x) => x.module)).toEqual(['b', 'a', 'b']);
    expect(w.sent.find((x) => x.module === 'a')!.data.trangHienTai).toBeDefined();
  });
});

describe('nghiệp vụ đổi mà hợp đồng không đổi chữ nào (L-72)', () => {
  /** b đổi luật; a có trang gọi b.list; c không liên quan. `flag`: AI kiểm ảnh hưởng nêu phần nào. */
  function world(flag: { module: string; phan: 'api' | 'ui'; lyDo: string }[]) {
    const sent: { version: string; data: Record<string, unknown> & { module?: { id: string }; phan?: { module: string; phan: string }[] } }[] = [];
    const ctx = {
      inputs: {}, feedback: [], level: 'normal',
      call: async (r: CallRequest) => {
        const data = JSON.parse(r.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!);
        const reply = (x: unknown) => ({ text: JSON.stringify(x), tokensIn: 1, tokensOut: 1, cacheHit: false });
        if (r.promptVersion === DESIGN_PROMPTS.core) return reply(core);
        sent.push({ version: r.promptVersion, data });
        if (r.promptVersion === DESIGN_PROMPTS.impact) return reply({ canSua: flag });
        const id = data.module.id as string;
        if (r.promptVersion === DESIGN_PROMPTS.api) return reply({ endpoints: [{ ...ep(`${id}.list`, id, `/${id}`), response: data.apiHienTai ? '{ sửa }' : '{}' }] });
        const pg = { ...page(`/${id}`, R(id)), apis: id === 'a' ? ['a.list', 'b.list'] : [`${id}.list`] };
        return reply({ pages: [data.trangHienTai ? { ...pg, description: 'bỏ nút hủy' } : pg] });
      },
    } as unknown as AgentContext;
    return { ctx, sent, asked: () => sent.map((x) => (x.version === DESIGN_PROMPTS.impact ? 'kiểm' : `${x.version === DESIGN_PROMPTS.api ? 'api' : 'ui'}:${x.data.module!.id}`)) };
  }
  const three = () => input([mod('a'), mod('b'), mod('c')]);
  const changes = [{ ma: 'BR-01', modules: ['b'], truoc: 'hủy được', sau: 'đã thanh toán thì không hủy' }];
  const built = async () => {
    const memo = newDesignMemo();
    await designByModule(world([]).ctx, three(), memo);
    return memo.parts;
  };

  it('hỏi một lần về các phần giữ lại có dính tới; chỉ sửa phần được nêu; phần không liên quan không gửi đi', async () => {
    const before = await built();
    const w = world([{ module: 'a', phan: 'ui', lyDo: 'còn nút hủy' }]);
    const out = await designByModule(w.ctx, { ...three(), before, changes }, newDesignMemo());
    expect(w.asked()).toEqual(['kiểm', 'ui:a']);
    expect(w.sent[0]!.data.phan!.map((p) => `${p.module}.${p.phan}`)).toEqual(['a.api', 'a.ui', 'b.api', 'b.ui']);
    expect(w.sent[1]!.data).toMatchObject({ lyDo: 'còn nút hủy', thayDoiNghiepVu: changes });
    expect(out.pages.find((p) => p.route === '/a')!.description).toBe('bỏ nút hủy');
  });

  it('AI nói không ảnh hưởng thì dừng ở một lời gọi', async () => {
    const before = await built();
    const w = world([]);
    await designByModule(w.ctx, { ...three(), before, changes }, newDesignMemo());
    expect(w.asked()).toEqual(['kiểm']);
  });

  it('API được nêu: sửa API rồi sửa lệch trang của chính module, không thiết kế lại từ đầu', async () => {
    const before = await built();
    const w = world([{ module: 'b', phan: 'api', lyDo: 'thiếu lỗi 409' }]);
    await designByModule(w.ctx, { ...three(), before, changes }, newDesignMemo());
    expect(w.asked().slice(0, 2)).toEqual(['kiểm', 'api:b']);
    expect(w.sent.find((x) => x.version === DESIGN_PROMPTS.ui && x.data.module!.id === 'b')!.data.trangHienTai).toBeDefined();
  });

  it('yêu cầu bổ sung: module được giữ cũng được kiểm', async () => {
    const prev = await designByModule(world([]).ctx, three());
    const w = world([{ module: 'a', phan: 'ui', lyDo: 'còn nút hủy' }]);
    await designByModule(w.ctx, { ...three(), reuse: { iface: prev, keep: new Set(['a', 'c']) }, changes });
    expect(w.asked()).toContain('kiểm');
    expect(w.sent.find((x) => x.data.module?.id === 'a')!.data.trangHienTai).toBeDefined();
  });
});

describe('chỗ hở của phần giữ lại (L-74)', () => {
  const pg = { route: '/a', name: 'A', auth: 'public', group: 'g', requirements: ['R1'], layout: 'shop' as const, description: 'd', apis: ['b.list'], testids: [{ id: 'nut-huy', element: 'nút hủy' }], messages: [{ text: 'Đã hủy', when: 'x' }], behaviors: [] };
  const fixed = { ...pg, testids: [{ id: 'nut-xem', element: 'nút xem' }], messages: [] };
  const e = { ...ep('a.cancel', 'a', '/a') };

  it('sửa vì nghiệp vụ đổi được bỏ nút, thông báo, đổi quyền; sửa lệch hợp đồng thì giữ', () => {
    expect(mergePages([pg], [fixed])[0]!.testids!.map((t) => t.id)).toEqual(['nut-huy', 'nut-xem']);
    const strict = mergePages([pg], [fixed], true)[0]!;
    expect(strict.testids!.map((t) => t.id)).toEqual(['nut-xem']);
    expect(strict.messages).toEqual([]);
    expect(mergeEndpoints([e], [{ ...e, auth: 'admin', path: '/khac' }])[0]).toMatchObject({ auth: 'public', path: '/a' });
    expect(mergeEndpoints([e], [{ ...e, auth: 'admin', path: '/khac' }], true)[0]).toMatchObject({ auth: 'admin', path: '/a' });
    // AI trả trang không có testid nào: không xóa sạch.
    expect(mergePages([pg], [{ ...fixed, testids: [] }], true)[0]!.testids!.map((t) => t.id)).toEqual(['nut-huy']);
  });

  it('lượt kiểm ảnh hưởng trả sai định dạng: thiết kế vẫn xong, báo đã bỏ qua', async () => {
    const first = newDesignMemo();
    await designByModule(fakeCtx().ctx, input([mod('a'), mod('b')]), first);
    const base = fakeCtx();
    const notes: string[] = [];
    const ctx = { ...base.ctx, progress: (n: string) => notes.push(n), call: async (r: CallRequest) => (r.promptVersion === DESIGN_PROMPTS.impact ? { text: 'không phải json', tokensIn: 1, tokensOut: 1, cacheHit: false } : base.ctx.call(r)) } as AgentContext;
    await expect(designByModule(ctx, { ...input([mod('a'), mod('b')]), before: first.parts, changes: [{ ma: 'BR-01', modules: ['a'] }] }, newDesignMemo())).resolves.toBeDefined();
    expect(notes.join(' ')).toMatch(/kiểm ảnh hưởng/i);
  });

  it('yêu cầu bổ sung: giữ API của module nội bộ không được thiết kế', async () => {
    const hidden = { ...mod('mail'), internal: true };
    const prev = { ...core, endpoints: [...core.endpoints, ep('mail.list', 'mail', '/mail'), ep('a.list', 'a', '/a')], pages: [page('/a', R('a'))] };
    const out = await designByModule(fakeCtx().ctx, { ...input([mod('a'), hidden]), reuse: { iface: prev, keep: new Set(['a']) } });
    expect(out.endpoints.map((x) => x.id)).toContain('mail.list');
  });
});


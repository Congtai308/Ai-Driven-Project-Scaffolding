import type { Acceptance, Confirmed, DomainModel, SpecDoc, TopicFile } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { pinOf } from '../../assemble/modules';
import { loadComposedPack } from '../../packs';
import { stableJson } from '../../util';
import { ACCEPT_PROMPTS } from '../agents/accept';
import { planArchitecture } from '../agents/arch';
import { blueprintOf, designInputs, designTask, type DesignBundle } from '../agents/build';
import { ANALYSIS_PROMPTS, type TeamInput } from '../agents/index';
import { shopvn } from '../agents/team-fixture';
import type { AgentContext, CallRequest } from '../types';
import { CHANGE_PROMPTS } from './intake';
import { patchDesignRun } from './patch-design';

const { proposal, replies } = shopvn();
const topic: TopicFile = { name: 'ShopVN', description: 'Web bán hàng thời trang cho shop nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'ban-hang', autoUi: false };
const input: TeamInput = { projectId: '00000000-0000-4000-8000-000000000002', topic, docs: [], features: null, answers: null, runMode: 'auto', dirName: 'du-an', uiChoice: null, uiRequests: [] };
const spec = replies[ANALYSIS_PROMPTS.spec] as SpecDoc;
const domain = replies[ANALYSIS_PROMPTS.domain] as DomainModel;
const acceptance: Acceptance = { scenarios: (replies[ACCEPT_PROMPTS.batch] as Acceptance).scenarios, flows: (replies[ACCEPT_PROMPTS.flows] as Acceptance).flows };
const confirmed = { features: proposal.features, answers: [], stackLocked: true, by: 'auto' } as unknown as Confirmed;
const inputs = { proposal, confirmed, spec, domain, acceptance, architecture: planArchitecture(confirmed, spec, domain, proposal.roadmap) };

function ctxWith(i: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const seen: CallRequest[] = [];
  const ctx = {
    inputs: i, feedback: [], level: 'normal',
    call: async (r: CallRequest) => { seen.push(r); const x = extra[r.promptVersion] ?? replies[r.promptVersion]; return { text: JSON.stringify(x), tokensIn: 1, tokensOut: 1, cacheHit: false }; },
  } as unknown as AgentContext;
  return { ctx, seen };
}

describe('Vá thiết kế module theo yêu cầu bổ sung (cr-design)', async () => {
  const prev = (await designTask(input).run(ctxWith(inputs).ctx)) as DesignBundle;
  const pack = loadComposedPack('react-nestjs-postgres');
  const prevBp = blueprintOf(input, designInputs(inputs), prev, pack.version);

  // CR: thêm chức năng bình luận (module mới, bảng mới, một requirement).
  const confirmed2 = { ...confirmed, features: [...confirmed.features, { id: 'F42', name: 'Bình luận sản phẩm', description: 'Khách đã đăng nhập bình luận', module: 'comments', priority: 'Must' as const, origin: 'cr' as const }] };
  const base = spec.requirements.find((r) => r.id === 'R13')!;
  const spec2: SpecDoc = { ...spec, requirements: [...spec.requirements, { ...base, id: 'R42', featureId: 'F42', title: 'Gửi bình luận sản phẩm' }] };
  const domain2: DomainModel = {
    ...domain,
    entities: [...domain.entities, { code: 'ENT-COMMENT', name: 'Bình luận', module: 'comments', description: '', fields: [{ name: 'content', label: 'Nội dung', type: 'text', required: true, unique: false, rule: '1–500 ký tự' }] }],
    permissions: [...domain.permissions, { role: 'ROLE-CUSTOMER', requirement: 'R42' }],
  };
  const inputs2 = { ...inputs, confirmed: confirmed2, spec: spec2, domain: domain2, acceptance: { ...acceptance, scenarios: [...acceptance.scenarios, { id: 'AC-R42-1', requirement: 'R42', kind: 'happy' as const, given: 'Khách đã đăng nhập', when: 'Gửi bình luận', then: 'Thấy bình luận' }] }, architecture: planArchitecture(confirmed2, spec2, domain2, proposal.roadmap) };
  const ep = { ...prev.iface.endpoints.find((e) => e.id === 'reviews.list')!, id: 'comments.list', module: 'comments', path: '/comments', requirements: ['R42'] };
  const page = { ...prev.iface.pages.find((p) => p.route === '/products/:code')!, route: '/binh-luan', name: 'Bình luận', apis: ['comments.list'], requirements: ['R42'] };
  const changed = { ...input, changes: [{ id: 'CR-01', text: 'Thêm bình luận sản phẩm', kind: 'feature' as const }] };

  it('thêm bảng, endpoint, trang mới; endpoint và trang cũ giữ nguyên từng byte; mang ghim bố cục bản trước', async () => {
    const { ctx, seen } = ctxWith(inputs2, { [CHANGE_PROMPTS.design]: { endpoints: [ep], pages: [page] } });
    const out = await patchDesignRun({ prev, prevSpec: spec, prevBp, input: changed })(ctx);
    expect(seen.map((s) => s.promptVersion)).toEqual([CHANGE_PROMPTS.design]);
    expect(seen[0]!.user).toContain('Gửi bình luận sản phẩm');
    expect(out.data.entities.map((e) => e.name)).toContain('Comment');
    expect(out.iface.endpoints.slice(0, prev.iface.endpoints.length).map((e) => stableJson(e))).toEqual(prev.iface.endpoints.map((e) => stableJson(e)));
    expect(out.iface.endpoints.at(-1)!.id).toBe('comments.list');
    expect(out.iface.pages.at(-1)!.route).toBe('/binh-luan');
    expect(out.layoutPin).toEqual(pinOf(prevBp));
    expect(blueprintOf(changed, designInputs(inputs2), out, pack.version).layoutPin).toEqual(pinOf(prevBp));
  });

  it('cổng G2 của việc Thiết kế đạt trên bản vá', async () => {
    const { ctx } = ctxWith(inputs2, { [CHANGE_PROMPTS.design]: { endpoints: [ep], pages: [page] } });
    const out = await patchDesignRun({ prev, prevSpec: spec, prevBp, input: changed })(ctx);
    expect(designTask(changed).gate!(out, inputs2)).toEqual([]);
  });

  it('đặc tả không đổi (chỉ sửa giao diện): không gọi AI, API và trang giữ nguyên', async () => {
    const { ctx, seen } = ctxWith(inputs);
    const out = await patchDesignRun({ prev, prevSpec: spec, prevBp, input: changed })(ctx);
    expect(seen).toHaveLength(0);
    expect(stableJson(out.iface)).toBe(stableJson(prev.iface));
  });
});

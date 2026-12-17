import type { Acceptance, Confirmed, DomainModel, SpecDoc, TopicFile } from '@aipco/contracts';
import { loadComposedPack } from '../../packs';
import { ACCEPT_PROMPTS } from '../agents/accept';
import { planArchitecture } from '../agents/arch';
import { blueprintOf, designInputs, designTask, type DesignBundle } from '../agents/build';
import { ANALYSIS_PROMPTS, type TeamInput } from '../agents/index';
import { shopvn } from '../agents/team-fixture';
import type { AgentContext, CallRequest } from '../types';

/**
 * Dữ liệu thử cho yêu cầu bổ sung (chỉ dùng trong test): ShopVN đã thiết kế xong (AI giả), và CR "thêm bình luận sản
 * phẩm" (chức năng F42, requirement R42, bảng ENT-COMMENT, module mới comments).
 */
export async function crFixture() {
  const { proposal, replies } = shopvn();
  const topic: TopicFile = { name: 'ShopVN', description: 'Web bán hàng thời trang cho shop nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'ban-hang', autoUi: false };
  const input: TeamInput = { projectId: '00000000-0000-4000-8000-000000000002', topic, docs: [], features: null, answers: null, runMode: 'auto', dirName: 'du-an', uiChoice: null, uiRequests: [] };
  const spec = replies[ANALYSIS_PROMPTS.spec] as SpecDoc;
  const domain = replies[ANALYSIS_PROMPTS.domain] as DomainModel;
  const acceptance: Acceptance = { scenarios: (replies[ACCEPT_PROMPTS.batch] as Acceptance).scenarios, flows: (replies[ACCEPT_PROMPTS.flows] as Acceptance).flows };
  const confirmed = { features: proposal.features, answers: [], stackLocked: true, by: 'auto' } as unknown as Confirmed;
  const inputs = { proposal, confirmed, spec, domain, acceptance, architecture: planArchitecture(confirmed, spec, domain, proposal.roadmap) };
  const ctxWith = (i: Record<string, unknown>, extra: Record<string, unknown> = {}) => {
    const seen: CallRequest[] = [];
    const ctx = {
      runId: 'r', taskId: 't', attempt: 1, pass: 0, inputs: i, feedback: [], level: 'normal', progress: () => {}, usage: () => {}, openTicket: () => {},
      call: async (r: CallRequest) => { seen.push(r); const raw = extra[r.promptVersion] ?? replies[r.promptVersion]; const x = typeof raw === 'function' ? (raw as (u: string) => unknown)(r.user) : raw; return { text: JSON.stringify(x), tokensIn: 1, tokensOut: 1, cacheHit: false }; },
    } as unknown as AgentContext;
    return { ctx, seen };
  };
  const prev = (await designTask(input).run(ctxWith(inputs).ctx)) as DesignBundle;
  const pack = loadComposedPack('react-nestjs-postgres');
  const prevBp = blueprintOf(input, designInputs(inputs), prev, pack.version);

  const confirmed2 = { ...confirmed, features: [...confirmed.features, { id: 'F42', name: 'Bình luận sản phẩm', description: 'Khách đã đăng nhập bình luận', module: 'comments', priority: 'Must' as const, origin: 'cr' as const }] };
  const base = spec.requirements.find((r) => r.id === 'R13')!;
  const spec2: SpecDoc = { ...spec, requirements: [...spec.requirements, { ...base, id: 'R42', featureId: 'F42', title: 'Gửi bình luận sản phẩm' }] };
  const domain2: DomainModel = {
    ...domain,
    entities: [...domain.entities, { code: 'ENT-COMMENT', name: 'Bình luận', module: 'comments', description: '', fields: [{ name: 'content', label: 'Nội dung', type: 'text', required: true, unique: false, rule: '1–500 ký tự' }] }],
    permissions: [...domain.permissions, { role: 'ROLE-CUSTOMER', requirement: 'R42' }],
  };
  const inputs2 = {
    ...inputs, confirmed: confirmed2, spec: spec2, domain: domain2,
    acceptance: { ...acceptance, scenarios: [...acceptance.scenarios, { id: 'AC-R42-1', requirement: 'R42', kind: 'happy' as const, given: 'Khách đã đăng nhập', when: 'Gửi bình luận', then: 'Thấy bình luận' }] },
    architecture: planArchitecture(confirmed2, spec2, domain2, proposal.roadmap),
  };
  const ep = { ...prev.iface.endpoints.find((e) => e.id === 'reviews.list')!, id: 'comments.list', module: 'comments', path: '/comments', requirements: ['R42'] };
  const page = { ...prev.iface.pages.find((p) => p.route === '/products/:code')!, route: '/binh-luan', name: 'Bình luận', apis: ['comments.list'], requirements: ['R42'] };
  const changed: TeamInput = { ...input, changes: [{ id: 'CR-01', text: 'Thêm bình luận sản phẩm', kind: 'feature' }] };
  return { input, inputs, inputs2, prev, prevBp, spec, ep, page, changed, ctxWith, packVersion: pack.version };
}

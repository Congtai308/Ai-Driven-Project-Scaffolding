import type { Acceptance, ArchitectureDoc, Confirmed, CriticReview, DomainModel, Proposal, QualityReview, SpecDoc } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { planArchitecture } from '../agents/arch';
import { ACCEPT_PROMPTS } from '../agents/accept';
import { ANALYSIS_PROMPTS, CRITIC_PROMPTS } from '../agents/index';
import { shopvn } from '../agents/team-fixture';
import type { AgentContext, CallRequest } from '../types';
import { patchAcceptRun, patchArchRun, patchCriticRun, patchDomainRun } from './patch-analysis';

const { proposal, replies } = shopvn();
const spec = replies[ANALYSIS_PROMPTS.spec] as SpecDoc;
const domain = replies[ANALYSIS_PROMPTS.domain] as DomainModel;
const acceptance: Acceptance = { scenarios: (replies[ACCEPT_PROMPTS.batch] as Acceptance).scenarios, flows: (replies[ACCEPT_PROMPTS.flows] as Acceptance).flows };
const confirmed = { features: proposal.features, answers: [], stackLocked: true, by: 'user' } as unknown as Confirmed;
const r02 = spec.requirements.find((r) => r.id === 'R02')!;
const spec2: SpecDoc = { ...spec, requirements: spec.requirements.map((r) => (r.id === 'R02' ? { ...r, constraints: [...r.constraints, 'Tối đa 120 ký tự'] } : r)) };

function ctxWith(inputs: Record<string, unknown>, reply: (r: CallRequest) => unknown = () => ({})) {
  const seen: CallRequest[] = [];
  const ctx = {
    inputs, feedback: [], level: 'normal', pass: 0, openTicket: () => undefined,
    call: async (r: CallRequest) => { seen.push(r); return { text: JSON.stringify(reply(r)), tokensIn: 1, tokensOut: 1, cacheHit: false }; },
  } as unknown as AgentContext;
  return { ctx, seen };
}

describe('Vá Mô hình nghiệp vụ, Tiêu chí, Phản biện, Kiến trúc theo phần chênh (S2-75)', () => {
  it('không requirement nào đổi: 0 lời gọi AI, giữ nguyên bản trước', async () => {
    const d = ctxWith({ confirmed, spec, domain });
    expect(await patchDomainRun(domain, spec)(d.ctx)).toBe(domain);
    const a = ctxWith({ spec, domain });
    expect(await patchAcceptRun(acceptance, spec)(a.ctx)).toBe(acceptance);
    const prevCritic: CriticReview = { issues: [], ticketsOpened: 0 };
    const c = ctxWith({ confirmed, spec, domain, review: { findings: [] } as unknown as QualityReview });
    expect(await patchCriticRun(prevCritic, spec)(c.ctx)).toBe(prevCritic);
    expect(d.seen.length + a.seen.length + c.seen.length).toBe(0);
  });

  it('sửa R02: Tiêu chí chỉ viết lại lô có R02, kịch bản requirement khác giữ nguyên; không gọi lại luồng màn hình', async () => {
    const mine = acceptance.scenarios.filter((s) => s.requirement === 'R02');
    const { ctx, seen } = ctxWith({ spec: spec2, domain }, () => ({ scenarios: mine.map((s) => ({ ...s, then: `${s.then} (mới)` })) }));
    const out = await patchAcceptRun(acceptance, spec)(ctx);
    expect(seen.map((s) => s.promptVersion)).toEqual([ACCEPT_PROMPTS.batch]);
    expect(seen[0]!.user).toContain(r02.title);
    expect(out.scenarios.filter((s) => s.requirement !== 'R02')).toEqual(acceptance.scenarios.filter((s) => s.requirement !== 'R02'));
    expect(out.scenarios.filter((s) => s.requirement === 'R02').every((s) => s.then.endsWith('(mới)'))).toBe(true);
    expect(out.flows).toEqual(acceptance.flows);
  });

  it('sửa R02: Phản biện chỉ đọc lô có R02, giữ phát hiện cũ của requirement khác', async () => {
    const old = { target: 'R05', kind: 'missing', severity: 'minor', owner: 'spec', message: 'cũ', suggestion: '' } as CriticReview['issues'][number];
    const { ctx, seen } = ctxWith({ confirmed, spec: spec2, domain, review: { findings: [] } as unknown as QualityReview }, () => ({ issues: [] }));
    const out = await patchCriticRun({ issues: [old], ticketsOpened: 0 }, spec)(ctx);
    expect(seen.map((s) => s.promptVersion)).toEqual([CRITIC_PROMPTS.review]);
    expect(out.issues).toContainEqual(old);
  });

  it('sửa R02: Mô hình nghiệp vụ dùng lượt sửa nhỏ, nhắc đúng R02', async () => {
    const { ctx, seen } = ctxWith({ confirmed, spec: spec2, domain }, () => ({ removed: [] }));
    const out = await patchDomainRun(domain, spec)(ctx);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.user).toContain('R02');
    expect(out.entities).toEqual(domain.entities);
  });

  it('Kiến trúc: giữ đúng mẫu đã có, không gọi AI', async () => {
    const prev: ArchitectureDoc = planArchitecture(confirmed, spec, domain, proposal.roadmap);
    const other = prev.scores.find((s) => s.pattern !== prev.pattern)!.pattern;
    const kept = { ...prev, pattern: other };
    const { ctx, seen } = ctxWith({ proposal: proposal as Proposal, confirmed, spec: spec2, domain });
    const out = await patchArchRun(kept)(ctx);
    expect(out.pattern).toBe(other);
    expect(seen).toHaveLength(0);
  });
});

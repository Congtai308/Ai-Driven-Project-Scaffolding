import { DESIGN_PROMPTS } from '../design/by-module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Blueprint } from '@aipco/blueprint';
import { ARTIFACT_PATHS, type Acceptance, type ArchitectureDoc, type ArchReview, type ChangeIntake, type ChangeRequest, type Confirmed, type CriticReview, type DomainModel, type ScaffoldReport, type SpecDoc, type TeamEvent, type TopicFile } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { ACCEPT_PROMPTS } from '../agents/accept';
import { DOMAIN_FIX_PROMPT } from '../agents/analysis';
import type { DesignBundle } from '../agents/build';
import { ANALYSIS_PROMPTS, aipsoTasks, type TeamInput } from '../agents/index';
import { shopvn } from '../agents/team-fixture';
import { sha256, stableJson } from '../../util';
import { runTeam, type TeamOptions } from '../engine';
import { MemoryStore } from '../memory-store';
import type { TeamTask } from '../types';
import { applyIntake, CHANGE_PROMPTS } from './intake';
import { gitMerge3 } from './khung-patch';
import { changeRunsFor, changeTasks } from './plan';

const topic: TopicFile = { name: 'ShopVN', description: 'Web bán hàng thời trang cho shop nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'ban-hang', autoUi: true };
const art = <T,>(store: MemoryStore, path: string) => (JSON.parse(store.files.get(path)!) as { data: T }).data;

describe('Kế hoạch yêu cầu bổ sung dùng chính việc của luồng chính', () => {
  it('sau một CR (thêm bình luận), chạy lại luồng chính: mọi việc bỏ qua, 0 lời gọi AI', async () => {
    const { replies } = shopvn();
    const disk = new Map<string, string>();
    const writer = { write: async (files: Map<string, string>) => { for (const [k, v] of files) disk.set(k, v); return { written: files.size, skipped: [] }; } };
    const input: TeamInput = { projectId: '00000000-0000-4000-8000-000000000001', topic, docs: [], features: null, answers: null, runMode: 'auto', dirName: 'du-an', agents: { accept: true, critic: true, ux: false } };
    const calls: string[] = [];
    const llm: TeamOptions['llm'] = async (req) => {
      calls.push(req.promptVersion);
      const raw = replies[req.promptVersion];
      const r = typeof raw === 'function' ? (raw as (u: string) => unknown)(req.user) : raw;
      if (!r) throw new Error(`Không có trả lời giả cho ${req.promptVersion}`);
      return { text: JSON.stringify(r), tokensIn: 10, tokensOut: 20, cacheHit: false };
    };
    const store = new MemoryStore();
    const go = async (tasks: TeamTask[]) => {
      const events: TeamEvent[] = [];
      const res = await runTeam({ runId: `r${calls.length}`, tasks, store, clock: { now: () => 0, sleep: async () => {} }, llm, budget: { maxAttemptsPerTask: 3 }, onEvent: (e) => events.push(e) });
      return { res, events };
    };

    // 1. Luồng chính tới dựng khung.
    expect((await go(aipsoTasks({ input, approvals: {}, writer }))).res.status).toBe('done');
    const spec = art<SpecDoc>(store, ARTIFACT_PATHS.spec);
    const domain = art<DomainModel>(store, ARTIFACT_PATHS.domain);
    const design = art<DesignBundle>(store, ARTIFACT_PATHS.design);
    const scaffold = art<ScaffoldReport>(store, ARTIFACT_PATHS.scaffold);
    const prevBp = JSON.parse(disk.get(`${scaffold.outDir}/blueprint.json`)!) as Blueprint;

    // 2. Yêu cầu bổ sung CR-01: thêm chức năng bình luận (đã qua tiếp nhận).
    const cr: ChangeRequest = { id: 'CR-01', text: 'Thêm bình luận sản phẩm cho khách đã đăng nhập', createdAt: '2026-12-17T00:00:00.000Z', status: 'running' };
    const f42 = { id: 'F42', name: 'Bình luận sản phẩm', description: 'Khách đã đăng nhập bình luận sản phẩm', module: 'comments', priority: 'Must' as const, origin: 'cr' as const };
    const intake: ChangeIntake = { kind: 'feature', summary: 'Thêm bình luận', features: [f42], removeRequirements: [], uiTargets: [], questions: [], assumptions: [] };
    const applied = applyIntake({ features: art<Confirmed>(store, ARTIFACT_PATHS.confirmed).features, intake, answers: null, proposalHash: sha256(stableJson(art(store, ARTIFACT_PATHS.proposal))), now: new Date('2026-12-17T00:00:00.000Z') });
    const input2: TeamInput = { ...input, ...applied, changes: [{ id: cr.id, text: cr.text, kind: 'feature' }] };
    const r13 = spec.requirements.find((r) => r.id === 'R13')!;
    replies[CHANGE_PROMPTS.spec] = { requirements: [{ ...r13, id: 'NEW1', featureId: 'F42', title: 'Gửi bình luận sản phẩm' }], removed: [] };
    replies[DOMAIN_FIX_PROMPT] = {
      entities: [{ code: 'ENT-COMMENT', name: 'Bình luận', module: 'comments', description: '', fields: [{ name: 'content', label: 'Nội dung', type: 'text', required: true, unique: false, rule: '1–500 ký tự' }] }],
      permissions: [...domain.permissions, { role: 'ROLE-CUSTOMER', requirement: 'R42' }],
      removed: [],
    };
    const batch = replies[ACCEPT_PROMPTS.batch] as Acceptance;
    replies[ACCEPT_PROMPTS.batch] = (u: string) => (u.includes('"id":"R42"')
      ? { scenarios: (['happy', 'error', 'edge'] as const).map((kind, i) => ({ id: `AC-R42-${i + 1}`, requirement: 'R42', kind, given: 'Khách đã đăng nhập', when: 'Gửi bình luận', then: 'Thấy bình luận' })) }
      : batch);
    const ep = { ...design.iface.endpoints.find((e) => e.id === 'reviews.list')!, id: 'comments.list', module: 'comments', path: '/comments', requirements: ['R42'] };
    const page = { ...design.iface.pages.find((p) => p.route === '/products/:code')!, route: '/binh-luan', name: 'Bình luận', apis: ['comments.list'], requirements: ['R42'] };
    // Thiết kế theo module: chỉ module mới comments được hỏi (module khác giữ nguyên).
    const apiOf = replies[DESIGN_PROMPTS.api] as (u: string) => unknown;
    const uiOf = replies[DESIGN_PROMPTS.ui] as (u: string) => unknown;
    replies[DESIGN_PROMPTS.api] = (u: string) => (u.includes('"module":{"id":"comments"') ? { endpoints: [ep] } : apiOf(u));
    replies[DESIGN_PROMPTS.ui] = (u: string) => (u.includes('"module":{"id":"comments"') ? { pages: [page] } : uiOf(u));

    const plan = changeRunsFor({
      input: input2, cr, intake, prevBp,
      prev: { spec, domain, acceptance: art<Acceptance>(store, ARTIFACT_PATHS.acceptance), criticReview: art<CriticReview>(store, ARTIFACT_PATHS.criticReview), archReview: art<ArchReview>(store, ARTIFACT_PATHS.archReview), architecture: art<ArchitectureDoc>(store, ARTIFACT_PATHS.architecture), design },
      khung: { writer, read: (p) => disk.get(p) ?? null, merge: gitMerge3(mkdtempSync(join(tmpdir(), 'merge3-'))), done: [], conflictDir: 'docs/build/CR-01/xung-dot' },
    });
    calls.length = 0;
    const crRun = await go(changeTasks(aipsoTasks({ input: input2, approvals: {}, writer }), plan.runs, plan.prev));
    expect(crRun.res.status).toBe("done");
    // Chỉ lượt vá, không viết lại cả đặc tả hay cả thiết kế.
    expect(calls).toContain(CHANGE_PROMPTS.spec);
    expect(calls.filter((c) => c === DESIGN_PROMPTS.api)).toHaveLength(1);
    expect(calls).not.toContain(DESIGN_PROMPTS.core);
    expect(calls).not.toContain(ANALYSIS_PROMPTS.spec);
    expect(calls).not.toContain(ANALYSIS_PROMPTS.domain);
    expect(calls.some((c) => c.startsWith('team-interface'))).toBe(false);
    expect(art<SpecDoc>(store, ARTIFACT_PATHS.spec).requirements.at(-1)!.id).toBe('R42');
    expect(disk.get(`${scaffold.outDir}/blueprint.json`)).toContain('"/binh-luan"');

    // 3. Chạy lại luồng chính với cùng đầu vào: không việc nào chạy, 0 lời gọi AI.
    calls.length = 0;
    const again = await go(aipsoTasks({ input: input2, approvals: {}, writer }));
    expect(again.res.status).toBe('done');
    expect(again.events.filter((e) => e.kind === 'task.start').map((e) => (e as { taskId: string }).taskId)).toEqual([]);
    expect(calls).toEqual([]);
  }, 300_000);

  it('giữ mà không có kết quả trước: báo lỗi lập trình', () => {
    const t = { id: 'x', agent: 'spec', step: 'analyze', inputs: [], output: { kind: 'k', path: 'k.json', schema: {} }, run: async () => 1 } as unknown as TeamTask;
    expect(() => changeTasks([t], new Map([['x', 'keep']]), new Map())).toThrow(/không có kết quả trước/);
  });
});

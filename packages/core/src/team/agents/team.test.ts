import { FIXTURES } from '@aipco/blueprint';
import type { Acceptance, Answers, Confirmed, DomainModel, Proposal, SpecDoc, TeamEvent, TopicFile } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { sha256, stableJson } from '../../util';
import { runTeam, type TeamOptions } from '../engine';
import { MemoryStore } from '../memory-store';
import { ANALYSIS_PROMPTS, CRITIC_PROMPTS, aipsoTasks, type TeamInput } from './index';

/**
 * Dữ liệu SRS dựng ngược từ mẫu ShopVN, để thiết kế module (dùng Agent dữ liệu và giao diện của bộ khung)
 * trả đúng phần data/iface của mẫu và bộ sinh khung chạy được trọn vẹn.
 */
type FxField = (typeof FIXTURES.ecommerce.data.entities)[number]['fields'][number];
const DOMAIN_TYPE = { string: 'text', text: 'longtext', int: 'int', money: 'money', bool: 'bool', datetime: 'datetime', enum: 'enum', ref: 'ref' } as const;
function domainField(x: FxField): DomainModel['entities'][number]['fields'][number] {
  const values = FIXTURES.ecommerce.data.enums?.find((e) => e.name === x.enum)?.values ?? [];
  const code = (name: string) => `ENT-${name.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase()}`;
  const rule = x.type === 'ref' ? code(x.ref!.entity) : x.type === 'enum' ? `Giá trị: ${values.join(', ')}` : x.max ? `Tối đa ${x.max} ký tự` : '';
  return { name: x.name, label: x.name, type: DOMAIN_TYPE[x.type as keyof typeof DOMAIN_TYPE], required: !x.nullable, unique: !!x.unique, rule };
}

function shopvn() {
  const f = FIXTURES.ecommerce;
  const moduleOf = (rid: string) => f.analysis.modules.find((m) => (m.requirements ?? []).includes(rid))?.id ?? 'orders';
  const entOwner = (name: string) => f.analysis.modules.find((m) => (m.entities ?? []).includes(name))?.id ?? 'core';
  const code = (name: string) => `ENT-${name.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase()}`;
  const features: Confirmed['features'] = f.analysis.requirements.map((r) => ({ id: r.id.replace('R', 'F'), name: r.title, description: r.description, module: moduleOf(r.id), priority: r.priority }));
  const proposal: Proposal = {
    slug: f.analysis.project.slug,
    systemType: f.analysis.project.type,
    summary: f.analysis.project.summary,
    goal: f.analysis.project.goal,
    features,
    roadmap: [{ name: 'Tích điểm thành viên', description: 'Cộng điểm theo đơn hàng', dependsOn: ['F06'] }],
    questions: f.analysis.clarifications.map((c, i) => ({ id: `Q${i + 1}`, question: c.question, why: '', options: c.options, suggested: c.default })),
  };
  const spec: SpecDoc = {
    requirements: f.analysis.requirements.map((r) => ({
      id: r.id,
      featureId: r.id.replace('R', 'F'),
      title: `Chức năng ${r.id}`,
      priority: r.priority,
      roles: r.roles.map((x) => `ROLE-${x}`),
      story: `Là người dùng, tôi muốn dùng ${r.id}`,
      description: `Mô tả ${r.id}`,
      preconditions: [],
      flow: [`Thực hiện ${r.id}`],
      result: `Kết quả ${r.id}`,
      errors: (r.edgeCases ?? []).map((e) => ({ case: e.case, message: e.result })),
      constraints: r.constraints ?? [],
      fe: '',
      be: '',
      db: '',
    })),
    nonFunctional: [],
  };
  const domain: DomainModel = {
    roles: f.analysis.roles.map((r) => ({ code: `ROLE-${r.id}`, name: r.name, kind: r.id.toLowerCase() as DomainModel['roles'][number]['kind'], description: r.description })),
    // Từ điển dữ liệu dựng ngược từ mẫu: Thiết kế phải lấy đúng các entity, trường này (không thiết kế lại).
    entities: f.data.entities.map((e) => ({ code: code(e.name), name: e.name, module: entOwner(e.name), description: '', fields: e.fields.filter((x) => x.type !== 'id').map(domainField) })),
    permissions: spec.requirements.flatMap((r) => r.roles.map((role) => ({ role, requirement: r.id }))),
    rules: [],
    states: [],
  };
  const acceptance: Acceptance = {
    scenarios: spec.requirements.flatMap((r) => [
      { id: `AC-${r.id}-1`, requirement: r.id, kind: 'happy' as const, given: 'g', when: 'w', then: 't' },
      { id: `AC-${r.id}-2`, requirement: r.id, kind: 'error' as const, given: 'g', when: 'w', then: 't' },
      { id: `AC-${r.id}-3`, requirement: r.id, kind: 'edge' as const, given: 'g', when: 'w', then: 't' },
    ]),
    flows: [],
  };
  const { defaults, api, ui, pages, auth } = f.iface;
  // Mẫu ShopVN có module chồng nhau (users/auth…); Kiến trúc mỗi requirement một module nên gộp lại.
  const merged: Record<string, string> = { users: 'auth', mailbox: 'mail', 'audit-logs': 'audit' };
  const endpoints = f.iface.endpoints.map((e) => ({ ...e, module: merged[e.module] ?? e.module }));
  const replies: Record<string, unknown> = {
    [ANALYSIS_PROMPTS.propose]: proposal,
    [ANALYSIS_PROMPTS.spec]: spec,
    [ANALYSIS_PROMPTS.domain]: domain,
    [ANALYSIS_PROMPTS.accept]: acceptance,
    [CRITIC_PROMPTS.review]: { issues: [] },
    [CRITIC_PROMPTS.stress]: { items: [{ name: 'Tích điểm thành viên', verdict: 'extend', modules: ['loyalty'], coreChanges: [], note: 'Thêm bảng điểm, đọc đơn hàng' }] },
    'team-interface-api.v3': { defaults, api, endpoints },
    'team-interface-ui.v3': { ui, pages, auth },
  };
  return { proposal, replies };
}

const topic: TopicFile = { name: 'ShopVN', description: 'Web bán hàng thời trang cho shop nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'ban-hang', autoUi: true };

function setup(runMode: 'auto' | 'review', answers: Answers | null = null, approvals = {}, dirName = 'du-an') {
  const { proposal, replies } = shopvn();
  const written = new Map<string, string>();
  const input: TeamInput = { projectId: '00000000-0000-4000-8000-000000000001', topic, docs: [], features: null, answers, runMode, dirName };
  const tasks = aipsoTasks({ input, approvals, writer: { write: async (files) => { for (const [k, v] of files) written.set(k, v); return { written: files.size, skipped: [] }; } } });
  const calls: string[] = [];
  const llm: TeamOptions['llm'] = async (req) => {
    calls.push(req.promptVersion);
    const raw = replies[req.promptVersion];
    const r = typeof raw === 'function' ? (raw as () => unknown)() : raw;
    if (!r) throw new Error(`Không có trả lời giả cho ${req.promptVersion}`);
    return { text: JSON.stringify(r), tokensIn: 10, tokensOut: 20, cacheHit: false };
  };
  return { tasks, llm, written, calls, proposal, replies };
}


/** Spec viết lại sau khi nhận phiếu: lần gọi thứ n đổi mô tả R07 (dữ liệu khác thì Phản biện chạy lại). */
function specRevises(s: ReturnType<typeof setup>) {
  const spec = s.replies[ANALYSIS_PROMPTS.spec] as SpecDoc;
  let n = 0;
  s.replies[ANALYSIS_PROMPTS.spec] = () => {
    n++;
    return { ...spec, requirements: spec.requirements.map((r) => (r.id === 'R07' && n > 1 ? { ...r, description: `${r.description} (bản sửa ${n})` } : r)) };
  };
}

async function go(s: ReturnType<typeof setup>, store: MemoryStore) {
  const events: TeamEvent[] = [];
  const clock = { now: () => 0, sleep: async () => {} };
  const res = await runTeam({ runId: 'r1', tasks: s.tasks, store, clock, llm: s.llm, budget: { maxAttemptsPerTask: 3 }, onEvent: (e) => events.push(e) });
  return { res, events };
}

describe('đội Agent POC theo SRS', () => {
  it('"Agent tự quyết": chạy một mạch tới khung đạt Validator, ghi khung vào dự án', async () => {
    const s = setup('auto');
    const store = new MemoryStore();
    const { res, events } = await go(s, store);
    const fails = events.filter((e) => e.kind === 'retry' || e.kind === 'task.fail');
    expect(fails).toEqual([]);
    expect(res.status).toBe('done');
    const report = JSON.parse(store.files.get('design/scaffold.json')!).data;
    expect(report.validator.errors).toBe(0);
    expect(report.counts.requirements).toBe(41);
    // Khung nằm trong thư mục con mang tên dự án, không lẫn với .aipso/ ở gốc thư mục dự án.
    expect(report.outDir).toBe('shopvn');
    expect(s.written.has('shopvn/PROMPT.md')).toBe(true);
    expect(s.written.has('shopvn/backend/prisma/schema.prisma')).toBe(true);
    expect([...s.written.keys()].every((k) => k.startsWith('shopvn/'))).toBe(true);
    // Dữ liệu lấy từ Mô hình nghiệp vụ, không gọi AI thiết kế lại entity.
    expect(s.calls.some((c) => c.startsWith('team-data'))).toBe(false);
    expect(report.counts.entities).toBe(FIXTURES.ecommerce.data.entities.length);
    // Báo cáo khung dễ đọc, có số liệu thật.
    const bao = s.written.get('shopvn/BAO-CAO-KHUNG.md')!;
    expect(bao).toContain('| Mục | Nội dung | Agent làm ra | File |');
    expect(bao).toContain('| Requirement | 41 |');
    expect(bao).toMatch(/\| Điểm chất lượng ISO\/IEC\/IEEE 29148 \| \d+\/100/);
    expect(bao).toContain(`| Bảng dữ liệu | ${FIXTURES.ecommerce.data.entities.length} |`);
    expect(bao).toContain('Agent Kiến trúc');
    // Lộ trình (FR-49): kiến trúc chừa chỗ, có trong báo cáo và ARCHITECTURE.md, không tạo bảng trước.
    expect(bao).toMatch(/\| Tích điểm thành viên \| Cộng điểm theo đơn hàng \| Gắn vào module [a-z-]+ \(dùng chung dữ liệu/);
    expect(s.written.get('shopvn/docs/ARCHITECTURE.md')).toContain('## 7. Lộ trình mở rộng (chừa chỗ, FR-49)');
    const review = JSON.parse(store.files.get('spec/review.json')!).data;
    expect(review.score).toBeGreaterThanOrEqual(85);
    expect(JSON.parse(store.files.get('spec/confirmed.json')!).data.by).toBe('auto');
  });

  it('thư mục dự án đã mang tên dự án thì khung ghi thẳng vào đó, không lồng thêm thư mục con', async () => {
    const s = setup('auto', null, {}, 'ShopVN');
    const { res } = await go(s, new MemoryStore());
    expect(res.status).toBe('done');
    expect(s.written.has('PROMPT.md')).toBe(true);
    expect(s.written.has('BAO-CAO-KHUNG.md')).toBe(true);
  });

  it('Agent viết chữ bị cấm thì trượt cổng ngay và viết lại, không để lọt tới G3', async () => {
    const s = setup('auto');
    const good = s.replies[ANALYSIS_PROMPTS.accept] as Acceptance;
    const bad = { ...good, scenarios: good.scenarios.map((x, k) => (k === 0 ? { ...x, then: 'Hiện thông báo nếu cần' } : x)) };
    let n = 0;
    s.replies[ANALYSIS_PROMPTS.accept] = () => (n++ === 0 ? bad : good);
    const { res, events } = await go(s, new MemoryStore());
    expect(res.status).toBe('done');
    expect(events.filter((e) => e.kind === 'retry').map((e) => (e as Extract<TeamEvent, { kind: 'retry' }>).taskId)).toEqual(['accept']);
  });

  it('Thiết kế viết chữ bị cấm thì trượt G2 và viết lại ngay, không để lọt tới G3', async () => {
    const s = setup('auto');
    const ui = s.replies['team-interface-ui.v3'] as { pages: { description: string }[] };
    const bad = { ...ui, pages: ui.pages.map((p, k) => (k === 0 ? { ...p, description: `${p.description}, v.v.` } : p)) };
    let n = 0;
    s.replies['team-interface-ui.v3'] = () => (n++ === 0 ? bad : ui);
    const { res, events } = await go(s, new MemoryStore());
    expect(res.status).toBe('done');
    const retries = events.filter((e) => e.kind === 'retry') as Extract<TeamEvent, { kind: 'retry' }>[];
    expect(retries.map((e) => e.taskId)).toEqual(['design']);
    expect(retries[0]!.reason).toMatch(/Chữ bị cấm/);
    expect(events.some((e) => e.kind === 'ticket.open')).toBe(false);
  });

  it('"Có điểm duyệt": dừng ở M2, rồi dừng duyệt thiết kế, duyệt xong mới dựng khung', async () => {
    const store = new MemoryStore();
    const first = await go(setup('review'), store);
    expect(first.res).toMatchObject({ status: 'paused', pauseReason: 'review' });
    expect(first.events.find((e) => e.kind === 'pause')).toMatchObject({ screen: 'M2' });

    const s1 = setup('review');
    const answers: Answers = { answers: { Q1: s1.proposal.questions[0]!.options[0]! }, stackLocked: true, proposalHash: sha256(stableJson(s1.proposal)), confirmedAt: '2026-12-04T00:00:00.000Z' };
    const second = await go(setup('review', answers), store);
    expect(second.res).toMatchObject({ status: 'paused', pauseReason: 'review' });
    expect(second.events.find((e) => e.kind === 'pause')).toMatchObject({ screen: 'M3' });
    expect(JSON.parse(store.files.get('spec/confirmed.json')!).data).toMatchObject({ by: 'user' });
    expect(store.files.has('design/scaffold.json')).toBe(false);

    const designHash = JSON.parse(store.files.get('design/modules.json')!).meta.hash;
    const s3 = setup('review', answers, { design: { hash: designHash, approvedAt: '2026-12-04T00:00:00.000Z' } });
    const third = await go(s3, store);
    expect(third.res.status).toBe('done');
    expect(s3.written.has('shopvn/PROMPT.md')).toBe(true);
    // Chạy tiếp từ checkpoint: không gọi lại AI cho phần đã xong.
    expect(s3.calls).toEqual([]);
  });

  it('Phản biện (FR-52, FR-62): lỗ hổng nghiêm trọng gửi phiếu cho Spec, Spec viết lại, vòng phản biện sau sạch thì chạy tiếp', async () => {
    const s = setup('auto');
    let round = 0;
    s.replies[CRITIC_PROMPTS.review] = () =>
      round++ === 0
        ? { issues: [{ target: 'R07', kind: 'contradiction', severity: 'critical', owner: 'spec', message: 'R07 cho hủy đơn đã giao, ST-ORDER không cho', suggestion: 'Chỉ hủy khi đơn Chờ xác nhận' }] }
        : { issues: [] };
    specRevises(s);
    const store = new MemoryStore();
    const { res, events } = await go(s, store);
    expect(res.status).toBe('done');
    const opened = events.filter((e) => e.kind === 'ticket.open') as Extract<TeamEvent, { kind: 'ticket.open' }>[];
    expect(opened.map((e) => [e.ticket.fromAgent, e.ticket.toAgent, e.ticket.severity])).toEqual([['critic', 'spec', 'critical']]);
    expect(events).toContainEqual(expect.objectContaining({ kind: 'ticket.route', toTask: 'spec' }));
    expect(s.calls.filter((c) => c === ANALYSIS_PROMPTS.spec)).toHaveLength(2);
    // Spec nhận phiếu qua feedback; phiếu đóng khi Spec ghi lại requirements.
    expect(events).toContainEqual(expect.objectContaining({ kind: 'ticket.close' }));
    const review = JSON.parse(store.files.get('spec/review.json')!).data;
    expect(review).toMatchObject({ issues: [], ticketsOpened: 0 });
    const archReview = JSON.parse(store.files.get('design/arch-review.json')!).data;
    expect(archReview.items).toEqual([expect.objectContaining({ name: 'Tích điểm thành viên', verdict: 'extend' })]);
    // Báo cáo khung có dòng Phản biện (code + AI) và bảng sức chịu kiến trúc.
    const bao = s.written.get('shopvn/BAO-CAO-KHUNG.md')!;
    expect(bao).toContain('0 lỗ hổng AI tìm theo bảng tiêu chí');
    expect(bao).toContain('| Sức chịu kiến trúc | 1 chức năng lộ trình đã thử xếp, 0 phải sửa lõi |');
    expect(bao).toContain('| Tích điểm thành viên | Mở rộng, không sửa lõi | loyalty | Thêm bảng điểm, đọc đơn hàng |');
  });

  it('Phản biện vẫn thấy lỗ hổng nghiêm trọng sau 2 vòng: tạm dừng chờ người dùng, không thiết kế tiếp', async () => {
    const s = setup('auto');
    s.replies[CRITIC_PROMPTS.review] = { issues: [{ target: 'R07', kind: 'missing', severity: 'critical', owner: 'spec', message: 'Thiếu thời hạn hủy đơn', suggestion: '' }] };
    specRevises(s);
    const store = new MemoryStore();
    const { res } = await go(s, store);
    expect(res).toMatchObject({ status: 'paused', pauseReason: 'tickets' });
    expect(store.files.has('design/modules.json')).toBe(false);
    expect(s.calls.filter((c) => c === ANALYSIS_PROMPTS.spec)).toHaveLength(3);
  });

});

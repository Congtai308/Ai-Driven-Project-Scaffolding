import { memoryReaders, renderProjectReport, reportDataFrom } from './project-report';
import { FIXTURES } from '@aipco/blueprint';
import type { Acceptance, Answers, SpecDoc, TeamEvent, TopicFile } from '@aipco/contracts';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { sha256, stableJson } from '../../util';
import { runTeam, type TeamOptions } from '../engine';
import { MemoryStore } from '../memory-store';
import { validatePlan } from '../plan';
import { ACCEPT_PROMPTS, ANALYSIS_PROMPTS, CRITIC_PROMPTS, DOMAIN_FIX_PROMPT, SPEC_FIX_PROMPT, aipsoTasks, ticketsFromReview, type TeamInput } from './index';
import { shopvn } from './team-fixture';
import { DESIGN_PROMPTS } from '../design/by-module';


/** Chép thư mục bằng đọc/ghi từng file: cpSync không chép được vào thư mục tạm có dấu tiếng Việt trên Windows (CI). */
function copyDir(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const e of readdirSync(from, { withFileTypes: true })) {
    if (e.isDirectory()) copyDir(join(from, e.name), join(to, e.name));
    else writeFileSync(join(to, e.name), readFileSync(join(from, e.name)));
  }
}

const topic: TopicFile = { name: 'ShopVN', description: 'Web bán hàng thời trang cho shop nhỏ', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'ban-hang', autoUi: true };

function setup(runMode: 'auto' | 'review', answers: Answers | null = null, approvals = {}, dirName = 'du-an', agents?: TeamInput['agents'], packsDir?: string) {
  const { proposal, replies } = shopvn();
  const written = new Map<string, string>();
  const input: TeamInput = { projectId: '00000000-0000-4000-8000-000000000001', topic, docs: [], features: null, answers, runMode, dirName, ...(agents ? { agents } : {}) };
  const tasks = aipsoTasks({ input, approvals, writer: { write: async (files) => { for (const [k, v] of files) written.set(k, v); return { written: files.size, skipped: [] }; } }, ...(packsDir ? { packsDir } : {}) });
  const calls: string[] = [];
  const llm: TeamOptions['llm'] = async (req) => {
    calls.push(req.promptVersion);
    const raw = replies[req.promptVersion];
    const r = typeof raw === 'function' ? (raw as (u: string) => unknown)(req.user) : raw;
    if (!r) throw new Error(`Không có trả lời giả cho ${req.promptVersion}`);
    return { text: JSON.stringify(r), tokensIn: 10, tokensOut: 20, cacheHit: false };
  };
  return { tasks, llm, written, calls, proposal, replies, input };
}


/** Spec viết lại sau khi nhận phiếu: lần gọi thứ n đổi mô tả R07 (dữ liệu khác thì Phản biện chạy lại). */
function specRevises(s: ReturnType<typeof setup>) {
  const spec = s.replies[ANALYSIS_PROMPTS.spec] as SpecDoc;
  let n = 0;
  s.replies[ANALYSIS_PROMPTS.spec] = () => {
    n++;
    return { ...spec, requirements: spec.requirements.map((r) => (r.id === 'R07' && n > 1 ? { ...r, description: `${r.description} (bản sửa ${n})` } : r)) };
  };
  // Đề lớn chia lô (S2-79): lô chứa R07 viết lại từ lần thứ hai.
  const key = `${ANALYSIS_PROMPTS.spec}+${ANALYSIS_PROMPTS.specBatch}`;
  const batch = s.replies[key] as (u: string) => SpecDoc;
  let k = 0;
  s.replies[key] = (u: string) => {
    const out = batch(u);
    if (!out.requirements.some((r) => r.id === 'R07')) return out;
    k++;
    return { ...out, requirements: out.requirements.map((r) => (r.id === 'R07' && k > 1 ? { ...r, description: `${r.description} (bản sửa ${k})` } : r)) };
  };
}

async function go(s: ReturnType<typeof setup>, store: MemoryStore) {
  const events: TeamEvent[] = [];
  const clock = { now: () => 0, sleep: async () => {} };
  const res = await runTeam({ runId: 'r1', tasks: s.tasks, store, clock, llm: s.llm, budget: { maxAttemptsPerTask: 3 }, onEvent: (e) => events.push(e) });
  return { res, events };
}

/**
 * Báo cáo dự án (S2-91) dựng từ dữ liệu của lần chạy trong bộ nhớ: nội dung báo cáo khung cũ nằm ở mục 5; BAO-CAO-KHUNG.md ở
 * gốc khung chỉ trỏ sang.
 */
function projectReport(s: { written: Map<string, string> }, store: MemoryStore): string {
  expect(s.written.get('shopvn/BAO-CAO-KHUNG.md')).toContain('docs/BAO-CAO-DU-AN.md');
  const khung = new Map([...s.written].filter(([k]) => k.startsWith('shopvn/')).map(([k, v]) => [k.slice('shopvn/'.length), v]));
  return renderProjectReport(reportDataFrom(memoryReaders(store.files, khung)));
}

describe('đội Agent POC theo SRS', () => {
  it('dự án cũ đã dựng khung bằng cách thiết kế cũ (một lượt cho cả web): Chạy tiếp không thiết kế lại, 0 lời gọi AI (S2-78, L-15)', async () => {
    const store = new MemoryStore();
    const s = setup('auto');
    expect((await go(s, store)).res.status).toBe('done');
    // Giả lập bản cũ: artifact thiết kế ghi phiên bản prompt của cách cũ.
    const art = JSON.parse(store.files.get('design/modules.json')!);
    art.meta.inputs['@version'] = sha256('interface-api.v4+interface-ui.v4');
    store.files.set('design/modules.json', JSON.stringify(art));
    const again = setup('auto');
    const r = await go(again, store);
    expect(r.res.status).toBe('done');
    expect(again.calls).toEqual([]);
    expect(r.events.filter((e) => e.kind === 'task.start')).toEqual([]);
  });

  it('lỗi do mẫu của AIPSO (anchor cố định trong stack-pack): không mở phiếu cho Agent nào, G3 đạt kèm cảnh báo [lỗi mẫu AIPSO] (L-07)', async () => {
    const packs = mkdtempSync(join(tmpdir(), 'packs-'));
    copyDir(join(dirname(fileURLToPath(import.meta.url)), '../../../../../stack-packs'), packs);
    const proc = join(packs, 'core/files/PROCESS.md.eta');
    writeFileSync(proc, `${readFileSync(proc, 'utf8')}
- Ví dụ \`docs/API.md#khong-co-muc-nay\`
`);
    const s = setup('auto', null, {}, 'du-an', undefined, packs);
    const store = new MemoryStore();
    const { res, events } = await go(s, store);
    expect(res.status).toBe('done');
    expect(events.filter((e) => e.kind === 'ticket.open' && e.ticket.fromAgent === 'scaffold')).toEqual([]);
    const report = JSON.parse(store.files.get('design/scaffold.json')!).data;
    expect(report.validator.errors).toBe(0);
    expect(report.validator.issues.some((x: string) => x.startsWith('[lỗi mẫu AIPSO] [prompt-anchor]') && x.includes('khong-co-muc-nay'))).toBe(true);
    expect(events.filter((e) => e.kind === 'gate' && e.gateId === 'G3').at(-1)).toMatchObject({ passed: true });
    expect(projectReport(s, store)).toContain('lỗi mẫu AIPSO');
  });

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
    // contentHash theo nội dung file khung (trừ báo cáo có mã lần chạy): khung đổi (kể cả số lượng giữ nguyên) thì G3 chạy lại.
    const files = [...s.written.entries()].filter(([k]) => k.startsWith('shopvn/') && k !== 'shopvn/BAO-CAO-KHUNG.md').map(([k, v]) => [k.slice('shopvn/'.length), v] as const);
    expect(report.contentHash).toBe(sha256(stableJson(Object.fromEntries(files.sort(([x], [y]) => (x < y ? -1 : 1))))));
    expect(s.written.has('shopvn/PROMPT.md')).toBe(true);
    expect(s.written.has('shopvn/backend/prisma/schema.prisma')).toBe(true);
    expect([...s.written.keys()].every((k) => k.startsWith('shopvn/'))).toBe(true);
    // Dữ liệu lấy từ Mô hình nghiệp vụ, không gọi AI thiết kế lại entity.
    expect(s.calls.some((c) => c.startsWith('team-data'))).toBe(false);
    expect(report.counts.entities).toBe(FIXTURES.ecommerce.data.entities.length);
    // Báo cáo khung dễ đọc, có số liệu thật.
    const bao = projectReport(s, store);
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
    // Lượt trang của module đầu tiên viết chữ bị cấm ở lần đầu; các module khác đúng.
    const ui = s.replies[DESIGN_PROMPTS.ui] as (u: string) => { pages: { description: string }[] };
    let bad: string | null = null;
    const seen = new Set<string>();
    s.replies[DESIGN_PROMPTS.ui] = (u: string) => {
      const out = ui(u);
      const mod = /"module":\{"id":"([a-z-]+)"/.exec(u)![1]!;
      seen.add(mod);
      if (bad !== null || !out.pages.length) return out;
      bad = mod;
      return { pages: out.pages.map((p, k) => (k === 0 ? { ...p, description: `${p.description}, v.v.` } : p)) };
    };
    const { res, events } = await go(s, new MemoryStore());
    expect(res.status).toBe('done');
    // Lần làm lại chỉ hỏi lại module có lỗi (module khác dùng kết quả lần trước): mỗi module 1 lượt, module lỗi 2 lượt.
    const ask = s.calls.filter((c) => c === DESIGN_PROMPTS.ui).length;
    expect(ask).toBe(seen.size + 1);
    expect(s.calls.filter((c) => c === DESIGN_PROMPTS.core)).toHaveLength(1);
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

    // Mã băm lấy từ đề xuất đã lưu (code chỉnh đề xuất theo mức hỏi sau khi Spec trả về), như extension làm ở M2.
    const s1Proposal = setup('review').proposal;
    const saved = JSON.parse(store.files.get('spec/proposal.json')!).data as typeof s1Proposal;
    const answers: Answers = { answers: { Q1: s1Proposal.questions[0]!.options[0]! }, stackLocked: true, proposalHash: sha256(stableJson(saved)), confirmedAt: '2026-12-04T00:00:00.000Z' };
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
    // Spec chạy hai lần (đề 41 chức năng chia 4 lô mỗi lần).
    expect(events.filter((e) => e.kind === 'task.start' && e.taskId === 'spec')).toHaveLength(2);
    expect(s.calls.filter((c) => c === `${ANALYSIS_PROMPTS.spec}+${ANALYSIS_PROMPTS.specBatch}`)).toHaveLength(8);
    // Spec nhận phiếu qua feedback; phiếu đóng khi Spec ghi lại requirements.
    expect(events).toContainEqual(expect.objectContaining({ kind: 'ticket.close' }));
    const review = JSON.parse(store.files.get('spec/review.json')!).data;
    expect(review).toMatchObject({ issues: [], ticketsOpened: 0 });
    const archReview = JSON.parse(store.files.get('design/arch-review.json')!).data;
    expect(archReview.items).toEqual([expect.objectContaining({ name: 'Tích điểm thành viên', verdict: 'extend' })]);
    // Báo cáo khung có dòng Phản biện (code + AI) và bảng sức chịu kiến trúc.
    const bao = projectReport(s, store);
    expect(bao).toContain('0 lỗ hổng AI tìm theo bảng tiêu chí');
    expect(bao).toContain('| Sức chịu kiến trúc | 1 chức năng lộ trình đã thử xếp, 0 phải sửa lõi |');
    expect(bao).toContain('| Tích điểm thành viên | Mở rộng, không sửa lõi | loyalty | Thêm bảng điểm, đọc đơn hàng |');
  });

  it('Phản biện vẫn thấy lỗi nặng sau 2 vòng sửa: chỉ ghi lại, không bắt sửa nữa, đi tiếp tới khung', async () => {
    const s = setup('auto');
    s.replies[CRITIC_PROMPTS.verify] = s.replies[CRITIC_PROMPTS.review] = { issues: [{ target: 'R07', kind: 'missing', severity: 'critical', owner: 'spec', message: 'Thiếu thời hạn hủy đơn', suggestion: '' }] };
    specRevises(s);
    const store = new MemoryStore();
    const { res, events } = await go(s, store);
    expect(res.status).toBe('done');
    // Spec chạy ba lần: lượt đầu và hai vòng phiếu (chia 4 lô mỗi lần).
    expect(events.filter((e) => e.kind === 'task.start' && e.taskId === 'spec')).toHaveLength(3);
    expect(s.calls.filter((c) => c === `${ANALYSIS_PROMPTS.spec}+${ANALYSIS_PROMPTS.specBatch}`)).toHaveLength(12);
    expect(JSON.parse(store.files.get('spec/critic.json')!).data).toMatchObject({ ticketsOpened: 0, round: 2, issues: [expect.objectContaining({ target: 'R07' })] });
    expect(store.files.has('design/modules.json')).toBe(true);
  });

  it('8 tổ hợp bật/tắt Agent tick thêm: kế hoạch hợp lệ, Agent tắt không có trong kế hoạch', () => {
    for (const accept of [true, false]) for (const critic of [true, false]) for (const ux of [true, false]) {
      const s = setup('auto');
      const input = { ...s.input, agents: { accept, critic, ux } };
      const ids = aipsoTasks({ input, approvals: {}, writer: { write: async () => ({ written: 0, skipped: [] }) }, ux: { skillsDir: 'x', uiDir: 'y' } }).map((t) => t.id);
      expect(() => validatePlan(aipsoTasks({ input, approvals: {}, writer: { write: async () => ({ written: 0, skipped: [] }) }, ux: { skillsDir: 'x', uiDir: 'y' } }))).not.toThrow();
      expect(ids.includes('accept')).toBe(accept);
      expect(ids.includes('critic') && ids.includes('arch-review')).toBe(critic);
      expect(ids.includes('ux-direction')).toBe(ux);
      expect(ids).toEqual(expect.arrayContaining(['spec', 'domain', 'quality', 'arch', 'design', 'scaffold']));
    }
  });

  it('Agent Test (S2-83): tắt mặc định; bật ở M1 thì sinh test sau thiết kế; có build thì tự bật, build-preflight chờ test', () => {
    const writer = { write: async () => ({ written: 0, skipped: [] }) };
    const s = setup('auto');
    const plain = aipsoTasks({ input: s.input, approvals: {}, writer });
    expect(plain.some((t) => t.agent === 'test')).toBe(false);
    const on = aipsoTasks({ input: { ...s.input, agents: { test: true } }, approvals: {}, writer });
    expect(on.filter((t) => t.agent === 'test').map((t) => [t.id, t.step])).toEqual([['test-plan', 'design'], ['test-files', 'design']]);
    expect(() => validatePlan(on)).not.toThrow();
    const rt = { shell: {} as never, codeAgent: {} as never, projectDir: 'p', aipsoDir: 'p/.aipso', khungDir: 'p/k' };
    const plan = { foundation: { key: 'foundation', moduleId: null, taskIds: ['T01'], dependsOn: [], zone: [], restricted: false }, modules: [], integration: { key: 'integration', moduleId: null, taskIds: ['T02'], dependsOn: [], zone: [], restricted: false } } as never;
    const build = { request: { mode: 'sequential', workers: 1, requestedAt: '2026-12-18T00:00:00.000Z', rescaffoldOk: false }, plan, rt } as never;
    const withBuild = aipsoTasks({ input: s.input, approvals: {}, writer, build, runtime: {} as never });
    expect(withBuild.filter((t) => t.agent === 'test').map((t) => [t.id, t.step])).toEqual([['test-plan', 'build'], ['test-files', 'build']]);
    expect(withBuild.find((t) => t.id === 'test-files')!.inputs).toContain('g3');
    expect(withBuild.find((t) => t.id === 'build-preflight')!.optionalInputs).toContain('testFiles');
    expect(() => validatePlan(withBuild)).not.toThrow();
  });

  it('S2-136: tắt công tắc test nghiệm thu thì có build cũng không có việc test, không có build-verify', () => {
    const writer = { write: async () => ({ written: 0, skipped: [] }) };
    const s = setup('auto');
    const rt = { shell: {} as never, codeAgent: {} as never, projectDir: 'p', aipsoDir: 'p/.aipso', khungDir: 'p/k' };
    const plan = { foundation: { key: 'foundation', moduleId: null, taskIds: ['T01'], dependsOn: [], zone: [], restricted: false }, modules: [], integration: { key: 'integration', moduleId: null, taskIds: ['T02'], dependsOn: [], zone: [], restricted: false } } as never;
    const build = { request: { mode: 'sequential', workers: 1, requestedAt: '2026-12-30T00:00:00.000Z', rescaffoldOk: false }, plan, rt } as never;
    const off = aipsoTasks({ input: { ...s.input, agents: { test: true }, acceptance: false }, approvals: {}, writer, build, runtime: {} as never });
    expect(off.some((t) => t.agent === 'test' || t.id === 'build-verify')).toBe(false);
    expect(() => validatePlan(off)).not.toThrow();
  });

  it('tắt cả ba Agent tick thêm: chạy tới khung, Validator 0 lỗi, không gọi AI Tiêu chí chấp nhận / Phản biện', async () => {
    const s = setup('auto', null, {}, 'du-an', { accept: false, critic: false, ux: false });
    const store = new MemoryStore();
    const { res } = await go(s, store);
    expect(res.status).toBe('done');
    expect(s.calls).not.toContain(ANALYSIS_PROMPTS.accept);
    expect(s.calls).not.toContain(CRITIC_PROMPTS.review);
    const review = JSON.parse(store.files.get('spec/review.json')!).data;
    expect(review.byCriterion).not.toHaveProperty('verifiable');
    const scaffold = JSON.parse(store.files.get('design/scaffold.json')!).data;
    expect(scaffold.validator.errors).toBe(0);
    expect(projectReport(s, store)).toContain('Không bật Agent này');
  });

  it('chỉ tắt Tiêu chí chấp nhận: vẫn tới khung Validator 0 lỗi', async () => {
    const s = setup('auto', null, {}, 'du-an', { accept: false, critic: true, ux: false });
    const store = new MemoryStore();
    const { res } = await go(s, store);
    expect(res.status).toBe('done');
    expect(JSON.parse(store.files.get('design/scaffold.json')!).data.validator.errors).toBe(0);
  });

});

describe('khuôn của bước Thiết kế không chặn đề lớn (L-48)', () => {
  it('trên 10 câu làm rõ, có câu nhập tự do không lựa chọn: thiết kế qua G2', async () => {
    const s = setup('auto');
    s.proposal.questions.push(...Array.from({ length: 12 }, (_, i) => ({ ...s.proposal.questions[0]!, id: `Q${50 + i}`, question: `Giới hạn số ${i}?`, kind: 'text' as const, options: [], suggested: '5' })));
    const store = new MemoryStore();
    const { res } = await go(s, store);
    expect(res.status).toBe('done');
    expect(store.files.has('design/modules.json')).toBe(true);
  });

  it('phần ghép bằng code sai khuôn: dừng trước khi gọi AI thiết kế, không làm lại', async () => {
    const s = setup('auto');
    const design = s.tasks.find((t) => t.id === 'design')!;
    const run = design.run;
    design.run = (ctx) => run({ ...ctx, inputs: { ...ctx.inputs, spec: { ...(ctx.inputs.spec as SpecDoc), requirements: (ctx.inputs.spec as SpecDoc).requirements.map((r, i) => (i ? r : { ...r, title: '' })) } } });
    const { res, events } = await go(s, new MemoryStore());
    expect(res).toMatchObject({ status: 'paused', pauseReason: 'fix' });
    expect(s.calls.filter((c) => c.startsWith('interface-'))).toEqual([]);
    expect(events.filter((e) => e.kind === 'retry')).toEqual([]);
  });
});

describe('sửa lỗ hổng còn lại của lần chạy trước (L-49)', () => {
  it('chỉ vá phần bị nêu ở mọi Agent: thêm requirement còn thiếu, không viết lại cả bộ', async () => {
    const store = new MemoryStore();
    const one = setup('auto');
    expect((await go(one, store)).res.status).toBe('done');
    const spec = JSON.parse(store.files.get('spec/spec.json')!).data as SpecDoc;
    const r07 = spec.requirements.find((r) => r.id === 'R07')!;
    const r10 = spec.requirements.find((r) => r.id === 'R10')!;
    const issues = [
      { target: 'R07', kind: 'contradiction' as const, severity: 'critical' as const, owner: 'spec' as const, message: 'R07 trái R08', suggestion: '' },
      { target: r10.featureId, kind: 'missing' as const, severity: 'critical' as const, owner: 'spec' as const, message: 'Chưa có requirement xem lại hồ sơ', suggestion: '' },
    ];
    for (const t of ticketsFromReview({ issues, ticketsOpened: 0 }, [], '2026-12-23T00:00:00.000Z')) await store.write(`issues/${t.id}.json`, t);

    const two = setup('auto');
    const asked: string[] = [];
    two.replies[SPEC_FIX_PROMPT] = (u: string) => {
      asked.push(u);
      return { requirements: [{ ...r07, description: 'R07 đã khớp R08' }, { ...r10, id: 'NEW1', title: 'Xem lại hồ sơ đã lưu' }] };
    };
    two.replies[DOMAIN_FIX_PROMPT] = { permissions: [...(JSON.parse(store.files.get('spec/domain.json')!).data.permissions), { role: 'ROLE-CUSTOMER', requirement: 'R42' }] };
    two.replies[ACCEPT_PROMPTS.batch] = (u: string) => ({
      scenarios: (JSON.parse(u.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!) as { requirements: { id: string }[] }).requirements.flatMap((r) => (['happy', 'error', 'edge'] as const).map((kind, k) => ({ id: `AC-${r.id}-${k + 1}`, requirement: r.id, kind, given: 'mới', when: 'w', then: 't' }))),
    });
    const { events } = await go(two, store);
    const now = JSON.parse(store.files.get('spec/spec.json')!).data as SpecDoc;
    expect(now.requirements).toHaveLength(spec.requirements.length + 1);
    expect(now.requirements.at(-1)).toMatchObject({ id: 'R42', title: 'Xem lại hồ sơ đã lưu', featureId: r10.featureId });
    expect(asked).toHaveLength(1);
    expect(two.calls.filter((c) => c.startsWith(ANALYSIS_PROMPTS.spec) || c.startsWith('domain-core') || c.startsWith('domain-module') || c === ANALYSIS_PROMPTS.domain || c === CRITIC_PROMPTS.review)).toEqual([]);
    expect(two.calls).toContain(CRITIC_PROMPTS.verify);
    const acc = JSON.parse(store.files.get('spec/acceptance.json')!).data as Acceptance;
    expect([...new Set(acc.scenarios.filter((s) => s.given === 'mới').map((s) => s.requirement))]).toEqual(['R07', 'R42']);
    expect(events.filter((e) => e.kind === 'ticket.close')).toHaveLength(1);
  });

  it('bị ngắt sau khi vá Spec: chạy lại vẫn chỉ vá Mô hình nghiệp vụ theo phần đã đổi', async () => {
    const store = new MemoryStore();
    expect((await go(setup('auto'), store)).res.status).toBe('done');
    const file = JSON.parse(store.files.get('spec/spec.json')!) as { meta: { hash: string }; data: SpecDoc };
    await store.write('history/spec.json', { hash: file.meta.hash, data: file.data });
    const data = { ...file.data, requirements: file.data.requirements.map((r) => (r.id === 'R07' ? { ...r, description: 'Đã sửa' } : r)) };
    await store.write('spec/spec.json', { meta: { ...file.meta, hash: sha256(stableJson(data)) }, data });
    const two = setup('auto');
    two.replies[DOMAIN_FIX_PROMPT] = { rules: [{ code: 'BR-90', statement: 'Hủy trong 15 phút', requirements: ['R07'] }] };
    await go(two, store);
    expect(two.calls[0]).toBe(DOMAIN_FIX_PROMPT);
    expect(two.calls.filter((c) => /^domain-(core|module)/.test(c))).toEqual([]);
  });
});

describe('chỉ mục khai trong SRS (S2-142)', () => {
  it('vào thiết kế và schema.prisma; dự án đã thiết kế khai thêm chỉ mục thì không gọi AI lại', async () => {
    const store = new MemoryStore();
    const first = setup('auto');
    expect((await go(first, store)).res.status).toBe('done');
    const domain = JSON.parse(store.files.get('spec/domain.json')!).data as { entities: { code: string; fields: { name: string; type: string; unique: boolean }[] }[] };
    const isPlainText = (f: { name: string; type: string; unique: boolean }) => f.type === 'text' && !f.unique && !/email|password/i.test(f.name);
    const plain = JSON.parse(store.files.get('design/modules.json')!).data.data.entities as { indexes?: unknown }[];
    // Không khai trong SRS vẫn có chỉ mục mặc định (S2-143).
    expect(plain.some((e) => 'indexes' in e)).toBe(true);
    // Một cột mặc định không đánh chỉ mục: trường chữ thường của bảng không phải tài khoản.
    const target = domain.entities.find((e) => e.code !== 'ENT-USER' && e.fields.some(isPlainText))!;
    const column = target.fields.find(isPlainText)!.name;

    const s = setup('auto');
    const input = { ...s.input, srsIndexes: [{ entity: target.code, fields: [column] }] };
    s.tasks = aipsoTasks({ input, approvals: {}, writer: { write: async (files) => { for (const [k, v] of files) s.written.set(k, v); return { written: files.size, skipped: [] }; } } });
    expect((await go(s, store)).res.status).toBe('done');
    expect(s.calls.filter((c) => Object.values(DESIGN_PROMPTS).some((p) => c.startsWith(p)))).toEqual([]);
    expect([...s.written.entries()].find(([k]) => k.endsWith('schema.prisma'))![1]).toContain(`@@index([${column}])`);
  });
});

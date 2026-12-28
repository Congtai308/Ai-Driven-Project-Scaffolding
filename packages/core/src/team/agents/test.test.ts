import { assembleBlueprint, ecommerceFixture, TestPlan, type AcceptanceTest, type Blueprint } from '@aipco/blueprint';
import type { ScaffoldReport, TestsDoc } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { crFixture } from '../change/cr-fixture';
import { openLots } from '../lots';
import { MemoryStore } from '../memory-store';
import type { AgentContext, CallRequest } from '../types';
import { applyFixed, reviewFailingTests, TEST_PROMPTS, testFilesFor, testFilesTask, testIssues, testPlanTask } from './test';

/** Test hợp lệ theo thiết kế: gọi đúng endpoint của requirement (tham số đường dẫn thay bằng 1). */
function testsFor(bp: Blueprint, scopes: string[], bad: string[] = []): AcceptanceTest[] {
  const out: AcceptanceTest[] = [];
  for (const scope of scopes) {
    // Requirement chỉ có giao diện (không endpoint riêng): gọi một endpoint có thật, vẫn hợp lệ với Validator.
    const ep = (scope === 'SEC' ? bp.endpoints.find((e) => e.auth !== 'public') : bp.endpoints.find((e) => e.requirements.includes(scope))) ?? bp.endpoints[0]!;
    const path = ep.path.replace(/:[a-zA-Z]+/g, '1');
    const step = (status: number) => ({ do: 'request' as const, as: 'admin' as const, method: ep.method, path: bad.includes(scope) && status !== 200 ? '/khong-co' : path, expect: { status } });
    out.push(
      { id: `AT-${scope}-01`, scope, level: scope === 'SEC' ? 'security' : 'api', polarity: 'happy', title: `${scope} đúng`, when: 'gọi', then: 'đạt', steps: [step(200)] } as unknown as AcceptanceTest,
      { id: `AT-${scope}-02`, scope, level: scope === 'SEC' ? 'security' : 'api', polarity: 'negative', title: `${scope} lỗi`, when: 'gọi sai', then: 'báo lỗi', steps: [step(400)] } as unknown as AcceptanceTest,
    );
  }
  return TestPlan.parse({ tests: out }).tests;
}

/** Scope của lô từ dữ liệu gửi AI (<du_lieu>{requirements:[{id…}]}</du_lieu>). */
function scopesOf(user: string): string[] {
  const json = /<du_lieu>([\s\S]*?)<\/du_lieu>/.exec(user)![1]!;
  const d = JSON.parse(json) as { requirements: { id: string }[] };
  return d.requirements.length ? d.requirements.map((r) => r.id) : ['SEC'];
}

async function setup() {
  const f = await crFixture();
  const inputs = { ...f.inputs, design: f.prev };
  return { ...f, inputs, bp: f.prevBp };
}

describe('Agent Test (S2-83): test nghiệm thu sinh trước code', () => {
  it('chia lô 4 requirement + lô SEC, gửi kèm GWT của lô; Validator đạt thì không làm lại', async () => {
    const s = await setup();
    const users: string[] = [];
    const { ctx } = s.ctxWith(s.inputs, {
      [TEST_PROMPTS.plan]: (user: string) => {
        users.push(user);
        return { tests: testsFor(s.bp, scopesOf(user)) };
      },
    });
    const out = (await testPlanTask(s.input, 'design').run(ctx)) as TestsDoc;
    const reqs = s.bp.requirements.length;
    expect(users).toHaveLength(Math.ceil(reqs / 4) + 1);
    expect(users.some((u) => u.includes('"scenarios"'))).toBe(true);
    expect(out.dropped).toEqual([]);
    expect(testIssues({ ...s.bp, tests: out.tests })).toEqual([]);
    expect(out.tests.some((t) => t.scope === 'SEC')).toBe(true);
  });

  it('một lô lỗi: lượt làm lại (có phản hồi, leo nấc) chỉ hỏi AI lô đó, test các lô khác lấy từ kho', async () => {
    const s = await setup();
    const store = new MemoryStore();
    const asked: string[] = [];
    let broken = true;
    const { ctx } = s.ctxWith(s.inputs, {
      [TEST_PROMPTS.plan]: (user: string) => {
        const scopes = scopesOf(user);
        asked.push(scopes.join(','));
        if (broken && scopes.includes('SEC')) throw new Error('lô SEC đứt kết nối');
        return { tests: testsFor(s.bp, scopes) };
      },
    });
    await expect(testPlanTask(s.input, 'design').run({ ...ctx, lots: await openLots(store, ctx.taskId) })).rejects.toThrow(/đứt kết nối/);
    broken = false;
    asked.length = 0;
    const again = { ...ctx, lots: await openLots(store, ctx.taskId), feedback: ['lô SEC đứt kết nối'], level: 'fix-from-log' as const };
    const out = (await testPlanTask(s.input, 'design').run(again)) as TestsDoc;
    expect(asked).toEqual(['SEC']);
    expect(out.tests.length).toBeGreaterThan(s.bp.requirements.length);
  });

  it('đổi một requirement: chỉ xin test của requirement đó, test khác giữ nguyên (R3)', async () => {
    const s = await setup();
    const asked: string[] = [];
    const answers = {
      [TEST_PROMPTS.plan]: (user: string) => {
        asked.push(scopesOf(user).join(','));
        return { tests: testsFor(s.bp, scopesOf(user)) };
      },
    };
    const { ctx } = s.ctxWith(s.inputs, answers);
    const first = (await testPlanTask(s.input, 'design').run(ctx)) as TestsDoc;

    const design = structuredClone(s.inputs.design);
    design.analysis.requirements[1]!.title += ' (đổi)';
    const id = design.analysis.requirements[1]!.id;
    asked.length = 0;
    const inputs = { ...s.inputs, design };
    const again = (await testPlanTask(s.input, 'design').run({ ...s.ctxWith(inputs, answers).ctx, previous: { data: first, inputs: s.inputs, changed: ['design'] } })) as TestsDoc;
    expect(asked).toEqual([id]);
    expect(again.tests.map((t) => t.id)).toEqual(first.tests.map((t) => t.id));

    // Bộ test sinh bằng bản cũ (chưa ghi `sources`): suy từ thiết kế cũ, cũng không sinh lại toàn bộ (L-73).
    asked.length = 0;
    const { sources: _dropped, ...old } = first;
    await testPlanTask(s.input, 'design').run({ ...s.ctxWith(inputs, answers).ctx, previous: { data: old, inputs: s.inputs, changed: ['design'] } });
    expect(asked).toEqual([id]);

    // Không đổi gì trong phần của lô nào thì không gọi AI.
    asked.length = 0;
    await testPlanTask(s.input, 'design').run({ ...s.ctxWith(inputs, answers).ctx, previous: { data: again, inputs, changed: ['acceptance'] } });
    expect(asked).toEqual([]);
  });

  it('requirement mất hết test sau hai vòng sửa: sinh bù thêm một lượt, chỉ hỏi requirement đó', async () => {
    const s = await setup();
    const asked: string[] = [];
    let r01 = 0;
    const { ctx } = s.ctxWith(s.inputs, {
      [TEST_PROMPTS.plan]: (user: string) => {
        const scopes = scopesOf(user);
        asked.push(scopes.join(','));
        const tests = testsFor(s.bp, scopes);
        // Ba lượt đầu có R01: mọi test của R01 gọi endpoint không có.
        if (scopes.includes('R01') && ++r01 <= 3) for (const t of tests.filter((x) => x.scope === 'R01')) for (const st of t.steps) if (st.do === 'request') st.path = '/khong-co';
        return { tests };
      },
    });
    const out = (await testPlanTask(s.input, 'design').run(ctx)) as TestsDoc;
    expect(asked.filter((a) => a === 'R01')).toHaveLength(3);
    expect(out.uncovered).toEqual([]);
    expect(out.dropped).toEqual([]);
    expect(testIssues({ ...s.bp, tests: out.tests })).toEqual([]);
  });

  it('báo trước khi nào phải sinh lại phần lớn bộ test (R9)', async () => {
    const s = await setup();
    const { ctx } = s.ctxWith(s.inputs, { [TEST_PROMPTS.plan]: (user: string) => ({ tests: testsFor(s.bp, scopesOf(user)) }) });
    const task = testPlanTask(s.input, 'design');
    const out = (await task.run(ctx)) as TestsDoc;
    const prev = { data: out, inputs: s.inputs, changed: [] };
    expect(task.redo!(s.inputs, prev)).toBeNull();
    const stale = { ...out, sources: Object.fromEntries(Object.keys(out.sources!).map((k) => [k, 'khác'])) };
    expect(task.redo!(s.inputs, { ...prev, data: stale })).toMatch(/lô test/);
  });

  it('lượt sinh bù hỏng định dạng: giữ kết quả đã có, không làm trượt cả việc (L-74)', async () => {
    const s = await setup();
    let r01 = 0;
    const { ctx } = s.ctxWith(s.inputs, {
      [TEST_PROMPTS.plan]: (user: string) => {
        const scopes = scopesOf(user);
        if (scopes.includes('R01') && ++r01 > 3) return { sai: true };
        const tests = testsFor(s.bp, scopes);
        if (scopes.includes('R01')) for (const t of tests.filter((x) => x.scope === 'R01')) for (const st of t.steps) if (st.do === 'request') st.path = '/khong-co';
        return { tests };
      },
    });
    const out = (await testPlanTask(s.input, 'design').run(ctx)) as TestsDoc;
    expect(out.uncovered).toEqual(['R01']);
    expect(out.tests.length).toBeGreaterThan(0);
  });

  it('lô có test sai thiết kế: làm lại đúng lô đó kèm lỗi; vẫn sai sau 2 vòng thì bỏ test, ghi lý do, không vào khung', async () => {
    const s = await setup();
    const asked: string[] = [];
    const { ctx } = s.ctxWith(s.inputs, {
      [TEST_PROMPTS.plan]: (user: string) => {
        const scopes = scopesOf(user);
        asked.push(scopes.join(',') + (user.includes('fixIssues') ? ' (sửa)' : ''));
        // R01 luôn gọi endpoint không có: hai vòng sửa vẫn sai.
        return { tests: testsFor(s.bp, scopes, ['R01']) };
      },
    });
    const out = (await testPlanTask(s.input, 'design').run(ctx)) as TestsDoc;
    const fixRounds = asked.filter((a) => a.endsWith('(sửa)'));
    expect(fixRounds).toHaveLength(2);
    // Chỉ xin lại requirement có test lỗi, không xin lại 3 requirement cùng lô (R4).
    expect(fixRounds).toEqual(['R01 (sửa)', 'R01 (sửa)']);
    expect(out.dropped.map((d) => d.id)).toEqual(['AT-R01-02']);
    expect(out.dropped[0]!.reason).toMatch(/không có trong API/);
    expect(out.tests.some((t) => t.id === 'AT-R01-02')).toBe(false);
    expect(out.tests.some((t) => t.id === 'AT-R01-01')).toBe(true);
    expect(out.uncovered).toEqual([]);
  });

  it('S2-95: đặc tả có NFR phân trang: Agent Test thêm test NFR sinh bằng code (không gọi thêm AI), test qua Validator', async () => {
    const s = await setup();
    const spec = { ...s.inputs.spec, nonFunctional: [{ id: 'NFR-01', category: 'performance', statement: 'Danh sách hiển thị mỗi trang 12 bản ghi, tối đa 48 mỗi trang', metric: '12 bản ghi / trang' }] };
    let calls = 0;
    const { ctx } = s.ctxWith({ ...s.inputs, spec }, { [TEST_PROMPTS.plan]: (user: string) => (calls++, { tests: testsFor(s.bp, scopesOf(user)) }) });
    const out = (await testPlanTask(s.input, 'design').run(ctx)) as TestsDoc;
    const nfr = out.tests.filter((t) => t.title.startsWith('NFR-01 '));
    expect(nfr).toHaveLength(1);
    expect(nfr[0]!.steps.map((x) => (x as { path: string }).path)).toEqual([expect.not.stringContaining('limit'), expect.stringContaining('limit=49')]);
    expect(calls).toBe(Math.ceil(s.bp.requirements.length / 4) + 1);
    expect(out.dropped).toEqual([]);
  });

  it('S2-93: cổng sinh test có cả máy tính seed: số kỳ vọng vượt seed là lỗi của đúng test đó (lô làm lại kèm lỗi, như lỗi Validator)', async () => {
    // Blueprint ShopVN đủ seed (5 Category); test mẫu của nó đã đúng nên chỉ test thêm vào bị báo.
    const bp = assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' });
    const cat = bp.endpoints.find((e) => e.method === 'GET' && e.path === '/categories');
    expect(cat).toBeDefined();
    const scope = cat!.requirements[0]!;
    const t = { id: `AT-${scope}-77`, scope, level: 'api', polarity: 'happy', title: 't', when: 'w', then: 't', steps: [{ do: 'request', as: 'none', method: 'GET', path: '/categories', headers: {}, save: {}, expect: { status: 200, equals: {}, truthy: [], absentKeys: [], length: { '': 999 } } }] } as unknown as AcceptanceTest;
    const issues = testIssues({ ...bp, tests: [...bp.tests, t] });
    expect(issues).toEqual([{ message: expect.stringMatching(/^\[seed\] AT-.*-77: \/categories: kỳ vọng 999 phần tử/), ids: [t.id] }]);
  });

  it('ghi test vào khung qua đúng bộ sinh gói: spec theo scope + level, TESTING.md, .lock khóa cả spec; xóa spec cũ', async () => {
    const s = await setup();
    const tests = testsFor(s.bp, ['R01', 'R02', 'SEC']);
    const files = testFilesFor(s.bp, tests);
    expect([...files.keys()]).toEqual(expect.arrayContaining(['acceptance/api/r01.api.spec.ts', 'acceptance/security/sec.sec.spec.ts', 'docs/TESTING.md', 'playwright.config.ts', 'acceptance/.lock']));
    expect(JSON.parse(files.get('acceptance/.lock')!).files).toHaveProperty(['acceptance/api/r01.api.spec.ts']);
    expect(files.get('docs/TESTING.md')).toContain('AT-R01-01');
    expect(files.get('playwright.config.ts')).toContain('AIPSO_PW_CHANNEL');

    const written = new Map<string, string>();
    const pruned: { dir: string; keep: string[] }[] = [];
    const writer = {
      write: async (m: Map<string, string>) => { for (const [p, c] of m) written.set(p, c); return { written: m.size, skipped: [] }; },
      prune: async (dir: string, keep: Set<string>) => { pruned.push({ dir, keep: [...keep] }); return []; },
    };
    const report = { outDir: 'shopvn' } as ScaffoldReport;
    const { ctx } = s.ctxWith({ ...s.inputs, tests: { tests, dropped: [], uncovered: [] }, scaffold: report });
    const out = await testFilesTask(s.input, 'design', writer, { afterG3: false }).run(ctx);
    expect(out).toMatchObject({ outDir: 'shopvn', tests: tests.length });
    expect(written.has('shopvn/acceptance/api/r01.api.spec.ts')).toBe(true);
    expect(pruned).toEqual([{ dir: 'shopvn/acceptance/', keep: expect.arrayContaining(['shopvn/acceptance/api/r01.api.spec.ts']) }]);
    expect(testFilesTask(s.input, 'build', writer, { afterG3: true }).inputs).toContain('g3');
  });

  it('xét lại test trượt: test sai đặc tả và bản sửa qua Validator thì nhận; bản sửa sai thiết kế coi như code sai', async () => {
    const s = await setup();
    const tests = testsFor(s.bp, ['R01']);
    const good = { ...tests[0]!, title: 'sửa kỳ vọng theo seed' };
    const r01 = s.bp.requirements.find((x) => x.id === 'R01')!;
    const basis = { source: 'requirement', ref: 'R01', quote: r01.title };
    const bad = { ...tests[1]!, steps: [{ do: 'request', as: 'admin', method: 'GET', path: '/khong-co', expect: { status: 400 } }] } as unknown as AcceptanceTest;
    const { ctx } = s.ctxWith({}, {
      [TEST_PROMPTS.review]: { verdicts: [
        { id: 'AT-R01-01', verdict: 'test-wrong', reason: 'seed có 3 sản phẩm', fixed: { ...good, id: 'AT-R01-99' }, basis },
        { id: 'AT-R01-02', verdict: 'test-wrong', reason: 'đổi endpoint', fixed: bad, basis },
      ] },
    });
    const r = await reviewFailingTests(ctx as AgentContext, { bp: s.bp, tests, failures: [{ id: 'AT-R01-01', error: 'Expected 2' }, { id: 'AT-R01-02', error: 'Expected 400' }] });
    // Giữ nguyên id/scope của test gốc dù AI trả id khác.
    expect(r.wrong.map((t) => [t.id, t.title])).toEqual([['AT-R01-01', 'sửa kỳ vọng theo seed']]);
    expect(r.verdicts).toEqual([
      expect.objectContaining({ id: 'AT-R01-01', verdict: 'test-wrong', reason: 'seed có 3 sản phẩm', basis, before: tests[0], after: expect.objectContaining({ id: 'AT-R01-01' }) }),
      // Bản sửa đổi endpoint: chốt chặn S2-93 từ chối (chỉ được đổi kỳ vọng), tính là code sai, lý do ghi rõ.
      { id: 'AT-R01-02', verdict: 'code-wrong', reason: expect.stringContaining('bị từ chối: Bản sửa đổi hành động') },
    ]);
    expect(applyFixed(tests, r.wrong)[0]!.title).toBe('sửa kỳ vọng theo seed');
    // Trần sửa test (S2-93): bộ ít test (trần 1), đã sửa 1 test khác ở lần trước → hết chỗ; bản sửa hợp lệ bị giữ nguyên, tính code sai.
    const few = tests.slice(0, 2);
    const capped = await reviewFailingTests(ctx as AgentContext, { bp: s.bp, tests: few, failures: [{ id: 'AT-R01-01', error: 'Expected 2' }], fixedBefore: ['AT-R99-01'] });
    expect(capped.wrong).toEqual([]);
    expect(capped.overCap).toEqual(['AT-R01-01']);
    expect(capped.verdicts[0]).toMatchObject({ verdict: 'code-wrong', reason: expect.stringContaining('vượt trần sửa test (20% tổng số test)') });
    // Không có test trượt nào thuộc bộ test: không gọi AI.
    expect(await reviewFailingTests(ctx as AgentContext, { bp: s.bp, tests, failures: [{ id: 'AT-R09-01', error: 'x' }] })).toEqual({ wrong: [], verdicts: [], overCap: [] });
  });
});

describe('bộ test chia mức (S2-109)', () => {
  const e2e = (t: Record<string, unknown>) => ({ ...t, id: `AT-${t.scope as string}-09`, title: 'giao diện', polarity: 'happy', level: 'e2e', steps: [{ do: 'goto', path: '/' }] });
  const run = async (s: Awaited<ReturnType<typeof setup>>, testLevels: ('edge' | 'ui' | 'security')[] | undefined, previous?: { data: unknown; inputs: Record<string, unknown>; changed: string[] }, extra = false) => {
    const asked: { scopes: string[]; system: string; user: string }[] = [];
    const base = s.ctxWith(s.inputs, { [TEST_PROMPTS.plan]: (user: string) => ({ tests: testsFor(s.bp, scopesOf(user)) }) });
    const ctx = {
      ...base.ctx,
      ...(previous ? { previous } : {}),
      call: async (r: CallRequest) => {
        const scopes = scopesOf(r.user);
        asked.push({ scopes, system: r.system, user: r.user });
        const out = await base.ctx.call(r);
        if (!extra) return out;
        const tests = (JSON.parse(out.text) as { tests: { scope: string }[] }).tests;
        return { ...out, text: JSON.stringify({ tests: [...tests, ...scopes.filter((x) => x !== 'SEC').map((x) => e2e(tests.find((t) => t.scope === x) as Record<string, unknown>))] }) };
      },
    } as AgentContext;
    const task = testPlanTask({ ...s.input, ...(testLevels ? { testLevels } : {}) }, 'design');
    return { out: (await task.run(ctx)) as TestsDoc, asked, task };
  };

  it('không chọn mức (dự án cũ) hay chọn đủ: prompt và checkpoint y như trước', async () => {
    const s = await setup();
    const old = await run(s, undefined);
    const all = await run(s, ['edge', 'ui', 'security']);
    expect(all.asked.map((a) => a.system)).toEqual(old.asked.map((a) => a.system));
    expect(old.task.userInput).toBeUndefined();
    expect(all.task.userInput).toBeUndefined();
    expect(old.out.levels).toBeUndefined();
  });

  it('mức gọn: không gọi lô bảo mật, không giữ test giao diện khi đã có test API, system nói rõ', async () => {
    const s = await setup();
    const r = await run(s, [], undefined, true);
    expect(r.asked.some((a) => a.scopes.includes('SEC'))).toBe(false);
    expect(r.out.tests.some((t) => t.level === 'e2e' || t.scope === 'SEC')).toBe(false);
    expect(r.asked[0]!.system).toContain('MỨC TEST');
    expect(r.task.userInput).toEqual({ testLevels: [] });
    expect(r.out.levels).toEqual([]);
  });

  it('tắt ca biên (S2-111): bỏ ca thêm đã sinh, còn 1 happy + 1 negative mỗi requirement, không gọi AI', async () => {
    const s = await setup();
    const first = (await run(s, undefined)).out;
    const extra = first.tests.filter((t) => t.scope === 'R01').map((t, i) => ({ ...t, id: `AT-R01-4${i}`, title: `ca biên ${i}` }));
    const full = { ...first, tests: [...first.tests, ...extra] };
    const r = await run(s, ['ui', 'security'], { data: full, inputs: s.inputs, changed: [] });
    expect(r.asked).toEqual([]);
    expect(r.out.tests.filter((t) => /-4\d$/.test(t.id))).toEqual([]);
    expect(r.out.tests.filter((t) => t.scope === 'R01' && t.level !== 'e2e').length).toBeGreaterThan(0);
    expect(r.out.levels).toEqual(['security', 'ui']);
  });

  it('tắt bớt mức không xin AI viết bù cho requirement vốn chưa có test (S2-115)', async () => {
    const s = await setup();
    const first = (await run(s, undefined)).out;
    const holed = { ...first, tests: first.tests.filter((t) => t.scope !== 'R01'), uncovered: ['R01'] };
    const r = await run(s, ['ui', 'security'], { data: holed, inputs: s.inputs, changed: [] });
    expect(r.asked).toEqual([]);
    expect(r.out.uncovered).toContain('R01');
  });

  it('tắt rồi bật lại: lấy test đã cất, không gọi AI (S2-115)', async () => {
    const s = await setup();
    const full = (await run(s, ['edge', 'ui', 'security'], undefined, true)).out;
    const off = (await run(s, ['security'], { data: full, inputs: s.inputs, changed: [] })).out;
    expect(off.tests.length).toBeLessThan(full.tests.length);
    const on = await run(s, ['edge', 'ui', 'security'], { data: off, inputs: s.inputs, changed: [] });
    expect(on.asked).toEqual([]);
    expect(on.out.tests.map((t) => t.id).sort()).toEqual(full.tests.map((t) => t.id).sort());
    expect(on.out.parked).toBeUndefined();
  });

  it('bật thêm mức: giữ test đã có, chỉ xin phần thêm, id không trùng', async () => {
    const s = await setup();
    const first = (await run(s, [], undefined, true)).out;
    const prev = { data: first, inputs: s.inputs, changed: [] };
    const more = await run(s, ['ui'], prev, true);
    expect(more.asked.length).toBeGreaterThan(0);
    expect(more.asked.every((a) => a.user.includes('Chỉ viết THÊM'))).toBe(true);
    for (const t of first.tests) expect(more.out.tests).toContainEqual(t);
    expect(more.out.tests.some((t) => t.level === 'e2e')).toBe(true);
    expect(new Set(more.out.tests.map((t) => t.id)).size).toBe(more.out.tests.length);
    expect(more.out.levels).toEqual(['ui']);
  });

  it('bỏ bớt mức: không gọi AI, bỏ đúng test giao diện và bảo mật', async () => {
    const s = await setup();
    const first = (await run(s, undefined, undefined, true)).out;
    const less = await run(s, [], { data: first, inputs: s.inputs, changed: [] });
    expect(less.asked).toHaveLength(0);
    expect(less.out.tests.some((t) => t.level === 'e2e' || t.scope === 'SEC')).toBe(false);
  });
});

describe('Agent Test tốn ít token hơn khi sinh và xét lại (S2-110)', () => {
  const dataOf = (user: string) => JSON.parse(/<du_lieu>([\s\S]*?)<\/du_lieu>/.exec(user)![1]!) as { failing: { test: { id: string; scope: string } }[]; endpoints: { id: string }[]; truocDo?: Record<string, unknown[]> };
  const review = async (s: Awaited<ReturnType<typeof setup>>, tests: ReturnType<typeof testsFor>, ids: string[]) => {
    const seen: ReturnType<typeof dataOf>[] = [];
    const { ctx } = s.ctxWith(s.inputs, {
      [TEST_PROMPTS.review]: (user: string) => {
        const d = dataOf(user);
        seen.push(d);
        return { verdicts: d.failing.map((f) => ({ id: f.test.id, verdict: 'code-wrong', reason: 'x' })) };
      },
    });
    const r = await reviewFailingTests(ctx as AgentContext, { bp: s.bp, tests, failures: ids.map((id) => ({ id, error: 'e' })) });
    return { r, seen };
  };

  it('các lô sinh test dùng chung một system để trúng cache; phạm vi nằm trong dữ liệu', async () => {
    const s = await setup();
    const systems: string[] = [];
    const base = s.ctxWith(s.inputs, { [TEST_PROMPTS.plan]: (user: string) => ({ tests: testsFor(s.bp, scopesOf(user)) }) });
    await testPlanTask(s.input, 'design').run({ ...base.ctx, call: (r: CallRequest) => (systems.push(r.system), base.ctx.call(r)) } as AgentContext);
    expect(new Set(systems).size).toBe(2);
    expect(systems.every((x) => x.includes('phamVi'))).toBe(true);
  });

  it('nhiều test trượt: chia lô theo requirement, không dồn một lời gọi', async () => {
    const s = await setup();
    const tests = testsFor(s.bp, s.bp.requirements.map((r) => r.id));
    const { r, seen } = await review(s, tests, tests.map((t) => t.id));
    expect(seen.length).toBeGreaterThan(1);
    expect(Math.max(...seen.map((d) => d.failing.length))).toBeLessThanOrEqual(12);
    expect(r.verdicts).toHaveLength(tests.length);
  });

  it('test bảo mật trượt: chỉ gửi API test đó gọi; test chạy trước gửi một lần cho mỗi nhóm', async () => {
    const s = await setup();
    const tests = testsFor(s.bp, ['SEC', 'R01']);
    const sec = tests.filter((t) => t.scope === 'SEC');
    const { seen } = await review(s, tests, sec.map((t) => t.id));
    const sent = seen.flatMap((d) => d.endpoints);
    expect(sent.length).toBeLessThan(s.bp.endpoints.length / 2);
    expect(Object.keys(seen[0]!.truocDo ?? {})).toEqual(['SEC']);
    expect(JSON.stringify(seen[0]!.failing)).not.toContain('"before"');
  });

  it('bản sửa cũ không đè lên test đã được viết lại', () => {
    const t = (title: string, path: string, status: number) => ({ id: 'AT-R01-01', scope: 'R01', title, polarity: 'happy' as const, level: 'api' as const, given: 'g', when: 'w', then: 't', steps: [{ do: 'request' as const, as: 'none' as const, method: 'GET' as const, path, expect: { status } }] }) as unknown as AcceptanceTest;
    const old = t('cũ', '/a', 200);
    const fix = t('cũ', '/a', 201);
    const log = [{ id: old.id, part: 'm', verdict: 'test-wrong' as const, reason: 'x', at: new Date(0).toISOString(), before: old, after: fix }];
    expect(applyFixed([old], [fix], log)[0]).toEqual(fix);
    const rewritten = t('mới', '/a', 204);
    expect(applyFixed([rewritten], [fix], log)[0]).toEqual(rewritten);
    // Bản ghi cũ không lưu bản trước: chỉ áp khi hành động của test còn y nguyên.
    expect(applyFixed([old], [fix])[0]).toEqual(fix);
    expect(applyFixed([t('mới', '/b', 200)], [fix])[0]!.title).toBe('mới');
  });
});

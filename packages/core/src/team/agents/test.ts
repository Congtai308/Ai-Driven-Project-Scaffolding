import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AcceptanceTest, findCombo, testBatches, TestPlan, type Blueprint } from '@aipco/blueprint';
import { ARTIFACT_PATHS, STORE_PATHS, TestDisputes, TestFiles, TestsDoc, type Acceptance, type PipelineStep, type ScaffoldReport } from '@aipco/contracts';
import { z } from 'zod';
import { testPrompt } from '../../agents';
import { generatePackage } from '../../generate';
import { loadComposedPack } from '../../packs';
import { sha256 } from '../../util';
import { nfrTests } from '../../tests/nfr-tests';
import { validateBlueprint } from '../../validate';
import { askStructured } from '../llm-task';
import type { AgentContext, TeamTask } from '../types';
import type { TeamInput } from './analysis';
import { blueprintOf, designInputs, type DesignBundle, type ScaffoldWriter } from './build';

/** Phiên bản prompt của Agent Test trong đội Agent (S2-83); CLI giữ PROMPT_VERSIONS.test. */
export const TEST_PROMPTS = { plan: 'team-test.v1', review: 'team-test-review.v1' } as const;
/** Số vòng làm lại lô test có lỗi (R-LLM-SCALE). */
export const TEST_FIX_ROUNDS = 2;
/** Số lượt tối đa Build sửa tiếp sau khi Agent Test xét lại test trượt (dừng sớm hơn nếu 2 lượt liền không giảm test trượt). */
export const TEST_REVIEW_CYCLES = 5;
/** Số lô gọi AI cùng lúc (đề lớn có hàng chục lô, tránh chạm giới hạn tần suất). */
const BATCH_CONCURRENCY = 4;
const PACK_ID = findCombo('react', 'nestjs').packId;
const TEST_ID = /AT-(?:R\d{2}|SEC)-\d{2}/g;
/** File test trong khung (do Agent Test sở hữu); scaffold ghi bản 0 test, test-files ghi bản có test. */
export const TEST_FILE = (p: string) => p.startsWith('acceptance/') || p === 'playwright.config.ts' || p === 'docs/TESTING.md';
const SPEC_FILE = /^acceptance\/(api|e2e|security)\/[^/]+\.spec\.ts$/;

/** Lỗi phần test của Validator (test khớp API/UI, đặt tên, trùng id, phủ requirement); bỏ lỗi thiết kế không do test. */
export function testIssues(bp: Blueprint): { message: string; ids: string[] }[] {
  return validateBlueprint(bp)
    .filter((x) => x.severity === 'error' && (x.check === 'phủ-yêu-cầu' || x.message.match(TEST_ID)))
    .map((x) => ({ message: `[${x.check}] ${x.message}`, ids: [...new Set(x.message.match(TEST_ID) ?? [])] }));
}

/** Thay test theo id (bản đã sửa khi xét lại), giữ thứ tự. */
export function applyFixed(tests: AcceptanceTest[], fixed: AcceptanceTest[]): AcceptanceTest[] {
  const by = new Map(fixed.map((t) => [t.id, t]));
  return tests.map((t) => by.get(t.id) ?? t);
}

/** File test của khung từ blueprint + test: đi qua đúng bộ sinh gói (tất định, cùng .lock với golden). */
export function testFilesFor(bp: Blueprint, tests: AcceptanceTest[], packsDir?: string): Map<string, string> {
  const gen = generatePackage({ ...bp, tests }, { packsDir });
  return new Map([...gen.files].filter(([p]) => TEST_FILE(p)));
}

/** Test đã sửa khi xét lại lúc build (đọc mỗi lần ghi test vào khung, để chạy lại việc test-files không làm mất bản sửa). */
export function readDisputes(aipsoDir: string | undefined): TestDisputes {
  const f = aipsoDir ? join(aipsoDir, STORE_PATHS.testDisputes) : '';
  if (!f || !existsSync(f)) return { disputes: [], fixed: [] };
  try {
    return TestDisputes.parse(JSON.parse(readFileSync(f, 'utf8')));
  } catch {
    return { disputes: [], fixed: [] };
  }
}

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

const blueprintFor = (input: TeamInput, inputs: Record<string, unknown>, packsDir?: string) =>
  blueprintOf(input, designInputs(inputs), inputs.design as DesignBundle, loadComposedPack(PACK_ID, packsDir).version);

/**
 * Agent Test (S2-83): test nghiệm thu sinh trước code. Lô 4 requirement + lô SEC chạy song song, mỗi lô chỉ nhận phần thiết
 * kế liên quan và kịch bản GWT của Agent Tiêu chí chấp nhận. Cổng bằng Validator; lô lỗi làm lại tối đa 2 vòng kèm lỗi; test
 * vẫn sai thì bỏ (test sai thiết kế chắc chắn trượt lúc build), ghi lý do.
 */
export function testPlanTask(input: TeamInput, step: PipelineStep, packsDir?: string): TeamTask<TestsDoc> {
  return {
    id: 'test-plan',
    agent: 'test',
    step,
    version: TEST_PROMPTS.plan,
    inputs: ['proposal', 'confirmed', 'spec', 'domain', 'architecture', 'design'],
    optionalInputs: ['acceptance'],
    output: { kind: 'tests', path: ARTIFACT_PATHS.tests, schema: TestsDoc },
    run: async (ctx) => {
      const bp = blueprintFor(input, ctx.inputs, packsDir);
      const design = ctx.inputs.design as DesignBundle;
      const scenarios = (ctx.inputs.acceptance as Acceptance | undefined)?.scenarios ?? [];
      // testBatches đã gồm lô SEC ở cuối.
      const batches = testBatches(bp.requirements.map((r) => r.id));
      const ask = (scopes: string[], feedback?: string) => {
        const p = testPrompt(design.analysis, design.data, design.iface, scopes, feedback);
        const gwt = scenarios.filter((s) => scopes.includes(s.requirement));
        return askStructured(ctx, {
          promptVersion: TEST_PROMPTS.plan,
          system: `${p.system}\n- Có scenarios (Given/When/Then người dùng đã thấy) thì mỗi scenario có ít nhất một test tương ứng, cùng dữ liệu và thông báo.`,
          schema: TestPlan,
          data: { ...p.user, ...(gwt.length ? { scenarios: gwt } : {}) },
          maxTokens: 64_000,
        }).then((r) => r.tests.filter((t) => scopes.includes(t.scope)));
      };
      ctx.progress(`${batches.length} lô test (${bp.requirements.length} requirement + bảo mật)`);
      const byBatch = await pool(batches, BATCH_CONCURRENCY, (b) => ask(b));
      const all = () => byBatch.flat();
      for (let round = 1; round <= TEST_FIX_ROUNDS; round++) {
        const issues = testIssues({ ...bp, tests: all() });
        if (!issues.length) break;
        const hit = batches.map((b, i) => [b, i] as const).filter(([b]) => issues.some((x) => b.some((id) => x.message.includes(id === 'SEC' ? 'AT-SEC-' : id))));
        if (!hit.length) break;
        ctx.progress(`vòng sửa ${round}: ${hit.length} lô có ${issues.length} lỗi`);
        await pool([...hit], BATCH_CONCURRENCY, async ([b, i]) => {
          const mine = issues.filter((x) => b.some((id) => x.message.includes(id === 'SEC' ? 'AT-SEC-' : id))).map((x) => `- ${x.message}`);
          byBatch[i] = await ask(b, mine.join('\n'));
        });
      }
      // Còn lỗi sau 2 vòng: bỏ test sai (trùng id thì giữ bản đầu), ghi lý do; không đưa test chắc chắn trượt vào khung.
      const seen = new Set<string>();
      const dropped: TestsDoc['dropped'] = [];
      let tests = all().filter((t) => (seen.has(t.id) ? (dropped.push({ id: t.id, reason: 'trùng id' }), false) : seen.add(t.id)));
      const bad = new Map<string, string>();
      for (const x of testIssues({ ...bp, tests })) for (const id of x.ids) if (!bad.has(id)) bad.set(id, x.message);
      dropped.push(...[...bad].map(([id, reason]) => ({ id, reason })));
      tests = tests.filter((t) => !bad.has(t.id));
      // Test NFR có số đo (S2-95): sinh bằng code từ cấu hình đã ánh xạ, không tốn token.
      const nfr = nfrTests(bp, tests);
      tests = [...tests, ...nfr];
      const uncovered = bp.requirements.map((r) => r.id).filter((id) => !tests.some((t) => t.scope === id));
      ctx.progress(`${tests.length} test${dropped.length ? `, bỏ ${dropped.length} test sai thiết kế` : ''}${uncovered.length ? `, ${uncovered.length} requirement chưa có test` : ''}`);
      return { tests, dropped, uncovered };
    },
  };
}

/**
 * Ghi test vào khung (code, không AI): acceptance/ (spec theo scope + level), playwright.config.ts, docs/TESTING.md, .lock.
 * Áp bản sửa đã xét lại lúc build; xóa spec cũ không còn trong bộ test. Chạy sau G3 (nếu có) để không ghi lúc G3 đang kiểm.
 */
export function testFilesTask(input: TeamInput, step: PipelineStep, writer: ScaffoldWriter, o: { packsDir?: string; aipsoDir?: string; afterG3: boolean }): TeamTask<TestFiles> {
  return {
    id: 'test-files',
    agent: 'test',
    step,
    inputs: ['tests', 'scaffold', 'proposal', 'confirmed', 'spec', 'domain', 'architecture', 'design', ...(o.afterG3 ? ['g3'] : [])],
    optionalInputs: ['acceptance'],
    output: { kind: 'testFiles', path: ARTIFACT_PATHS.testFiles, schema: TestFiles },
    run: async (ctx) => {
      const bp = blueprintFor(input, ctx.inputs, o.packsDir);
      const doc = ctx.inputs.tests as TestsDoc;
      const tests = applyFixed(doc.tests, readDisputes(o.aipsoDir).fixed);
      const files = testFilesFor(bp, tests, o.packsDir);
      const outDir = (ctx.inputs.scaffold as ScaffoldReport).outDir;
      const prefix = outDir === '.' ? '' : `${outDir}/`;
      const specs = [...files.keys()].filter((p) => SPEC_FILE.test(p)).sort();
      await writer.prune?.(`${prefix}acceptance/`, new Set(specs.map((p) => `${prefix}${p}`)), (p) => SPEC_FILE.test(p.slice(prefix.length)));
      const { skipped } = await writer.write(new Map([...files].map(([p, c]) => [`${prefix}${p}`, c])));
      if (skipped.length) ctx.progress(`không ghi đè file người dùng đã sửa: ${skipped.join(', ')}`);
      // Mã băm theo nội dung test (không theo bản sửa lúc build) để sửa test khi build không làm cả chuỗi build chạy lại.
      return { outDir, specs, tests: tests.length, testsHash: sha256(doc.tests.map((t) => t.id).join(',')) };
    },
  };
}

/** Kết quả xét lại một test trượt. */
const Verdict = z.object({
  verdicts: z.array(z.object({ id: z.string(), verdict: z.enum(['test-wrong', 'code-wrong']), reason: z.string().min(1), fixed: AcceptanceTest.optional() })),
});

const REVIEW_SYSTEM = `Bạn là Agent Test của AIPSO, xét lại test nghiệm thu bị trượt sau khi Build Agent đã sửa code nhiều vòng.
Với mỗi test: đối chiếu test với requirement, quy tắc nghiệp vụ, API, trang, seed trong dữ liệu và lỗi khi chạy.
- "test-wrong": test mâu thuẫn đặc tả (số kỳ vọng tính sai từ seed, thông báo khác nguyên văn đặc tả, sai route/testid/endpoint, thứ tự test trước làm đổi dữ liệu mà test sau không tính). Trả "fixed" là test đã sửa, giữ nguyên id, scope, level, polarity, ý định kiểm.
- "code-wrong": test đúng đặc tả, code chưa làm đúng. Không sửa test cho dễ đạt; không nới kỳ vọng.
Chỉ kết luận "test-wrong" khi chỉ ra được chỗ đặc tả nói khác test.`;

/**
 * Xét lại test trượt lúc build (S2-83): AI đối chiếu từng test với đặc tả. Test sai đặc tả và bản sửa qua Validator thì nhận;
 * còn lại là code sai. Trả phán quyết và test đã sửa.
 */
export async function reviewFailingTests(
  ctx: AgentContext,
  o: { bp: Blueprint; tests: AcceptanceTest[]; failures: { id: string; error: string }[] },
): Promise<{ wrong: AcceptanceTest[]; verdicts: { id: string; verdict: 'test-wrong' | 'code-wrong'; reason: string }[] }> {
  const failing = o.tests.filter((t) => o.failures.some((f) => f.id === t.id));
  if (!failing.length) return { wrong: [], verdicts: [] };
  const scopes = new Set(failing.map((t) => t.scope));
  const bp = o.bp;
  const r = await askStructured(ctx, {
    promptVersion: TEST_PROMPTS.review,
    system: REVIEW_SYSTEM,
    schema: Verdict,
    data: {
      failing: failing.map((t) => ({ test: t, error: o.failures.find((f) => f.id === t.id)!.error.slice(0, 1500), before: o.tests.filter((x) => x.scope === t.scope && x.level === t.level && x.id < t.id).map((x) => ({ id: x.id, title: x.title, then: x.then })) })),
      requirements: bp.requirements.filter((x) => scopes.has(x.id)),
      businessRules: (bp.businessRules ?? []).filter((x) => x.requirements?.some((id: string) => scopes.has(id))),
      endpoints: bp.endpoints.filter((e) => e.requirements.some((id) => scopes.has(id)) || scopes.has('SEC')),
      pages: bp.pages.filter((p) => (p.requirements ?? []).some((id) => scopes.has(id))),
      seed: bp.seed,
    },
    maxTokens: 32_000,
  });
  const verdicts = r.verdicts.filter((v) => failing.some((t) => t.id === v.id));
  const wrong: AcceptanceTest[] = [];
  for (const v of verdicts) {
    if (v.verdict !== 'test-wrong' || !v.fixed) continue;
    const orig = failing.find((t) => t.id === v.id)!;
    const fixed = { ...v.fixed, id: orig.id, scope: orig.scope, level: orig.level, polarity: orig.polarity };
    // Bản sửa cũng phải qua Validator (endpoint, testid, route có thật); không qua thì coi như code sai.
    if (!testIssues({ ...bp, tests: applyFixed(o.tests, [fixed]) }).some((x) => x.ids.includes(fixed.id))) wrong.push(fixed);
  }
  return { wrong, verdicts: verdicts.map((v) => ({ id: v.id, verdict: v.verdict === 'test-wrong' && wrong.some((t) => t.id === v.id) ? 'test-wrong' : 'code-wrong', reason: v.reason })) };
}

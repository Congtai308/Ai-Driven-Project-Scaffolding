import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AcceptanceTest, findCombo, testBatches, TestPlan, type Blueprint } from '@aipco/blueprint';
import { ARTIFACT_PATHS, STORE_PATHS, TestDisputes, TestFiles, TestsDoc, type Acceptance, type TestLevel, type PipelineStep, type ScaffoldReport } from '@aipco/contracts';
import { z } from 'zod';
import { testPrompt } from '../../agents';
import { generatePackage } from '../../generate';
import { loadComposedPack } from '../../packs';
import { mentionsId, sha256, stableJson } from '../../util';
import { nfrTests } from '../../tests/nfr-tests';
import { seedIssues } from '../../tests/seed-oracle';
import { TEST_DATA_PLAYBOOK } from './test-playbook';
import { capTests, TEST_COUNT_RULES } from './test-cap';
import { validateBlueprint } from '../../validate';
import { askStructured } from '../llm-task';
import type { AgentContext, PreviousResult, TeamTask } from '../types';
import { askSplit } from '../split';
import { mapLimit } from '../ux/limit';
import type { TeamInput } from './analysis';
import { capFixes, guardFix, without, MAX_FIXED_SHARE, receivedOf, type FixBasis } from './test-guard';
import { rewriteUnlessAi } from './analysis';
import { blueprintOf, designInputs, type DesignBundle, type ScaffoldWriter } from './build';

/** Phiên bản prompt của Agent Test trong đội Agent (S2-83); CLI giữ PROMPT_VERSIONS.test. */
export const TEST_PROMPTS = { plan: 'team-test.v1', review: 'team-test-review.v2' } as const;
/** Số vòng làm lại lô test có lỗi (R-LLM-SCALE). */
export const TEST_FIX_ROUNDS = 2;
/** Số lượt tối đa Build sửa tiếp sau khi Agent Test xét lại test trượt (dừng sớm hơn nếu 2 lượt liền không giảm test trượt). */
export const TEST_REVIEW_CYCLES = 5;
/** Số lô gọi AI cùng lúc (đề lớn có hàng chục lô, tránh chạm giới hạn tần suất). */
const BATCH_CONCURRENCY = 4;
const PACK_ID = findCombo('react', 'nestjs').packId;
const TEST_ID = /AT-(?:R\d{2,}|SEC)-\d{2,}/g;
/** File test trong khung (do Agent Test sở hữu); scaffold ghi bản 0 test, test-files ghi bản có test. */
export const TEST_FILE = (p: string) => p.startsWith('acceptance/') || p === 'playwright.config.ts' || p === 'docs/TESTING.md';
const SPEC_FILE = /^acceptance\/(api|e2e|security)\/[^/]+\.spec\.ts$/;

/**
 * Lỗi phần test: Validator (test khớp API/UI, đặt tên, trùng id, phủ requirement; bỏ lỗi thiết kế không do test) và máy tính
 * seed (số kỳ vọng không khớp seed, S2-93). Dùng ở cổng sinh test và khi nhận bản sửa test lúc build.
 */
export function guardIssues(bp: Blueprint, tests: AcceptanceTest[]): { message: string; ids: string[] }[] {
  const pages = bp.pages.filter((p) => !p.route.includes('*')).map((p) => ({ ...p, re: new RegExp(`^${p.route.replace(/:[^/]+/g, '[^/]+')}/?$`) }));
  const roleOf = (actor: string) => {
    if (actor === 'new') return 'CUSTOMER';
    const email = (bp.auth.actors as Record<string, { email: string } | undefined>)[actor]?.email;
    return bp.seed.accounts.find((a) => a.email === email)?.role ?? null;
  };
  return tests.filter((t) => t.level === 'e2e').flatMap((t) => {
    let role: string | null = null;
    let blocked: string | null = null;
    for (const step of t.steps as { do: string; as?: string; path?: string; testid?: string }[]) {
      if (step.do === 'login') role = roleOf(step.as!);
      // Đăng nhập bằng cách điền form: không biết vai từ tài khoản tự tạo, coi như vào được.
      else if (step.do === 'click' && step.testid === bp.auth.loginTestids?.submit) role = '?';
      else if (step.do === 'goto') {
        const path = step.path!.split(/[?#]/)[0]!;
        const page = pages.find((p) => p.route === path) ?? pages.find((p) => p.re.test(path));
        const open = !page || role === '?' || page.auth === 'public' || page.auth === 'guest' || (page.auth === 'auth' ? role !== null : role !== null && (page.auth.split(',').includes(role) || (role === 'ADMIN' && page.auth.split(',').includes('STAFF'))));
        blocked = open ? null : `${page.route} (cần ${page.auth})`;
      } else if (step.do === 'expectUrl') blocked = null;
      // Đòi thấy hoặc bấm nội dung của trang mà vai này không vào được: test sai đặc tả, code đúng không thể đạt (L-57).
      else if (blocked && step.testid && step.do !== 'expectHidden' && !(step.do === 'expectCount' && (step as { count?: number }).count === 0) && !/toast|forbidden|not-?found|403|404|login/i.test(step.testid ?? '')) {
        return [{ message: `[quyền] ${t.id}: mở ${blocked} khi ${role ? `đang là ${role}` : 'chưa đăng nhập'} rồi dùng "${step.testid}"; thêm bước login đúng vai hoặc kiểm chuyển hướng bằng expectUrl`, ids: [t.id] }];
      }
    }
    return [];
  });
}

/** {{biến}} chỉ có từ "save" của bước request trước đó; bịa tên (chữ ký, fixture) thì test không bao giờ chạy được (L-58). */
export function varIssues(tests: AcceptanceTest[]): { message: string; ids: string[] }[] {
  return tests.flatMap((t) => {
    const known = new Set(['uniq', 'new.email', 'webhookSignature']);
    for (const step of t.steps as { save?: Record<string, string> }[]) {
      const { save, ...used } = step;
      const missing = [...JSON.stringify(used).matchAll(/\{\{([a-zA-Z0-9_.]+)\}\}/g)].map((m) => m[1]!).find((v) => !known.has(v));
      if (missing) return [{ message: `[biến] ${t.id}: dùng {{${missing}}} nhưng không bước nào trước đó "save" biến này; tạo dữ liệu bằng request rồi save, không bịa biến`, ids: [t.id] }];
      for (const k of Object.keys(save ?? {})) known.add(k);
    }
    return [];
  });
}

/** Lúc sinh test: thêm test tự khai là không chạy được (không áp khi xét lại test cũ, để vẫn sửa được kỳ vọng của chúng). */
export function generationIssues(bp: Blueprint): { message: string; ids: string[] }[] {
  const blocked = bp.tests
    .filter((t) => /\[BỊ CHẶN|GIẢ ĐỊNH SEED|[Cc]ần fixture|[Ss]eed (hiện )?chưa có/.test(t.title))
    .map((t) => ({ message: `[dữ liệu] ${t.id}: test tự ghi là thiếu dữ liệu nên chắc chắn trượt; tạo dữ liệu bằng bước request trong test, không làm được thì bỏ test`, ids: [t.id] }));
  return [...testIssues(bp), ...blocked];
}

export function testIssues(bp: Blueprint): { message: string; ids: string[] }[] {
  return [
    ...validateBlueprint(bp)
      .filter((x) => x.severity === 'error' && (x.check === 'phủ-yêu-cầu' || x.message.match(TEST_ID)))
      .map((x) => ({ message: `[${x.check}] ${x.message}`, ids: [...new Set(x.message.match(TEST_ID) ?? [])] })),
    ...seedIssues(bp, bp.tests).map((x) => ({ message: `[seed] ${x.id}: ${x.message}`, ids: [x.id] })),
    ...guardIssues(bp, bp.tests),
    ...varIssues(bp.tests),
  ];
}

/**
 * Ghép kết quả lượt sửa vào lô: test không bị nêu lỗi giữ bản cũ (AI có viết lại cũng bỏ), test lỗi lấy bản mới (AI bỏ hẳn
 * thì bỏ). Requirement không được trả về thì giữ nguyên.
 */
function mergeFixed(old: AcceptanceTest[], got: AcceptanceTest[], bad: Set<string>): AcceptanceTest[] {
  const back = new Set(got.map((t) => t.scope));
  const good = new Map(old.filter((t) => back.has(t.scope) && !bad.has(t.id)).map((t) => [t.id, t]));
  const fresh = got.map((t) => good.get(t.id) ?? t);
  const have = new Set(fresh.map((t) => t.id));
  return [...old.filter((t) => !back.has(t.scope)), ...fresh, ...[...good.values()].filter((t) => !have.has(t.id))];
}

/** Hành động của test (bỏ giá trị kỳ vọng), đúng luật của chốt chặn bản sửa. */
const actionsOf = (t: AcceptanceTest) => t.steps.map((s) => without(s as Record<string, unknown>)).join('\n');

/**
 * Áp bản sửa đã xét lại lên bộ test. Chỉ áp khi test hiện tại đúng là bản đã được xét (bằng `before` của một lần xét):
 * Agent Test viết lại test (đặc tả đổi) thì bản sửa cũ không còn đè lên. Bản ghi cũ không có `before`: so phần hành động.
 */
export function applyFixed(tests: AcceptanceTest[], fixed: AcceptanceTest[], log: TestDisputes['disputes'] = []): AcceptanceTest[] {
  const by = new Map(fixed.map((t) => [t.id, t]));
  return tests.map((t) => {
    const f = by.get(t.id);
    if (!f) return t;
    const seen = log.flatMap((d) => (d.id === t.id && d.before ? [stableJson(d.before)] : []));
    return (seen.length ? seen.includes(stableJson(t)) : actionsOf(t) === actionsOf(f)) ? f : t;
  });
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

const blueprintFor = (input: TeamInput, inputs: Record<string, unknown>, packsDir?: string) =>
  blueprintOf(input, designInputs(inputs), inputs.design as DesignBundle, loadComposedPack(PACK_ID, packsDir).version);

/**
 * Agent Test (S2-83): test nghiệm thu sinh trước code. Lô 4 requirement + lô SEC chạy song song, mỗi lô chỉ nhận phần thiết
 * kế liên quan và kịch bản GWT của Agent Tiêu chí chấp nhận. Cổng bằng Validator; lô lỗi làm lại tối đa 2 vòng kèm lỗi; test
 * vẫn sai thì bỏ (test sai thiết kế chắc chắn trượt lúc build), ghi lý do.
 */
/** Phải sinh lại từ bấy nhiêu lô (và từ nửa số lô) thì hỏi trước (R9). */
const REDO_ASK_LOTS = 5;

/** Phần thiết kế + kịch bản của từng scope: không đổi so với bản trước thì giữ test đã có (R3). */
function sourcesOf(batches: string[][], d: DesignBundle, gwt: Acceptance['scenarios']): Record<string, string> {
  return Object.fromEntries(
    batches.flat().map((id) => {
      const p = testPrompt(d.analysis, d.data, d.iface, [id]);
      return [id, sha256(stableJson({ v: TEST_PROMPTS.plan, system: p.system, user: p.user, gwt: gwt.filter((s) => s.requirement === id) }))];
    }),
  );
}

/** Bộ test của bản cũ chưa ghi `sources`: tính từ thiết kế và kịch bản lúc đó (lấy từ history/) (L-73). */
function hadSources(before: TestsDoc, previous: PreviousResult | undefined, batches: string[][]): Record<string, string> | undefined {
  const was = previous?.inputs as { design?: DesignBundle; acceptance?: Acceptance } | undefined;
  return before.sources ?? (was?.design ? sourcesOf(batches, was.design, was.acceptance?.scenarios ?? []) : undefined);
}

const ALL_LEVELS: TestLevel[] = ['edge', 'ui', 'security'];
const LEVEL_TEXT = { edge: 'ca biên, lỗi nhập và kịch bản GWT (level "api")', ui: 'test giao diện cho luồng chính (level "e2e")' } as const;
const isE2e = (t: AcceptanceTest) => t.level === 'e2e';

/** Chỉ thị khi người dùng chọn gọn hơn mức đủ; chọn đủ thì không thêm chữ nào để trúng cache cũ. */
function levelNote(levels: TestLevel[]): string {
  return [
    'MỨC TEST người dùng chọn (ghi đè yêu cầu số lượng ở trên):',
    levels.includes('edge') ? '- Có ca biên: phủ edge case và scenario GWT, gộp theo quy tắc số lượng ở trên.' : '- Mỗi yêu cầu đúng 1 test "happy" và 1 test "negative"; KHÔNG viết thêm ca cho từng edge case hay từng scenario.',
    levels.includes('ui') ? '- Có test giao diện cho luồng chính.' : '- KHÔNG viết test level "e2e"; chỉ kiểm qua API.',
  ].join('\n');
}

/** Bỏ test giao diện khi không chọn, trừ requirement chỉ kiểm được bằng giao diện. */
function withinLevels(tests: AcceptanceTest[], levels: TestLevel[] | undefined): AcceptanceTest[] {
  if (!levels || levels.includes('ui')) return tests;
  const byApi = new Set(tests.filter((t) => !isE2e(t)).map((t) => t.scope));
  return tests.filter((t) => !isE2e(t) || !byApi.has(t.scope));
}

/** Vừa tắt ca biên (S2-111): mỗi requirement giữ test API "happy" và "negative" đầu tiên, bỏ ca thêm; bảo mật, giao diện giữ. */
function withoutEdge(tests: AcceptanceTest[]): AcceptanceTest[] {
  const seen = new Set<string>();
  return tests.filter((t) => t.scope === 'SEC' || isE2e(t) || (!seen.has(`${t.scope} ${t.polarity}`) && !!seen.add(`${t.scope} ${t.polarity}`)));
}

/** Đánh lại id test thêm cho khỏi trùng test đã có (id trùng bị cổng bỏ). */
function renumber(got: AcceptanceTest[], old: AcceptanceTest[]): AcceptanceTest[] {
  const used = new Set(old.map((t) => t.id));
  return got.map((t) => {
    let n = 1;
    let id = t.id;
    while (used.has(id)) id = `AT-${t.scope}-${String(n++).padStart(2, '0')}`;
    used.add(id);
    return { ...t, id };
  });
}

export function testPlanTask(input: TeamInput, step: PipelineStep, packsDir?: string): TeamTask<TestsDoc> {
  // Chọn đủ cả ba cũng coi như không chọn: prompt và checkpoint y như trước khi có mức test.
  const levels = input.testLevels && input.testLevels.length < ALL_LEVELS.length ? [...input.testLevels].sort() : undefined;
  const wanted = levels ?? ALL_LEVELS;
  const batchesOf = (reqs: { id: string }[]) => testBatches(reqs.map((r) => r.id)).map((b) => b.filter((id) => id !== 'SEC' || wanted.includes('security'))).filter((b) => b.length);
  return {
    id: 'test-plan',
    agent: 'test',
    step,
    ...(levels ? { userInput: { testLevels: levels } } : {}),
    strictInput: true,
    version: TEST_PROMPTS.plan,
    inputs: ['proposal', 'confirmed', 'spec', 'domain', 'architecture', 'design'],
    optionalInputs: ['acceptance'],
    output: { kind: 'tests', path: ARTIFACT_PATHS.tests, schema: TestsDoc },
    redo: (inputs, previous) => {
      const before = TestsDoc.safeParse(previous.data).data;
      if (!before) return null;
      const batches = batchesOf(blueprintFor(input, inputs, packsDir).requirements);
      const had = hadSources(before, previous, batches);
      const now = sourcesOf(batches, inputs.design as DesignBundle, (inputs.acceptance as Acceptance | undefined)?.scenarios ?? []);
      const todo = batches.filter((b) => b.some((id) => had?.[id] !== now[id])).length;
      return todo >= REDO_ASK_LOTS && todo * 2 >= batches.length ? `Thiết kế đã đổi nhiều nên phải sinh lại ${todo}/${batches.length} lô test (khoảng ${todo} lời gọi AI)` : null;
    },
    run: async (ctx) => {
      const bp = blueprintFor(input, ctx.inputs, packsDir);
      const design = ctx.inputs.design as DesignBundle;
      const scenarios = (ctx.inputs.acceptance as Acceptance | undefined)?.scenarios ?? [];
      // Lô SEC ở cuối, chỉ có khi chọn mức bảo mật.
      const batches = batchesOf(bp.requirements);
      const askPart = (scopes: string[], feedback: string | undefined, split: boolean) => {
        const p = testPrompt(design.analysis, design.data, design.iface, scopes, feedback);
        const gwt = scenarios.filter((s) => scopes.includes(s.requirement));
        return askStructured(ctx, {
          promptVersion: TEST_PROMPTS.plan,
          system: `${p.system.replace(`CHỈ cho phạm vi: ${scopes.join(', ')}.`, 'CHỈ cho phạm vi ghi ở trường "phamVi" trong dữ liệu.')}\n- Có scenarios (Given/When/Then người dùng đã thấy) thì mỗi scenario có ít nhất một test tương ứng, cùng dữ liệu và thông báo.\n${TEST_DATA_PLAYBOOK}\n${TEST_COUNT_RULES}${levels ? `\n${levelNote(levels)}` : ''}`,
          schema: TestPlan,
          data: { phamVi: scopes, ...p.user, ...(gwt.length ? { scenarios: gwt } : {}) },
          maxTokens: 64_000,
          split,
          // Lỗi của lượt trước nằm trong dữ liệu (fixIssues) khi cần sửa; phản hồi của Agent tổng chỉ là lỗi của lô khác.
          independent: true,
        }).then((r) => capTests(withinLevels(r.tests.filter((t) => scopes.includes(t.scope)), levels), wanted.includes('edge')));
      };
      // Lô test dài quá trần thì chia đôi (L-46).
      const ask = async (scopes: string[], feedback?: string) => (await askSplit(scopes, (part, canSplit) => askPart(part, feedback, canSplit))).flat();
      // Phần thiết kế + kịch bản của từng scope không đổi so với bản trước thì giữ test đã có (R3). Phiếu gửi Agent Test thì
      // làm lại cả, vì phiếu có thể nêu chính test đang giữ.
      const sources = sourcesOf(batches, design, scenarios);
      const before = ctx.feedback.some((f) => /^\[(critical|major|minor)\]/.test(f)) ? undefined : TestsDoc.safeParse(ctx.previous?.data).data;
      const had = before && hadSources(before, ctx.previous, batches);
      // Test NFR (id 90–99) sinh lại bằng code bên dưới.
      const same = withinLevels((before?.tests ?? []).filter((t) => had?.[t.scope] === sources[t.scope] && !/-9\d$/.test(t.id)), levels);
      // Tắt mức thì cất test đi, bật lại thì lấy ra (S2-115); phần thiết kế đã đổi thì bỏ bản cất.
      const prevLevels = before?.levels ?? ALL_LEVELS;
      const all0 = (before?.tests ?? []).filter((t) => had?.[t.scope] === sources[t.scope] && !/-9\d$/.test(t.id));
      const parkedTests = (before?.parked?.tests ?? []).filter((t) => had?.[t.scope] === sources[t.scope]);
      const restored = parkedTests.filter((t) => wanted.includes(isE2e(t) ? 'ui' : 'edge') && !same.some((x) => x.id === t.id));
      const now = !wanted.includes('edge') && prevLevels.includes('edge') ? withoutEdge(same) : same;
      const kept = [...now, ...restored];
      const have = new Set(kept.map((t) => t.scope));
      const done: NonNullable<TestsDoc['parked']>['done'] = {};
      for (const l of ['edge', 'ui'] as const) {
        const had0 = (before?.parked?.done[l] ?? []).filter((id) => had?.[id] === sources[id]);
        const ids = [...new Set([...had0, ...(prevLevels.includes(l) ? all0.map((t) => t.scope) : [])])];
        if (!wanted.includes(l) && ids.length) done[l] = ids;
      }
      const used = new Set(kept.map((t) => t.id));
      const parked = [...parkedTests, ...all0].filter((t) => !used.has(t.id) && !wanted.includes(isE2e(t) ? 'ui' : 'edge') && !!used.add(t.id));
      // Chỉ tắt bớt mức (S2-115): requirement vốn chưa có test và không đổi thì để nguyên, không xin AI viết bù.
      const added = (['edge', 'ui'] as const).filter((l) => wanted.includes(l) && !(before?.levels ?? ALL_LEVELS).includes(l));
      const onlyOff = !!before && !added.length && (before.levels ?? ALL_LEVELS).some((l) => !wanted.includes(l));
      const gaps = new Set(onlyOff ? before.uncovered.filter((id) => had?.[id] === sources[id]) : []);
      const todo = batches.map((b) => b.filter((id) => !have.has(id) && !gaps.has(id)));
      ctx.progress(`${todo.filter((b) => b.length).length} lô test (${bp.requirements.length} requirement + bảo mật)${have.size ? `, giữ test của ${have.size} phần không đổi` : ''}`);
      // Vừa bật thêm ca biên hoặc giao diện: phần đã giữ chỉ xin đúng loại mới.
      const extend = async (ids: string[]): Promise<AcceptanceTest[]> => {
        const missing = (id: string) => added.filter((l) => !before?.parked?.done[l]?.includes(id) || had?.[id] !== sources[id]);
        const scopes = ids.filter((id) => missing(id).length);
        if (!scopes.length) return [];
        const mine = kept.filter((t) => scopes.includes(t.scope));
        const got = await ask(scopes, [`Chỉ viết THÊM ${added.map((l) => LEVEL_TEXT[l]).join(' và ')}. Không viết lại test đã có:`, ...mine.map((t) => `- ${t.id}: ${t.title}`)].join('\n'));
        return renumber(got.filter((t) => missing(t.scope).includes(isE2e(t) ? 'ui' : 'edge')), mine);
      };
      const byBatch = await mapLimit(batches, BATCH_CONCURRENCY, async (b, i) =>
        [...kept.filter((t) => b.includes(t.scope)), ...(todo[i]!.length ? await ask(todo[i]!) : []), ...(await extend(b.filter((id) => id !== 'SEC' && have.has(id))))].sort((x, y) => b.indexOf(x.scope) - b.indexOf(y.scope)),
      );
      const all = () => byBatch.flat();
      for (let round = 1; round <= TEST_FIX_ROUNDS; round++) {
        const issues = generationIssues({ ...bp, tests: all() });
        if (!issues.length) break;
        const hit = batches.map((b, i) => [b, i] as const).filter(([b]) => issues.some((x) => b.some((id) => !gaps.has(id) && mentionsId(x.message, id))));
        if (!hit.length) break;
        ctx.progress(`vòng sửa ${round}: ${hit.length} lô có ${issues.length} lỗi`);
        await mapLimit([...hit], BATCH_CONCURRENCY, async ([b, i]) => {
          const mine = issues.filter((x) => b.some((id) => mentionsId(x.message, id)));
          // Chỉ xin lại requirement có lỗi; test đang đúng của nó giữ nguyên bản cũ, 3 requirement kia không gửi lại.
          const scopes = b.filter((id) => !gaps.has(id) && mine.some((x) => mentionsId(x.message, id)));
          const got = await ask(scopes, mine.map((x) => `- ${x.message}`).join('\n'));
          byBatch[i] = mergeFixed(byBatch[i]!, got, new Set(mine.flatMap((x) => x.ids)));
        });
      }
      // Còn lỗi sau 2 vòng: bỏ test sai (trùng id thì giữ bản đầu), ghi lý do; không đưa test chắc chắn trượt vào khung.
      const seen = new Set<string>();
      const dropped: TestsDoc['dropped'] = [];
      let tests = all().filter((t) => (seen.has(t.id) ? (dropped.push({ id: t.id, reason: 'trùng id' }), false) : seen.add(t.id)));
      const bad = new Map<string, string>();
      for (const x of generationIssues({ ...bp, tests })) for (const id of x.ids) if (!bad.has(id)) bad.set(id, x.message);
      dropped.push(...[...bad].map(([id, reason]) => ({ id, reason })));
      tests = tests.filter((t) => !bad.has(t.id));
      // Requirement không còn test nào (bị bỏ hết): sinh bù một lượt kèm lý do, chỉ nhận test qua cổng.
      const empty = batches.map((b) => b.filter((id) => id !== 'SEC' && !gaps.has(id) && !tests.some((t) => t.scope === id))).filter((b) => b.length);
      if (empty.length) {
        ctx.progress(`sinh bù test cho ${empty.flat().length} requirement chưa có test`);
        const extra = await mapLimit(empty, BATCH_CONCURRENCY, (b) => {
          const why = dropped.filter((d) => b.some((id) => mentionsId(d.reason, id) || mentionsId(d.id, id))).map((d) => `- ${d.id}: ${d.reason}`);
          // Lượt thêm: hỏng thì giữ kết quả đã có (requirement vẫn ghi là chưa có test), không làm trượt cả việc (L-74).
          return ask(b, ['Sinh bù: các requirement này chưa còn test nào hợp lệ.', ...why].join('\n')).catch((e: unknown) => {
            rewriteUnlessAi(e);
            return [];
          });
        });
        const ids = new Set(tests.map((t) => t.id));
        const got = extra.flat().filter((t) => !ids.has(t.id) && !!ids.add(t.id));
        const wrong = new Set(generationIssues({ ...bp, tests: [...tests, ...got] }).flatMap((x) => x.ids));
        const fixed = got.filter((t) => !wrong.has(t.id));
        tests = [...tests, ...fixed];
        for (let i = dropped.length - 1; i >= 0; i--) if (fixed.some((t) => t.id === dropped[i]!.id)) dropped.splice(i, 1);
      }
      // Test NFR có số đo (S2-95): sinh bằng code từ cấu hình đã ánh xạ, không tốn token.
      const nfr = nfrTests(bp, tests);
      tests = [...tests, ...nfr];
      const uncovered = bp.requirements.map((r) => r.id).filter((id) => !tests.some((t) => t.scope === id));
      ctx.progress(`${tests.length} test${dropped.length ? `, bỏ ${dropped.length} test sai thiết kế` : ''}${uncovered.length ? `, ${uncovered.length} requirement chưa có test` : ''}`);
      return { tests, dropped, uncovered, sources, ...(levels ? { levels } : {}), ...(Object.keys(done).length ? { parked: { tests: parked, done } } : {}) };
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
      const { fixed, disputes } = readDisputes(o.aipsoDir);
      const tests = applyFixed(doc.tests, fixed, disputes);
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

/** Số test trượt tối đa trong một lượt xét: nhiều hơn thì câu trả lời dài quá trần. */
const REVIEW_LOT = 12;

/** Gom test trượt theo requirement thành các lô. */
function reviewLots(failing: AcceptanceTest[]): AcceptanceTest[][] {
  const lots: AcceptanceTest[][] = [];
  for (const scope of new Set(failing.map((t) => t.scope))) {
    const mine = failing.filter((t) => t.scope === scope);
    for (let i = 0; i < mine.length; i += REVIEW_LOT) {
      const part = mine.slice(i, i + REVIEW_LOT);
      const last = lots.at(-1);
      if (last && last.length + part.length <= REVIEW_LOT) last.push(...part);
      else lots.push(part);
    }
  }
  return lots;
}

/** API mà các bước request của test thật sự gọi (biến và tham số đường dẫn khớp mọi giá trị). */
function calledBy(endpoints: Blueprint['endpoints'], tests: AcceptanceTest[]) {
  const calls = tests.flatMap((t) => t.steps.flatMap((s) => (s.do === 'request' ? [{ method: s.method, parts: s.path.split('?')[0]!.split('/') }] : [])));
  return endpoints.filter((e) => {
    const want = e.path.split('/');
    return calls.some((c) => c.method === e.method && c.parts.length === want.length && want.every((w, i) => w.startsWith(':') || w.startsWith('{') || c.parts[i]!.includes('{{') || w === c.parts[i]));
  });
}

/** Test cùng file chạy trước test trượt (ảnh hưởng dữ liệu), gửi một lần cho mỗi requirement. */
function earlierOf(all: AcceptanceTest[], lot: AcceptanceTest[]) {
  return Object.fromEntries(
    [...new Set(lot.map((t) => t.scope))].map((scope) => {
      const mine = lot.filter((t) => t.scope === scope);
      const before = all.filter((x) => x.scope === scope && mine.some((t) => x.level === t.level && x.id < t.id));
      return [scope, before.map((x) => ({ id: x.id, title: x.title, then: x.then }))];
    }),
  );
}

/** Kết quả xét lại một test trượt. */
const Verdict = z.object({
  verdicts: z.array(z.object({
    id: z.string(),
    verdict: z.enum(['test-wrong', 'code-wrong']),
    reason: z.string().min(1),
    fixed: AcceptanceTest.optional(),
    basis: z.object({ source: z.enum(['requirement', 'rule', 'api', 'seed']), ref: z.string(), quote: z.string().min(1) }).optional(),
  })),
});

const REVIEW_SYSTEM = `Bạn là Agent Test của AIPSO, xét lại test nghiệm thu bị trượt sau khi Build Agent đã sửa code nhiều vòng.
Với mỗi test: đối chiếu test với requirement, quy tắc nghiệp vụ, API, trang, seed trong dữ liệu và lỗi khi chạy.
- "test-wrong": giá trị kỳ vọng của test mâu thuẫn đặc tả (số tính sai từ seed, thông báo khác nguyên văn đặc tả, mã lỗi khác API, thứ tự test trước (liệt kê ở "truocDo") làm đổi dữ liệu mà test sau không tính). Trả "fixed": giữ nguyên id, scope, level, polarity và MỌI bước hành động (đường dẫn, testid, vai trò, dữ liệu gửi), chỉ đổi giá trị kỳ vọng. Trả "basis": nguồn ("requirement" + mã R, "rule" + mã BR, "api" + id endpoint, "seed" + tên entity) và "quote" trích NGUYÊN VĂN câu trong nguồn đó có chứa giá trị kỳ vọng mới (seed: trích đoạn JSON của bản ghi, số đếm phải bằng số bản ghi khớp).
- "code-wrong": test đúng đặc tả, code chưa làm đúng. Không sửa test cho dễ đạt; không chép giá trị code đang trả về.
Code kiểm lại căn cứ: thiếu căn cứ, câu không có nguyên văn trong nguồn, hay giá trị mới không có trong câu thì bản sửa bị bỏ và test tính là code sai.`;

/**
 * Xét lại test trượt lúc build (S2-83): AI đối chiếu từng test với đặc tả. Test sai đặc tả và bản sửa qua Validator thì nhận;
 * còn lại là code sai. Trả phán quyết và test đã sửa.
 */
export async function reviewFailingTests(
  ctx: AgentContext,
  o: { bp: Blueprint; tests: AcceptanceTest[]; failures: { id: string; error: string }[]; fixedBefore?: string[] },
): Promise<{ wrong: AcceptanceTest[]; verdicts: ReviewVerdict[]; overCap: string[] }> {
  const failing = o.tests.filter((t) => o.failures.some((f) => f.id === t.id));
  if (!failing.length) return { wrong: [], verdicts: [], overCap: [] };
  const bp = o.bp;
  const answers = await mapLimit(reviewLots(failing), BATCH_CONCURRENCY, async (lot) => {
    const scopes = new Set(lot.map((t) => t.scope));
    const sec = lot.filter((t) => t.scope === 'SEC');
    const own = bp.endpoints.filter((e) => e.requirements.some((id) => scopes.has(id)));
    const r = await askStructured(ctx, {
      promptVersion: TEST_PROMPTS.review,
      system: REVIEW_SYSTEM,
      schema: Verdict,
      data: {
        failing: lot.map((t) => ({ test: t, error: o.failures.find((f) => f.id === t.id)!.error.slice(0, 1500) })),
        truocDo: earlierOf(o.tests, lot),
        requirements: bp.requirements.filter((x) => scopes.has(x.id)),
        businessRules: (bp.businessRules ?? []).filter((x) => x.requirements?.some((id: string) => scopes.has(id))),
        endpoints: sec.length ? [...new Set([...own, ...calledBy(bp.endpoints, sec)])] : own,
        pages: bp.pages.filter((p) => (p.requirements ?? []).some((id) => scopes.has(id))),
        seed: bp.seed,
      },
      maxTokens: 32_000,
    });
    return r.verdicts.filter((v) => lot.some((t) => t.id === v.id));
  });
  const verdicts = answers.flat();
  const accepted: { fixed: AcceptanceTest; before: AcceptanceTest; basis: NonNullable<(typeof verdicts)[number]['basis']> }[] = [];
  const rejected = new Map<string, string>();
  for (const v of verdicts) {
    if (v.verdict !== 'test-wrong') continue;
    const orig = failing.find((t) => t.id === v.id)!;
    if (!v.fixed || !v.basis) {
      rejected.set(v.id, 'không kèm bản sửa và căn cứ trong đặc tả');
      continue;
    }
    const fixed = { ...v.fixed, id: orig.id, scope: orig.scope, level: orig.level, polarity: orig.polarity };
    // Chốt chặn bằng code (S2-93): chỉ đổi kỳ vọng, giá trị mới có trong căn cứ trích nguyên văn.
    const guard = guardFix(orig, fixed, v.basis, { bp, received: receivedOf(o.failures.find((f) => f.id === v.id)!.error) });
    if (!guard.ok) {
      rejected.set(v.id, guard.reason);
      continue;
    }
    // Bản sửa cũng phải qua Validator (endpoint, testid, route có thật); không qua thì coi như code sai.
    if (testIssues({ ...bp, tests: applyFixed(o.tests, [fixed]) }).some((x) => x.ids.includes(fixed.id))) {
      rejected.set(v.id, 'bản sửa không qua Validator');
      continue;
    }
    accepted.push({ fixed, before: orig, basis: v.basis });
  }
  // Trần số test được sửa trong cả dự án.
  const fixedBefore = o.fixedBefore ?? [];
  const cap = capFixes(accepted.map((a) => a.fixed.id), { alreadyFixed: fixedBefore.length, total: o.tests.length, previous: fixedBefore });
  for (const id of cap.over) rejected.set(id, `vượt trần sửa test (${Math.round(100 * MAX_FIXED_SHARE)}% tổng số test)`);
  const kept = accepted.filter((a) => cap.keep.includes(a.fixed.id));
  return {
    wrong: kept.map((a) => a.fixed),
    overCap: cap.over,
    verdicts: verdicts.map((v): ReviewVerdict => {
      const k = kept.find((a) => a.fixed.id === v.id);
      if (k) return { id: v.id, verdict: 'test-wrong', reason: v.reason, basis: k.basis, before: k.before, after: k.fixed };
      const why = rejected.get(v.id);
      return { id: v.id, verdict: 'code-wrong', reason: why ? `${v.reason} (Agent Test cho là test sai nhưng bị từ chối: ${why})` : v.reason };
    }),
  };
}

/** Phán quyết sau xét lại; test sửa được nhận kèm căn cứ, bản trước và bản sau (ghi báo cáo). */
export type ReviewVerdict = { id: string; verdict: 'test-wrong' | 'code-wrong'; reason: string; basis?: FixBasis; before?: AcceptanceTest; after?: AcceptanceTest };

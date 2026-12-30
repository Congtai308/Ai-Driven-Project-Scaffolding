import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TestPlan, type AcceptanceTest, type Blueprint } from '@aipco/blueprint';
import { G3Report, STORE_PATHS, TestFiles, type BuildRequest, type TeamEvent } from '@aipco/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BuildPart } from '../../assemble/modules';
import { crFixture } from '../change/cr-fixture';
import { runTeam } from '../engine';
import { MemoryStore } from '../memory-store';
import { fakeAgent } from '../runtime/build-fakes';
import { fakeShell } from '../runtime/fake-shell';
import { gitAt } from '../runtime/git';
import { cleanupTemp, tempRepo } from '../runtime/temp-repo';
import type { CallRequest, TeamTask } from '../types';
import { buildTeamTasks, type BuildRuntime } from './build-agent';
import { applyFixed, readDisputes, TEST_PROMPTS, testFilesFor } from './test';

vi.setConfig({ testTimeout: 180_000 });
afterEach(cleanupTemp);

const g3Stub: TeamTask = {
  id: 'g3', agent: 'validator', step: 'scaffold', inputs: [],
  output: { kind: 'g3', path: 'design/g3.json', schema: G3Report },
  run: async () => ({ status: 'passed', rounds: 0, steps: [], fixes: [], patchesApplied: [], designIssue: null }),
};
const HDSD = '# HDSD\n## Cài đặt\n## Tài khoản dùng thử\n## Chức năng\n## Câu hỏi thường gặp\n';

/** Hai test của requirement: gọi đúng endpoint của nó (đủ hợp lệ với Validator). */
function testsOf(bp: Blueprint, scope: string): AcceptanceTest[] {
  const ep = bp.endpoints.find((e) => e.requirements.includes(scope)) ?? bp.endpoints[0]!;
  const path = ep.path.replace(/:[a-zA-Z]+/g, '1');
  const t = (n: string, polarity: 'happy' | 'negative', status: number) => ({ id: `AT-${scope}-${n}`, scope, level: 'api', polarity, title: `${scope} ${polarity}`, when: 'gọi', then: 'đạt', steps: [{ do: 'request', as: 'admin', method: ep.method, path, expect: { status } }] });
  return TestPlan.parse({ tests: [t('01', 'happy', 200), t('02', 'negative', 400)] }).tests;
}

/**
 * Khung ShopVN có test của một module: Playwright giả trượt AT-<R>-01 cho tới khi spec của test đó có tiêu đề đã sửa.
 * AI giả của Agent Test trả phán quyết verdict.
 */
async function setup(verdict: 'test-wrong' | 'code-wrong', opt: { fixAfterTold?: number; doneOther?: boolean; noTestsYet?: boolean } = {}) {
  let told = 0;
  const f = await crFixture();
  const bp = f.prevBp;
  const m = bp.modules.find((x) => x.requirements.length && x.id !== 'auth')!;
  const scope = m.requirements[0]!;
  // Một module khác đã build xong (S2-93): G4 của module này chạy thêm test luồng đúng đầu file của nó.
  const other = opt.doneOther ? bp.modules.find((x) => x.requirements.length && x.id !== 'auth' && x.id !== m.id) : undefined;
  const tests = [...testsOf(bp, scope), ...(other ? testsOf(bp, other.requirements[0]!) : [])];
  const files = testFilesFor(bp, tests);
  const TASKS = ['T01 – Nền tảng', 'T02 – Module', 'T03 – Tích hợp'].map((x) => `- [ ] **${x}**\n  - Đạt khi: ${x}\n`).join('');
  const khung = await tempRepo({ '.gitignore': 'node_modules/\nacceptance-report/\n', 'docs/TASKS.md': TASKS, 'DECISIONS.md': '## Giả định\n', 'blueprint.json': JSON.stringify(bp), ...(opt.noTestsYet ? {} : Object.fromEntries(files)) });
  const aipso = join(khung, '..', '.aipso');
  mkdirSync(join(aipso, 'design'), { recursive: true });
  writeFileSync(join(aipso, 'design', 'tests.json'), JSON.stringify({ meta: {}, data: { tests, dropped: [], uncovered: [] } }));
  if (other) {
    mkdirSync(join(aipso, 'modules', other.id), { recursive: true });
    writeFileSync(join(aipso, 'modules', other.id, 'module.json'), '{}');
  }
  const specFile = join(khung, 'acceptance', 'api', `${scope.toLowerCase()}.api.spec.ts`);
  const fixedTitle = 'đã sửa theo seed';
  const red = new Set<string>();
  const shell = fakeShell({
    onRun: (line) => {
      if (!line.startsWith('npx playwright test')) return;
      const fixed = readFileSync(specFile, 'utf8').includes(fixedTitle) || existsSync(join(khung, 'backend', 'src', 'modules', m.id, 'sua-theo-ly-do.ts'));
      const specs = tests.map((t) => ({ title: `${t.id} ${t.title}`, ok: !red.has(t.id) && (fixed || t.id !== tests[0]!.id), tests: [{ results: [{ status: 'failed', error: { message: 'Expected: 200\nReceived: 404' } }] }] }));
      mkdirSync(join(khung, 'acceptance-report'), { recursive: true });
      writeFileSync(join(khung, 'acceptance-report', 'results.json'), JSON.stringify({ suites: [{ title: 'api', specs }] }));
    },
  });
  const prompts: string[] = [];
  const { agent } = fakeAgent([(cwd, o) => {
    prompts.push(o.prompt);
    if (o.prompt.includes('Agent Test đã xét lại')) red.clear();
    const t = /(?:task|Tiếp tục) (T\d+)/.exec(o.prompt)?.[1] ?? 'T02';
    if (t === 'T03') writeFileSync(join(cwd, 'docs', 'HDSD.md'), HDSD);
    const dir = t === 'T02' ? `backend/src/modules/${m.id}` : 'backend/src/common';
    mkdirSync(join(cwd, dir), { recursive: true });
    writeFileSync(join(cwd, dir, `${Date.now()}-${Math.random()}.ts`), 'x\n');
    // Build sửa được code khi nhận đúng lý do Agent Test chỉ ra.
    if (opt.fixAfterTold && t === 'T02' && o.prompt.includes('API chưa trả đúng danh sách') && ++told >= opt.fixAfterTold) writeFileSync(join(cwd, dir, 'sua-theo-ly-do.ts'), 'x\n');
  }]);
  const rt: BuildRuntime = { shell, codeAgent: agent, projectDir: join(khung, '..'), aipsoDir: aipso, khungDir: khung, sys: { freeDiskGb: async () => 50, freeRamGb: async () => 8 }, prepare: async () => undefined, pwChannel: 'msedge' };
  const plan = {
    foundation: { key: 'foundation', moduleId: 'auth', taskIds: ['T01'], dependsOn: [], zone: ['backend/src/modules/auth/**'], restricted: false } as BuildPart,
    modules: [{ key: `mod:${m.id}`, moduleId: m.id, taskIds: ['T02'], dependsOn: [], zone: [`backend/src/modules/${m.id}/**`], restricted: true } as BuildPart],
    integration: { key: 'integration', moduleId: null, taskIds: ['T03'], dependsOn: [m.id], zone: [], restricted: false } as BuildPart,
  };
  const request: BuildRequest = { mode: 'sequential', workers: 1, requestedAt: '2026-12-18T00:00:00.000Z', rescaffoldOk: false };
  const reviewed: CallRequest[] = [];
  const llm = async (req: CallRequest) => {
    reviewed.push(req);
    const [mine] = red;
    const v = mine ? { id: mine, verdict: 'code-wrong', reason: 'thiếu API' } : verdict === 'test-wrong'
      ? { id: tests[0]!.id, verdict, reason: 'seed khác kỳ vọng', fixed: { ...tests[0]!, title: fixedTitle }, basis: { source: 'requirement', ref: scope, quote: bp.requirements.find((r) => r.id === scope)!.title } }
      : { id: tests[0]!.id, verdict, reason: 'API chưa trả đúng danh sách' };
    return { text: JSON.stringify({ verdicts: [v] }), tokensIn: 1, tokensOut: 1, cacheHit: false };
  };
  const events: TeamEvent[] = [];
  const store = new MemoryStore();
  // Việc ghi test giả (Agent Test): ghi mọi test hiện có vào khung; thêm test thì mã băm đổi.
  const testFiles: TeamTask = {
    id: 'test-files', agent: 'test', step: 'build', inputs: [], output: { kind: 'testFiles', path: 'design/test-files.json', schema: TestFiles },
    run: async () => {
      const d = readDisputes(aipso);
      for (const [rel, content] of testFilesFor(bp, applyFixed(tests, d.fixed, d.disputes))) {
        mkdirSync(join(khung, rel, '..'), { recursive: true });
        writeFileSync(join(khung, rel), content);
      }
      writeFileSync(join(aipso, 'design', 'tests.json'), JSON.stringify({ meta: {}, data: { tests, dropped: [], uncovered: [] } }));
      return { outDir: '.', specs: ['acceptance'], tests: tests.length, testsHash: tests.map((t) => t.id).join() };
    },
  };
  // off: công tắc test nghiệm thu tắt, kế hoạch không còn việc test (S2-136).
  const run = (off = false) => runTeam({ runId: 'r', tasks: [...(off ? [] : [{ ...testFiles, userInput: tests.map((t) => t.id).join() }]), g3Stub, ...buildTeamTasks({ request, plan, rt, runMode: 'review', verify: !off, ...(off ? { acceptance: false } : {}) })], store, clock: { now: () => Date.now(), sleep: async () => undefined }, untilStep: 'build', concurrency: 1, control: { paused: false }, onEvent: (e) => events.push(e), llm });
  return { khung, aipso, shell, prompts, reviewed, run, scope, tests, events, reqs: m.requirements, red, bp };
}

describe('Build Agent + Agent Test: test trượt không được cho qua (S2-83)', () => {
  it('S2-93: module thứ hai chạy thêm bộ hồi quy (test luồng đúng đầu file của module đã xong); test trượt được chạy lại một lần trước khi xét lại', async () => {
    const s = await setup('test-wrong', { doneOther: true });
    const res = await s.run();
    expect(res.status).toBe('done');
    const other = s.tests.find((t) => !s.reqs.includes(t.scope))!;
    expect(s.shell.calls).toContain(`npx playwright test --grep @(${s.reqs.join('|')})\\b|(${other.id}) `);
    // Lần chạy lại chỉ chạy file của requirement có test trượt.
    expect(s.shell.calls).toContain(`npx playwright test --grep @(${s.scope})\\b`);
  });

  it('module chạy test của requirement mình; hết vòng còn trượt → Agent Test xét lại → test sai đặc tả thì sửa test, commit riêng, Build chạy tiếp và đạt', async () => {
    const s = await setup('test-wrong');
    const res = await s.run();
    expect(res.status).toBe('done');
    // G4 của module chỉ chạy test của module (grep theo requirement), dùng Edge có sẵn; tích hợp chạy cả bộ.
    expect(s.shell.calls).toContain(`npx playwright test --grep @(${s.reqs.join('|')})\\b`);
    expect(s.shell.calls).toContain('npx playwright test');
    expect(s.reviewed.map((r) => r.promptVersion)).toEqual([TEST_PROMPTS.review]);
    const log = await gitAt(s.khung).raw(['log', '--format=%s']);
    expect(log).toContain(`test(acceptance): sửa test sai đặc tả ${s.tests[0]!.id}`);
    // Bản sửa nằm trong khung và .lock khớp (Build không bị coi là sửa acceptance/).
    expect(readFileSync(join(s.khung, 'acceptance', 'api', `${s.scope.toLowerCase()}.api.spec.ts`), 'utf8')).toContain('đã sửa theo seed');
    const d = JSON.parse(readFileSync(join(s.aipso, STORE_PATHS.testDisputes), 'utf8'));
    expect(d.disputes).toMatchObject([{ id: s.tests[0]!.id, verdict: 'test-wrong', part: expect.any(String) }]);
    expect(d.fixed.map((t: AcceptanceTest) => t.title)).toEqual(['đã sửa theo seed']);
    expect(s.prompts.some((p) => p.includes('Agent Test đã xét lại test trượt'))).toBe(true);
    // Vòng sửa của Build có id test trượt và lỗi.
    expect(s.prompts.some((p) => p.includes(`${s.tests[0]!.id} `) && p.includes('Received: 404'))).toBe(true);
  });

  it('test đúng đặc tả (code sai): Build nhận id + lý do + lỗi, sửa code tới khi đạt (không dừng sau một lượt); không sửa test, không xét lại test đã xác nhận', async () => {
    const s = await setup('code-wrong', { fixAfterTold: 2 });
    const res = await s.run();
    expect(res.status).toBe('done');
    const told = s.prompts.find((p) => p.includes('Test đúng đặc tả, code cần sửa'))!;
    expect(told).toContain(`- ${s.tests[0]!.id}: API chưa trả đúng danh sách — lỗi: Expected: 200 | Received: 404`);
    expect(s.events.some((e) => e.kind === 'pause')).toBe(false);
    expect(s.reviewed).toHaveLength(1);
    expect(await gitAt(s.khung).raw(['log', '--format=%s'])).not.toContain('test(acceptance)');
  });

  it('test đúng đặc tả (code sai) mà sửa nhiều lượt không giảm test trượt: dừng ở cả cách chạy Có điểm duyệt, báo id và lý do; bấm Sửa lỗi thì Build nhận lại lý do', async () => {
    const s = await setup('code-wrong');
    const res = await s.run();
    expect(res.status).toBe('paused');
    expect(s.prompts.some((p) => p.includes(`- ${s.tests[0]!.id}: API chưa trả đúng danh sách`))).toBe(true);
    const pause = s.events.find((e) => e.kind === 'pause') as { reason: string; detail: string };
    expect(pause.reason).toBe('fix');
    expect(pause.detail).toContain(`còn 1/2 test nghiệm thu trượt sau 2 vòng sửa (${s.tests[0]!.id})`);
    expect(pause.detail).toContain('test đúng đặc tả, code chưa đúng');
    expect(pause.detail).toContain('API chưa trả đúng danh sách');
    expect(pause.detail).toContain('mà test trượt không giảm. Bấm Sửa lỗi');
    expect(s.events.some((e) => e.kind === 'task.done' && (e as { taskId: string }).taskId === 'build-integration')).toBe(false);
    expect(existsSync(join(s.khung, 'acceptance', 'api', `${s.scope.toLowerCase()}.api.spec.ts`))).toBe(true);
    expect(await gitAt(s.khung).raw(['log', '--format=%s'])).not.toContain('test(acceptance)');
    // Chạy tiếp: phiên của module mở lại với id + lý do lần xét trước.
    const before = s.prompts.length;
    await s.run();
    expect(s.prompts.slice(before).some((p) => p.includes('Lần trước dừng vì test nghiệm thu đúng đặc tả') && p.includes(`- ${s.tests[0]!.id}: API chưa trả đúng danh sách`))).toBe(true);
  });
});

describe('test sinh thêm sau khi build (S2-111)', () => {
  it('test mới trượt: Agent Test xét lại, Build sửa ở phần tích hợp; không build lại module', async () => {
    const s = await setup('test-wrong');
    expect((await s.run()).status).toBe('done');
    const other = s.bp.modules.find((x) => x.requirements.length && x.id !== 'auth' && !s.reqs.includes(x.requirements[0]!))!;
    const added = testsOf(s.bp, other.requirements[0]!);
    s.tests.push(...added);
    s.red.add(added[0]!.id);
    s.reviewed.length = 0;
    s.prompts.length = 0;
    s.events.length = 0;
    expect((await s.run()).status).toBe('done');
    const started = s.events.filter((e) => e.kind === 'task.start').map((e) => (e as { taskId: string }).taskId);
    expect(started).toEqual(['test-files', 'build-preflight', 'build-verify']);
    expect(s.reviewed.map((r) => r.promptVersion)).toEqual([TEST_PROMPTS.review]);
    expect(s.prompts).toHaveLength(1);
    expect(s.prompts[0]).toContain('thiếu API');
  });
});

describe('tắt test nghiệm thu (S2-136)', () => {
  const runsPlaywright = (calls: string[]) => calls.filter((c) => c.startsWith('npx playwright test'));
  const started = (events: TeamEvent[]) => events.filter((e) => e.kind === 'task.start').map((e) => (e as { taskId: string }).taskId);

  it('khung có sẵn test: build xong mà không chạy test nào, không gọi Agent Test', async () => {
    const s = await setup('code-wrong');
    expect((await s.run(true)).status).toBe('done');
    expect(runsPlaywright(s.shell.calls)).toEqual([]);
    expect(s.reviewed).toEqual([]);
  });

  it('đang dừng vì test trượt mà tắt: Chạy tiếp đi tới xong, không chạy test, không làm lại nền tảng, không commit phần đang dở dưới tên khung', async () => {
    const s = await setup('code-wrong');
    expect((await s.run()).status).toBe('paused');
    const before = runsPlaywright(s.shell.calls).length;
    const scaffoldCommits = async () => (await gitAt(s.khung).raw(['log', '--format=%s'])).split('\n').filter((l) => l.startsWith('chore: khung')).length;
    const commits = await scaffoldCommits();
    s.events.length = 0;
    expect((await s.run(true)).status).toBe('done');
    expect(runsPlaywright(s.shell.calls)).toHaveLength(before);
    expect(started(s.events)).not.toContain('build-foundation');
    expect(await scaffoldCommits()).toBe(commits);
  });

  it('build xong rồi mới tắt: không phần nào build lại, không gọi AI', async () => {
    const s = await setup('test-wrong');
    expect((await s.run()).status).toBe('done');
    s.prompts.length = 0;
    s.events.length = 0;
    expect((await s.run(true)).status).toBe('done');
    expect(s.prompts).toEqual([]);
    expect(started(s.events).filter((t) => t !== 'build-preflight')).toEqual([]);
  });

  it('build lúc tắt rồi bật lại: chạy test trên web đã build, test trượt chỉ sửa một lượt, file test được commit, không build lại module', async () => {
    const s = await setup('test-wrong', { noTestsYet: true });
    expect((await s.run(true)).status).toBe('done');
    s.prompts.length = 0;
    s.events.length = 0;
    const r = await s.run();
    expect(r.status).toBe('done');
    expect(started(s.events)).toEqual(['test-files', 'build-verify']);
    expect(s.prompts).toHaveLength(1);
    expect(await gitAt(s.khung).raw(['status', '--porcelain', '--', 'acceptance'])).toBe('');
  });
});

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp } from 'node:fs/promises';
import type { Blueprint } from '@aipco/blueprint';
import {
  ARTIFACT_PATHS,
  artifactOf,
  ChangeIntake,
  ChangeRequest,
  ScaffoldReport,
  SpecDoc,
  type Approvals,
  MODEL_PRESETS,
  nextStep,
  type AiRunConfig,
  ProjectFile,
  RunFile as RunFileSchema,
  STORE_PATHS,
  Ticket,
  STORE_SCHEMA_VERSION,
  type PipelineStep,
  redact,
  type RunFile,
  type RunLogEntry,
  type RunnerCommand,
  type RunnerMessage,
  type StepRecord,
} from '@aipco/contracts';
import { analyzeRun, readRun, renderRunReport, loggedCodeAgent, loggedShell, type RunLog, affectedParts, aipsoTasks, buildKit, changeBuildPlan, changedRequirements, doneTaskIds, writeCrTasks, changeRunsFor, changeTasks, cdpSiteBrowser, claudeCodeAgent, cliSkillSource, DEFAULT_CONCURRENCY, demoTasks, findBrowser, gitMerge3, intakeApprovalTask, intakeTask, moduleLayout, nodeShell, resolveQuestions, runTeam, type Affected, type BuildRuntime, type G3Runtime, type TeamBudget, type TeamControl, type TeamInput, type TeamResult, type TeamTask } from '@aipco/core/team';
import { intakeApproved } from '../projects/changes.js';
import { applyChangeInput, changeSummary, finishChange, intakePages, isApplied, loadPrev, snapshotPrev } from './change-run.js';
import { buildStarted, clearRescaffoldOk, loadBuildPlan, loadBuildRequest } from './build-input.js';
import { AipsoStore, AipsoStoreError } from '../store/aipso-store.js';
import { acquireLock } from '../store/lock.js';
import { updateProjectReport } from './project-report.js';
import { createRunStore } from './run-store.js';
import { teamLlm, type ProviderFor } from './ai.js';
import { fsScaffoldWriter, loadTeamInput } from './team-input.js';

export type StartDeps = {
  send: (m: RunnerMessage) => void;
  control: TeamControl;
  /** Thời gian giả lập mỗi Agent giả làm việc. */
  delayMs?: number;
  now?: () => Date;
  /** Chỉ dùng khi test: đội việc thay cho bộ Agent giả, nguồn AI thay cho claude -p / API. */
  tasks?: TeamTask[];
  /** Chỉ dùng khi test: việc của bước build thêm vào pha 2. */
  buildTasks?: () => TeamTask[];
  providerFor?: ProviderFor;
};

const pad = (n: number) => String(n).padStart(2, '0');
function newRunId(d: Date): string {
  const day = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  const time = `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  return `${day}-${time}-${randomBytes(2).toString('hex')}`;
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Lần chạy trước dừng vì còn phiếu nghiêm trọng sau 2 vòng (cần người dùng quyết): bấm Chạy tiếp là chấp nhận phần còn lại.
 * Đóng các phiếu đang mở với resolution accepted để đội Agent đi tiếp, không sửa lại từ đầu.
 */
async function acceptLeftoverTickets(store: AipsoStore, now: () => Date): Promise<void> {
  const runs = await store.runIds();
  const last = runs.length ? await store.readJson(STORE_PATHS.run(runs.at(-1)!), RunFileSchema).catch(() => null) : null;
  if (last?.pauseReason !== 'tickets') return;
  for (const f of await store.list('issues')) {
    if (!f.endsWith('.json')) continue;
    const tk = await store.readJson(`issues/${f}`, Ticket).catch(() => null);
    if (tk?.status === 'open') await store.writeJson(`issues/${f}`, { ...tk, status: 'closed', resolution: 'accepted', closedAt: now().toISOString() });
  }
}

/** Chạy đội Agent trong tiến trình con: giữ run.lock, ghi run.json, steps.jsonl, project.json; gửi sự kiện lên extension. */
/** Phần chạy thật của G3 (UC-18, UC-24): lệnh hệ thống và Claude Code có công cụ, model theo cài đặt Agent sửa khung. */
export function g3RuntimeFor(projectDir: string, aipsoDir: string, ai: AiRunConfig, reportCopyInputs = true, log?: RunLog): G3Runtime {
  return {
    reportCopyInputs,
    ...tools(ai, log),
    projectDir,
    aipsoDir,
    fixModel: ai.models.fix,
    strongerModel: MODEL_PRESETS.strongest.fix,
  };
}

/** Phần chạy thật của Build Agent (UC-19): Claude Code có công cụ trong khung, model theo cài đặt Agent build. */
export function buildRuntimeFor(projectDir: string, aipsoDir: string, khungDir: string, ai: AiRunConfig, ui: { skillsDir?: string; browser?: string | null; log?: RunLog } = {}): BuildRuntime {
  // So web với mockup (S2-81): chụp bằng Edge/Chrome có sẵn qua cdp.mjs của taste; không có trình duyệt thì bỏ bước so.
  const browser = ui.browser === undefined ? findBrowser() : ui.browser;
  return {
    ...(ui.skillsDir && browser ? { visual: { open: cdpSiteBrowser(ui.skillsDir, browser) } } : {}),
    // Test nghiệm thu (S2-83) chạy bằng Edge/Chrome có sẵn; không có thì preflight cài chromium của Playwright.
    pwChannel: browser ? (/msedge/i.test(browser) ? 'msedge' : /chrome(\.exe)?$/i.test(browser) ? 'chrome' : null) : null,
    ...tools(ai, ui.log),
    projectDir,
    aipsoDir,
    khungDir,
    model: ai.models.build,
    strongerModel: MODEL_PRESETS.strongest.build,
  };
}

/** Lệnh hệ thống và Claude Code có công cụ, có ghi nhật ký đo khi đang trong một lần chạy (S2-97). */
function tools(ai: AiRunConfig, log?: RunLog) {
  const shell = nodeShell();
  const codeAgent = claudeCodeAgent({ mode: ai.mode, apiKey: ai.apiKey });
  return log ? { shell: loggedShell(shell, log), codeAgent: loggedCodeAgent(codeAgent, log) } : { shell, codeAgent };
}

/** Nhật ký của lần chạy đang có: child-main ghi thẳng khi tiến trình chết vì lỗi không ai bắt. */
export const activeRun: { logFile: string | null } = { logFile: null };

/** Ngân sách còn lại sau khi đã dùng `used` token và `elapsedMs` (không đặt thì không giới hạn). */
export function remainingBudget(b: TeamBudget | undefined, used: number, elapsedMs: number): TeamBudget | undefined {
  if (!b) return b;
  return {
    ...b,
    ...(b.maxTokens !== undefined ? { maxTokens: Math.max(0, b.maxTokens - used) } : {}),
    ...(b.maxMs !== undefined ? { maxMs: Math.max(0, b.maxMs - elapsedMs) } : {}),
  };
}

/** Thời điểm mở phiếu gần nhất do người dùng bấm "Sửa lỗ hổng". */
async function lastUserTicketAt(store: AipsoStore): Promise<string | null> {
  const files = (await store.list('issues')).filter((f) => f.endsWith('.json'));
  const all = await Promise.all(files.map((f) => store.readJson(`issues/${f}`, Ticket).catch(() => null)));
  return all.filter((t) => t?.byUser).map((t) => t!.createdAt).sort().at(-1) ?? null;
}

export async function startRun(cmd: Extract<RunnerCommand, { type: 'start' }>, deps: StartDeps): Promise<void> {
  const now = deps.now ?? (() => new Date());
  const store = new AipsoStore(cmd.projectDir);
  let release: () => Promise<void>;
  try {
    await mkdir(store.root, { recursive: true });
    release = await acquireLock(store.root);
  } catch (e) {
    deps.send({ type: 'error', message: msg(e) });
    return;
  }
  let failRun: ((message: string) => Promise<void>) | null = null;
  // Nhật ký đo (S2-97): ghi nối tiếp, dòng đầu có trước khi biết mã lần chạy thì giữ lại rồi ghi sau.
  let logRunId: string | null = null;
  const early: RunLogEntry[] = [];
  let logQueue = Promise.resolve();
  const log: RunLog = (e) => {
    const line = { at: now().toISOString(), ...e };
    if (!logRunId) return void early.push(line);
    const id = logRunId;
    logQueue = logQueue.then(() => store.appendJsonl(STORE_PATHS.log(id), line)).catch(() => undefined);
  };
  /** Báo cáo tự phân tích của lần chạy; lỗi ở đây không làm hỏng lần chạy. */
  const writeRunReport = async () => {
    await logQueue;
    if (!logRunId) return;
    try {
      const r = analyzeRun(readRun(store.root, logRunId));
      await store.writeJson(STORE_PATHS.report(logRunId), r);
      await store.writeText(STORE_PATHS.reportMd(logRunId), renderRunReport(r));
    } catch (e) {
      log({ level: 'warn', source: 'runner', event: 'report', message: redact(msg(e)) });
    }
  };
  try {
    let project = await store.readJson(STORE_PATHS.project, ProjectFile).catch((e: unknown) => {
      if (e instanceof AipsoStoreError && e.code === 'NOT_FOUND') return null;
      throw e;
    });
    if (!project) {
      if (!cmd.demo) throw new Error('Thư mục chưa có dự án AIPSO (.aipso/project.json).');
      project = {
        schemaVersion: STORE_SCHEMA_VERSION,
        id: randomUUID(),
        name: 'Chạy thử đội Agent',
        description: 'Dự án chạy thử đội Agent bằng Agent giả, không gọi AI, không tốn token.',
        aipsoVersion: 'chay-thu',
        createdAt: now().toISOString(),
        steps: { analyze: 'pending', design: 'pending', scaffold: 'pending', build: 'pending' },
      };
      await store.init(project);
    }
    let budget: TeamBudget | undefined;
    let leftoverTickets: 'pause' | 'accept' = 'pause';
    let ticketsSince: string | null = null;
    const request = cmd.demo && !deps.buildTasks ? null : await loadBuildRequest(store, now);
    /** Việc của đội Agent; withBuild: thêm bước build (pha 2) khi khung đã có blueprint.json. */
    let planTasks: (withBuild: boolean) => Promise<TeamTask[]>;
    /** Chạy một yêu cầu bổ sung thay luồng chính (lệnh start có cr). */
    let crRun: ((phase: (ts: TeamTask[], untilStep: PipelineStep, concurrency?: number) => Promise<TeamResult>, runId: string) => Promise<TeamResult>) | null = null;
    if (cmd.demo) {
      const base = deps.tasks ?? demoTasks({ delayMs: deps.delayMs });
      planTasks = async (withBuild) => (withBuild && deps.buildTasks ? [...base, ...deps.buildTasks()] : base);
    } else {
      // Đội Agent thật (bản POC theo SRS): cần AI; đầu vào đọc từ .aipso/input/.
      if (!cmd.ai) throw new Error('Chưa cấu hình AI. Mở "Kiểm tra môi trường" để chọn gói Claude hoặc API key.');
      const ai = cmd.ai;
      const loaded = await loadTeamInput(store, project);
      budget = loaded.budget;
      // Agent tự quyết: phiếu nghiêm trọng còn lại sau 2 vòng được ghi nhận, đi tiếp. Vòng phiếu tính từ lần chốt M2 gần nhất.
      if (loaded.input.runMode === 'auto') leftoverTickets = 'accept';
      // Người dùng bấm "Sửa lỗ hổng" thì vòng phiếu tính lại từ lúc bấm (L-49).
      ticketsSince = [loaded.input.answers?.confirmedAt, await lastUserTicketAt(store)].filter((x): x is string => !!x).sort().at(-1) ?? null;
      const rescaffold = { buildStarted: await buildStarted(store), rescaffoldOk: request?.rescaffoldOk ?? false };
      const ux = cmd.skillsDir ? { skillsDir: cmd.skillsDir, uiDir: join(store.root, 'design', 'ui') } : null;
      const mainOf = (input: TeamInput, approvals: Approvals) => aipsoTasks({ input, approvals, writer: fsScaffoldWriter(cmd.projectDir, store), packsDir: cmd.packsDir,
        runtime: g3RuntimeFor(cmd.projectDir, store.root, ai, cmd.report?.copyInputs !== false, log), skills: cliSkillSource(join(store.root, 'tmp', 'skills')), ...(ux ? { ux } : {}) });
      // Yêu cầu bổ sung (S2-75): tiếp nhận → áp vào input/ → kế hoạch CR (chính việc của luồng chính, chỉ làm phần chênh).
      if (cmd.cr) {
        const id = cmd.cr;
        crRun = async (phase, runId) => {
          const cr = await store.readJson(STORE_PATHS.request(id), ChangeRequest);
          await finishChange(store, id, 'running', runId);
          const sc = await store.readJson(ARTIFACT_PATHS.scaffold, artifactOf(ScaffoldReport));
          const khungDir = join(cmd.projectDir, sc.data.outDir);
          let tokens = { tokensIn: 0, tokensOut: 0 };
          const add = (r: TeamResult) => {
            tokens = { tokensIn: tokens.tokensIn + r.tokensIn, tokensOut: tokens.tokensOut + r.tokensOut };
            return { ...r, ...tokens };
          };
          if (!(await isApplied(store, id))) {
            // Pha 0: tiếp nhận (các việc của luồng chính đã xong nên bỏ qua; chỉ lượt tiếp nhận gọi AI).
            const t0 = [...mainOf(loaded.input, loaded.approvals), intakeTask({ cr, pages: await intakePages(store), runMode: loaded.input.runMode }), intakeApprovalTask({ cr, runMode: loaded.input.runMode, approved: await intakeApproved(cmd.projectDir, id) })] as TeamTask[];
            const r0 = add(await phase(t0, 'analyze'));
            if (r0.status !== 'done') return r0;
            await snapshotPrev(store, id, khungDir);
            const intake = resolveQuestions((await store.readJson(STORE_PATHS.intake(id), artifactOf(ChangeIntake))).data);
            await applyChangeInput(store, cr, intake, loaded.input.answers, now());
          }
          const prev = await loadPrev(store, id);
          const intake = resolveQuestions((await store.readJson(STORE_PATHS.intake(id), artifactOf(ChangeIntake))).data);
          const next = await loadTeamInput(store, project!);
          // Task Txx đã tick trong TASKS.md hiện tại: giữ tick khi vá khung (trừ task tích hợp, có thể đổi mã khi thêm module).
          const tasksFile = join(khungDir, 'docs', 'TASKS.md');
          const integ = prev.build.get('build-integration')?.tasks ?? [];
          const done = existsSync(tasksFile) ? doneTaskIds(readFileSync(tasksFile, 'utf8')).filter((t) => !integ.includes(t)) : [];
          const plan1 = changeRunsFor({
            input: next.input, cr, intake, prevBp: prev.blueprint, ...(ux ? { ux } : {}),
            prev: { spec: prev.spec, domain: prev.domain, acceptance: prev.acceptance, criticReview: prev.criticReview, archReview: prev.archReview, architecture: prev.architecture, design: prev.design, uiDirection: prev.uiDirection, ui: prev.ui, g3: prev.g3 },
            khung: { writer: fsScaffoldWriter(cmd.projectDir, store), read: (p) => { const f = join(cmd.projectDir, p); return existsSync(f) ? readFileSync(f, 'utf8') : null; }, merge: gitMerge3(await mkdir(join(store.root, 'tmp'), { recursive: true }).then(() => mkdtemp(join(store.root, 'tmp', 'merge-')))), done, conflictDir: `docs/build/${id}/xung-dot`, packsDir: cmd.packsDir, skillSource: cliSkillSource(join(store.root, 'tmp', 'skills')) },
          });
          const main = mainOf(next.input, next.approvals);
          let res = add(await phase(changeTasks(main, plan1.runs, plan1.prev), 'scaffold'));
          let affected: Affected | null = null;
          const bpNow = await loadBuildPlan(cmd.projectDir, store);
          if (res.status === 'done' && request && bpNow && prev.build.size) {
            const newBp = JSON.parse(readFileSync(join(bpNow.khungDir, 'blueprint.json'), 'utf8')) as Blueprint;
            const spec = (await store.readJson(ARTIFACT_PATHS.spec, artifactOf(SpecDoc))).data;
            const ch = changedRequirements(prev.spec, spec);
            const touched = [...ch.added, ...ch.modified, ...ch.removed];
            affected = affectedParts(prev.blueprint, newBp, { requirements: touched, uiPages: intake.uiTargets.map((t) => t.page) });
            const kit = buildKit({ request, plan: bpNow.plan, rt: buildRuntimeFor(cmd.projectDir, store.root, bpNow.khungDir, ai, { skillsDir: cmd.skillsDir, log }), runMode: next.input.runMode, changes: next.input.changes, ...(next.input.acceptance === false ? { acceptance: false } : {}) });
            const report = (await store.readJson(ARTIFACT_PATHS.scaffold, artifactOf(ScaffoldReport))).data;
            const conflicts = report.validator.issues.filter((x) => x.startsWith('Xung đột ghép: ')).map((x) => x.slice('Xung đột ghép: '.length));
            const layout = moduleLayout(newBp);
            const { runs: buildRuns, items } = changeBuildPlan({
              kit, cr, affected, conflicts, conflictDir: `docs/build/${id}/xung-dot`, prev: prev.build,
              moduleReqs: Object.fromEntries(newBp.modules.map((m) => [m.id, m.requirements.filter((r) => touched.includes(r))])),
              uiParts: intake.uiTargets.map((t) => ({ page: t.page, parts: t.wholePage ? [] : t.parts })),
              pageOwner: Object.fromEntries(layout.pageOwner),
            });
            // Mục "## Yêu cầu bổ sung CR-xx" trong TASKS.md: bước kiểm trước khi build commit cùng khung, phiên đạt thì tick.
            writeCrTasks(bpNow.khungDir, cr, items);
            const prevKinds = new Map<string, unknown>(plan1.prev);
            for (const [tid, r] of prev.build) prevKinds.set(tid === 'build-foundation' ? 'build:foundation' : tid === 'build-integration' ? 'build:integration' : `build:${tid.slice('build-module:'.length)}`, r);
            res = add(await phase(changeTasks([...main, ...kit.tasks], new Map([...plan1.runs, ...buildRuns]), prevKinds), 'build', request.mode === 'parallel' ? request.workers : undefined));
          }
          const spec = (await store.readJson(ARTIFACT_PATHS.spec, artifactOf(SpecDoc))).data;
          await finishChange(store, id, res.status === 'done' ? 'done' : res.status === 'failed' ? 'failed' : 'paused', runId, changeSummary(prev.spec, spec, intake, affected));
          return res;
        };
      }
      planTasks = async (withBuild) => {
        if (deps.tasks) return withBuild && deps.buildTasks ? [...deps.tasks, ...deps.buildTasks()] : deps.tasks;
        const plan = withBuild && request ? await loadBuildPlan(cmd.projectDir, store) : null;
        return aipsoTasks({ input: loaded.input, approvals: loaded.approvals, writer: fsScaffoldWriter(cmd.projectDir, store), packsDir: cmd.packsDir,
          // G3 chạy thật trên khung + Agent sửa khung (Claude Code có công cụ, theo chế độ AI đang dùng).
          runtime: g3RuntimeFor(cmd.projectDir, store.root, ai, cmd.report?.copyInputs !== false, log),
          rescaffold,
          // Tìm skill trên skills.sh theo ý người dùng ở M1, lấy về thư mục tạm của dự án (S2-24).
          skills: cliSkillSource(join(store.root, 'tmp', 'skills')),
          // Build Agent (UC-19): chỉ khi người dùng yêu cầu và khung đã có blueprint.json.
          ...(plan && request ? { build: { request, plan: plan.plan, rt: buildRuntimeFor(cmd.projectDir, store.root, plan.khungDir, ai, { skillsDir: cmd.skillsDir, log }) } } : {}),
          // Agent UX/UI (FR-68): mockup, ảnh chụp và thư mục làm việc trong .aipso/design/ui của dự án.
          ...(cmd.skillsDir ? { ux: { skillsDir: cmd.skillsDir, uiDir: join(store.root, 'design', 'ui') } } : {}) });
      };
    }
    const tasks = crRun ? [] : await planTasks(false);
    await acceptLeftoverTickets(store, now);
    const stepOf = new Map<string, PipelineStep>(tasks.map((t) => [t.id, t.step]));
    const runId = newRunId(now());
    const run: RunFile = { id: runId, startedAt: now().toISOString(), finishedAt: null, status: 'running', fromStep: nextStep(project.steps) ?? 'analyze', tokensIn: 0, tokensOut: 0, ...(cmd.cr ? { cr: cmd.cr } : {}) };
    await store.writeJson(STORE_PATHS.run(runId), run);
    logRunId = runId;
    activeRun.logFile = join(store.root, STORE_PATHS.log(runId));
    log({ level: 'info', source: 'runner', event: 'run.start', message: `Bắt đầu lần chạy tới bước ${cmd.untilStep}`, data: { phienBan: project.aipsoVersion, node: process.version, may: `${process.platform} ${process.arch}`, cheDoAi: cmd.ai?.mode ?? 'khong', chayThu: cmd.demo, ...(cmd.ai ? Object.fromEntries(Object.entries(cmd.ai.models).map(([k, v]) => [`model.${k}`, v])) : {}) } });
    for (const l of early.splice(0)) log(l);

    // Ghi file theo đúng thứ tự sự kiện.
    let queue = Promise.resolve();
    const enqueue = (f: () => Promise<void>) => {
      // Một lần ghi hỏng không được giết bộ chạy (unhandledRejection) hay chặn các lần ghi sau (L-41).
      queue = queue.then(f).catch((e: unknown) => log({ level: 'error', source: 'runner', event: 'write', message: `Ghi .aipso lỗi: ${redact(msg(e))}` }));
    };
    const steps = { ...project.steps };
    // Bộ chạy lỗi giữa chừng: ghi lý do vào run.json và bước đang dở, không để "đang chạy" mãi (L-41).
    failRun = async (message) => {
      await queue;
      for (const k of Object.keys(steps) as PipelineStep[]) if (steps[k] === 'running') steps[k] = 'failed';
      await store.writeJson(STORE_PATHS.run(runId), { ...run, finishedAt: now().toISOString(), status: 'failed', pauseDetail: redact(message) });
      await store.writeJson(STORE_PATHS.project, { ...project!, steps });
    };
    // Có cấu hình AI thì nối cầu nối AI; mỗi lời gọi một dòng calls.jsonl (NFR-04).
    let pauseScreen: string | null = null;
    let pauseDetail: string | null = null;
    let scaffoldRan = false;
    const llm = cmd.ai ? teamLlm(cmd.ai, (r) => enqueue(() => store.appendJsonl(STORE_PATHS.calls(runId), r)), deps.providerFor, (i) =>
      log({ level: i.kind === 'error' ? 'error' : 'warn', source: 'ai', event: `call.${i.kind}`, taskId: i.taskId, message: redact(i.message), durationMs: i.durationMs, data: { agent: i.agent, model: i.model, prompt: i.promptVersion, tokenVao: i.tokensIn, tokenRa: i.tokensOut } }), deps.control.halt) : undefined;
    const phase = (ts: TeamTask[], untilStep: PipelineStep, concurrency?: number, phaseBudget = budget) => runTeam({
      llm,
      runId,
      tasks: ts,
      store: createRunStore(store),
      clock: { now: () => now().getTime(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) },
      untilStep,
      ...(concurrency ? { concurrency } : {}),
      budget: phaseBudget,
      leftoverTickets,
      // Sắp làm lại toàn bộ việc đắt thì hỏi trước (R9); yêu cầu bổ sung và chạy thử đã có luồng duyệt riêng.
      confirmRedo: !cmd.cr && !cmd.demo,
      ticketsSince,
      control: deps.control,
      onEvent: (e) => {
        deps.send({ type: 'event', event: e });
        // Ghi sự kiện để mở lại M3 sau khi tải lại cửa sổ (replay.ts); dòng tiến độ chữ thì bỏ cho gọn.
        if (e.kind !== 'task.progress') enqueue(() => store.appendJsonl(STORE_PATHS.events(runId), e));
        if (e.kind === 'pause') {
          pauseScreen = e.screen ?? null;
          pauseDetail = e.detail ?? null;
        }
        if (e.kind === 'task.done' && e.taskId === 'scaffold') scaffoldRan = true;
        if (e.kind === 'step') {
          steps[e.step] = e.state;
          const snapshot = { ...project!, steps: { ...steps } };
          enqueue(() => store.writeJson(STORE_PATHS.project, snapshot));
        }
        if (e.kind === 'gate' && e.gateId) {
          const rec: StepRecord = { at: e.at, step: stepOf.get(e.taskId) ?? 'analyze', gate: e.gateId, passed: e.passed, durationMs: 0, note: e.problems.join('; ') };
          enqueue(() => store.appendJsonl(STORE_PATHS.steps(runId), rec));
        }
      },
    });
    const startedAt = now().getTime();
    const trackSteps = (ts: TeamTask[]) => {
      for (const t of ts) stepOf.set(t.id, t.step);
      return ts;
    };
    let res: TeamResult = crRun ? await crRun((ts, until, conc) => phase(trackSteps(ts), until, conc), runId) : await phase(tasks, cmd.untilStep);
    const totals = { tokensIn: res.tokensIn, tokensOut: res.tokensOut };
    // Pha 2 (UC-19): khung xong và người dùng yêu cầu build → thêm bước build; việc đã xong được bỏ qua theo checkpoint.
    if (!crRun && res.status === 'done' && request && cmd.untilStep !== 'build') {
      const withBuild = await planTasks(true);
      for (const t of withBuild) stepOf.set(t.id, t.step);
      if (withBuild.some((t) => t.step === 'build')) {
        // Ngân sách của người dùng tính cho cả lần chạy: pha 2 chỉ còn phần chưa dùng ở pha 1.
        const left = remainingBudget(budget, totals.tokensIn + totals.tokensOut, now().getTime() - startedAt);
        res = await phase(withBuild, 'build', request.mode === 'parallel' ? request.workers : DEFAULT_CONCURRENCY, left);
        totals.tokensIn += res.tokensIn;
        totals.tokensOut += res.tokensOut;
      }
    }
    if (scaffoldRan) await clearRescaffoldOk(store);
    await queue;
    await store.writeJson(STORE_PATHS.run(runId), { ...run, finishedAt: now().toISOString(), status: res.status, tokensIn: totals.tokensIn, tokensOut: totals.tokensOut, pauseReason: res.pauseReason, pauseScreen, ...(res.status === 'paused' && pauseDetail ? { pauseDetail } : {}) });
    log({ level: 'info', source: 'runner', event: 'run.end', message: `Kết thúc: ${res.status}${res.pauseReason ? ` (${res.pauseReason})` : ''}` });
    await writeRunReport();
    if (cmd.keepRuns) await store.pruneRuns(cmd.keepRuns);
    // Báo cáo dự án trong khung (S2-91): cập nhật sau mỗi lần chạy (dựng khung, build, yêu cầu bổ sung, cả khi tạm dừng).
    // Lỗi ghi báo cáo không làm hỏng lần chạy.
    if (!cmd.demo) await updateProjectReport(store, cmd.projectDir, cmd.report).catch(() => []);
    deps.send({ type: 'done', status: res.status });
  } catch (e) {
    log({ level: 'error', source: 'runner', event: 'run.crash', message: redact(e instanceof Error ? (e.stack ?? e.message) : String(e), 2000) });
    await failRun?.(msg(e)).catch(() => undefined);
    await writeRunReport();
    deps.send({ type: 'error', message: msg(e) });
  } finally {
    activeRun.logFile = null;
    await logQueue;
    await release();
  }
}

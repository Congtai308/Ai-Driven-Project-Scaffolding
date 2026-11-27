import { ProjectInput, RequirementAnalysis } from '@aipco/blueprint';
import { analyzeProject, buildPackage, designProject, mockResponses, writeFiles, zipFiles, type PipelineEvent } from '@aipco/core';
import { agentSteps, blueprintVersions, createDb, eq, llmCache, projects, runEvents, runs, sql, type Db } from '@aipco/db';
import { BudgetExceededError, createProvider, TokenMeter, type CompletionResult, type LlmCache, type StepRecord } from '@aipco/llm';
import { Queue, Worker, type Job } from 'bullmq';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { BuildEnv } from './build/config';
import { BUILD_LOCK_MS, createBuildRunner, resolveBuildsDir, type AppStopJobData, type BuildJobData } from './build/job';

/* ------------------------------------------------------------ cấu hình (R-MONO-7) */
const Env = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  RUNS_DIR: z.string().default('./runs'),
  LLM_PROVIDER: z.enum(['mock', 'claude-code', 'anthropic', 'openai']).default('mock'),
  LLM_MODEL: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  LLM_TOKEN_BUDGET: z.coerce.number().int().positive().default(800000),
  MOCK_DELAY_MS: z.coerce.number().int().min(0).default(800),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(2),
  /** Tạm tắt Test Agent (mặc định) – theo mentor: hoàn thiện bộ Agent build web trước, Test Agent làm sau. */
  TEST_AGENT_ENABLED: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.union([z.boolean(), z.string()]).transform((v) => (typeof v === 'boolean' ? v : /^(1|true|yes|on)$/i.test(v.trim()))).default(false)),
});
const parsed = Env.safeParse(process.env);
if (!parsed.success) {
  console.error(`Cấu hình môi trường không hợp lệ:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}
const env = parsed.data;
const REPO_ROOT = resolve(process.cwd(), '..', '..');
const RUNS_DIR = resolve(REPO_ROOT, env.RUNS_DIR);
const buildParsed = BuildEnv.safeParse(process.env);
if (!buildParsed.success) {
  console.error(`Cấu hình Build Agent không hợp lệ:
${z.prettifyError(buildParsed.error)}`);
  process.exit(1);
}
const buildEnv = { ...buildParsed.data, BUILDS_DIR: resolveBuildsDir(REPO_ROOT, buildParsed.data.BUILDS_DIR) };
const { db, pool } = createDb(env.DATABASE_URL);
const provider = createProvider({
  provider: env.LLM_PROVIDER,
  model: env.LLM_MODEL,
  anthropicKey: env.ANTHROPIC_API_KEY,
  openaiKey: env.OPENAI_API_KEY,
  mockResponses: mockResponses('ecommerce'),
  mockDelayMs: env.MOCK_DELAY_MS,
  claudeBin: buildEnv.CLAUDE_BIN,
  claudeCodeUseApiKey: buildEnv.CLAUDE_USE_API_KEY,
});

/** Cache LLM trong Postgres (R-LLM-4) – không dùng cho mock. */
class DbCache implements LlmCache {
  constructor(private readonly d: Db) {}
  async get(key: string) {
    const [row] = await this.d.select().from(llmCache).where(eq(llmCache.key, key));
    return row?.value as CompletionResult | undefined;
  }
  async set(key: string, value: CompletionResult) {
    await this.d.insert(llmCache).values({ key, value }).onConflictDoNothing();
  }
}
const cache = provider.name === 'mock' ? undefined : new DbCache(db);

/* ------------------------------------------------------------ tiện ích */
async function emit(runId: string, type: string, data: Record<string, unknown>) {
  await db.insert(runEvents).values({ runId, type, data });
}

function eventHandler(runId: string) {
  return async (e: PipelineEvent) => {
    if (e.type === 'agent-start') await emit(runId, 'agent-start', { agent: e.agent });
    else if (e.type === 'agent-done') await emit(runId, 'agent-done', { agent: e.agent, ms: e.ms });
    else if (e.type === 'correction') await emit(runId, 'correction', { agent: e.agent, round: e.round, issues: e.issues });
    else if (e.type === 'phase') await emit(runId, 'phase', { phase: e.phase, message: e.message });
    else await emit(runId, 'log', { message: e.message });
  };
}

function depsFor(runId: string, meter: TokenMeter) {
  return {
    provider,
    cache,
    meter,
    onStep: async (s: StepRecord) => {
      await db.insert(agentSteps).values({ runId, ...s, error: s.error ?? null });
    },
  };
}

interface JobData { projectId: string; runId: string }

async function startRun(runId: string): Promise<boolean> {
  const [r] = await db.select().from(runs).where(eq(runs.id, runId));
  if (!r) throw new Error(`Run ${runId} không tồn tại`);
  if (r.status === 'DONE') return false; // idempotent (R-JOB-1)
  await db.update(runs).set({ status: 'RUNNING', error: null }).where(eq(runs.id, runId));
  await emit(runId, 'status', { status: 'RUNNING' });
  return true;
}

async function failRun(job: JobData, err: unknown, started: number, meter: TokenMeter) {
  const status = err instanceof BudgetExceededError ? 'BUDGET_EXCEEDED' : 'FAILED';
  const message = (err as Error).message ?? String(err);
  console.error(`[run ${job.runId}] ${status}: ${message}`);
  await db.update(runs).set({ status, error: message.slice(0, 4000), tokensIn: meter.input, tokensOut: meter.output, durationMs: Date.now() - started, finishedAt: new Date() }).where(eq(runs.id, job.runId));
  await db.update(projects).set({ status: 'FAILED', error: message.slice(0, 1000), updatedAt: new Date() }).where(eq(projects.id, job.projectId));
  await emit(job.runId, 'status', { status, error: message.slice(0, 500) });
}

/* ------------------------------------------------------------ job */
async function analyze(job: JobData) {
  if (!(await startRun(job.runId))) return;
  const started = Date.now();
  const meter = new TokenMeter(env.LLM_TOKEN_BUDGET);
  try {
    const [p] = await db.select().from(projects).where(eq(projects.id, job.projectId));
    if (!p) throw new Error('Dự án không tồn tại');
    await emit(job.runId, 'phase', { phase: 'analyze', message: 'Requirement Agent phân tích yêu cầu' });
    const analysis = await analyzeProject(depsFor(job.runId, meter), ProjectInput.parse(p.input), { onEvent: eventHandler(job.runId) });
    await db.update(projects).set({ analysis, status: 'ANALYZED', updatedAt: new Date() }).where(eq(projects.id, job.projectId));
    await db.update(runs).set({ status: 'DONE', tokensIn: meter.input, tokensOut: meter.output, durationMs: Date.now() - started, finishedAt: new Date() }).where(eq(runs.id, job.runId));
    await emit(job.runId, 'status', { status: 'DONE' });
  } catch (err) {
    await failRun(job, err, started, meter);
  }
}

async function generate(job: JobData) {
  if (!(await startRun(job.runId))) return;
  const started = Date.now();
  const meter = new TokenMeter(env.LLM_TOKEN_BUDGET);
  try {
    const [p] = await db.select().from(projects).where(eq(projects.id, job.projectId));
    if (!p) throw new Error('Dự án không tồn tại');
    if (!p.stackLocked) throw new Error('Stack chưa khóa (R-LOCK-2)');
    const input = ProjectInput.parse(p.input);
    const analysis = RequirementAnalysis.parse(p.analysis);
    const answers = (p.answers ?? {}) as Record<string, string>;
    const opts = { onEvent: eventHandler(job.runId), testAgent: env.TEST_AGENT_ENABLED };

    const design = await designProject(depsFor(job.runId, meter), { input, analysis, answers }, opts);
    const [{ next } = { next: 1 }] = await db.select({ next: sql<number>`coalesce(max(${blueprintVersions.version}), 0) + 1` }).from(blueprintVersions).where(eq(blueprintVersions.projectId, p.id));
    const [bv] = await db.insert(blueprintVersions).values({ projectId: p.id, version: Number(next), blueprint: design.blueprint }).returning();
    await emit(job.runId, 'log', { message: `Blueprint phiên bản ${next} đã lưu (stack khóa: ${design.blueprint.stack.packId})` });

    const result = await buildPackage(design.blueprint, { ...opts, meta: { projectId: p.id, runId: job.runId } });
    const runDir = join(RUNS_DIR, job.runId);
    const outDir = join(runDir, design.blueprint.project.slug);
    rmSync(runDir, { recursive: true, force: true });
    mkdirSync(runDir, { recursive: true });
    writeFiles(outDir, result.files);
    const zipPath = join(runDir, `${design.blueprint.project.slug}.zip`);
    writeFileSync(zipPath, await zipFiles(result.files, design.blueprint.project.slug));
    await emit(job.runId, 'validate', { ok: result.report.ok, errors: result.report.errors, warnings: result.report.warnings, stats: result.report.stats });

    await db.update(runs).set({
      status: 'DONE', blueprintVersionId: bv!.id, packVersion: result.pack.version, outDir, zipPath, report: result.report,
      tokensIn: meter.input, tokensOut: meter.output, durationMs: Date.now() - started, finishedAt: new Date(),
    }).where(eq(runs.id, job.runId));
    await db.update(projects).set({ status: 'READY', stackPackVersion: result.pack.version, updatedAt: new Date() }).where(eq(projects.id, job.projectId));
    await emit(job.runId, 'status', { status: 'DONE', ok: result.report.ok });
    // Build Agent: chỉ tự build gói sạch (Validator 0 lỗi)
    if (buildEnv.BUILD_ENABLED && result.report.ok) await enqueueBuild(job.projectId);
    else if (buildEnv.BUILD_ENABLED) await emit(job.runId, 'log', { message: 'Gói còn lỗi Validator – không tự build' });
  } catch (err) {
    await failRun(job, err, started, meter);
  }
}

/* ------------------------------------------------------------ worker */
const redisUrl = new URL(env.REDIS_URL);
const connection = { host: redisUrl.hostname, port: Number(redisUrl.port || 6379), password: redisUrl.password || undefined };
const buildQueue = new Queue<BuildJobData>('aipco-build', { connection });
const builds = createBuildRunner(db, buildEnv, REPO_ROOT);

async function enqueueBuild(projectId: string) {
  const [r] = await db.insert(runs).values({ projectId, kind: 'build', status: 'QUEUED', provider: 'claude-code', model: buildEnv.BUILD_MODEL ?? 'claude-code' }).returning();
  await buildQueue.add('build', { projectId, runId: r!.id }, { jobId: r!.id });
}
const worker = new Worker<JobData>(
  'aipco',
  async (job: Job<JobData>) => {
    if (job.name === 'analyze') return analyze(job.data);
    if (job.name === 'generate') return generate(job.data);
    if (job.name === 'app-stop') { await builds.stopApp((job.data as unknown as AppStopJobData).projectId); return; }
    throw new Error(`Job không hỗ trợ: ${job.name}`);
  },
  {
    connection,
    concurrency: env.WORKER_CONCURRENCY,
    lockDuration: 10 * 60 * 1000, // job gọi LLM lâu – tránh bị coi là stalled (R-JOB-3)
  },
);
worker.on('ready', () => console.log(`AIPCO worker sẵn sàng · provider=${provider.name} (${provider.model}) · concurrency=${env.WORKER_CONCURRENCY}`));
worker.on('failed', (job, err) => console.error(`job ${job?.id} lỗi: ${err.message}`));

// Build Agent: hàng đợi riêng, mỗi lúc 1 build (cổng web sinh ra cố định) – không chặn analyze/generate
await builds.recover();
const buildWorker = new Worker<BuildJobData>('aipco-build', (job) => builds.handle(job), { connection, concurrency: 1, lockDuration: BUILD_LOCK_MS });
buildWorker.on('ready', () => console.log(`Build Agent sẵn sàng · tự build=${buildEnv.BUILD_ENABLED} · thư mục=${buildEnv.BUILDS_DIR}${buildEnv.BUILD_AGENT_CMD ? ' · AGENT GIẢ' : ''}`));
buildWorker.on('failed', (job, err) => console.error(`build ${job?.id} lỗi: ${err.message}`));

const shutdown = async () => {
  console.log('Đang dừng worker…');
  await worker.close();
  await buildWorker.close();
  await buildQueue.close();
  await builds.stopAllApps();
  await pool.end();
  process.exit(0);
};
process.on('SIGTERM', () => { void shutdown(); });
process.on('SIGINT', () => { void shutdown(); });

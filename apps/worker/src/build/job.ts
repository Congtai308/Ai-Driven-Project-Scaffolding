import { and, desc, eq, inArray, projects, runEvents, runs, type Db } from '@aipco/db';
import type { Job } from 'bullmq';
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import type { BuildEnvT } from './config';
import { ownedPortRoots } from './owned';
import { killTree, spawnTracked } from './proc';
import { progressReport, type BuildProgress } from './progress';
import { recoverStaleBuilds } from './recover';
import { runBuild, type BuildOutcome } from './run-build';
import { staleBuildDirs } from './stale';

export interface BuildJobData { projectId: string; runId: string; resumeDir?: string }
export interface AppStopJobData { projectId: string }

/** BullMQ tự gia hạn khóa job trong lúc chạy (lockRenewTime = lockDuration/2) – không cần gia hạn tay. */
const LOCK_MS = 10 * 60 * 1000;
const portOf = (url: string, fallback: number) => { try { return Number(new URL(url).port) || fallback; } catch { return fallback; } };

async function run(cmd: string, args: string[], cwd: string, timeoutMs: number): Promise<number> {
  const p = spawnTracked(cmd, args, { cwd, env: { ...process.env } as Record<string, string> });
  const t = setTimeout(() => { void killTree(p.pid); }, timeoutMs);
  const code = await p.done;
  clearTimeout(t);
  return code;
}

export const checkDocker = async () => (await run('docker', ['info', '--format', '{{.ServerVersion}}'], process.cwd(), 20_000)) === 0;

export function createBuildRunner(db: Db, env: BuildEnvT, repoRoot: string) {
  const appPorts = [portOf(env.BUILD_APP_URL, 3000), portOf(env.BUILD_HEALTH_URL, 4000)];
  /** Web đang chạy do worker này bật (projectId → thư mục build). */
  const apps = new Map<string, { pid: number; dir: string }>();

  const emit = (runId: string) => async (type: string, data: Record<string, unknown>) => {
    await db.insert(runEvents).values({ runId, type, data });
  };

  /** Sự kiện + ghi bước/số task hiện tại vào runs.report để API trả đúng tiến độ giữa chừng. */
  const tracker = (runId: string) => {
    let progress: BuildProgress = { step: 'prepare', tasks: { done: 0, total: 0 } };
    const send = emit(runId);
    return async (type: string, data: Record<string, unknown>) => {
      await send(type, data);
      const next = progressReport(progress, type, data);
      if (next) { progress = next; await db.update(runs).set({ report: progress }).where(eq(runs.id, runId)); }
    };
  };

  /**
   * Giải phóng cổng web khỏi các web do AIPSO bật trước đó – kể cả web còn sót khi worker bị tắt đột ngột
   * (nhận diện theo dòng lệnh nằm trong BUILDS_DIR; tiến trình ngoài thư mục build không bị đụng tới).
   */
  async function freeAppPorts() {
    for (const pid of await ownedPortRoots(appPorts, env.BUILDS_DIR)) await killTree(pid);
  }

  /** Dừng web của 1 dự án: kill cây tiến trình + `docker compose stop` (giữ dữ liệu DB). Chạy được cả sau khi worker khởi động lại. */
  async function stopApp(projectId: string): Promise<void> {
    const a = apps.get(projectId);
    apps.delete(projectId);
    if (a) await killTree(a.pid);
    await freeAppPorts();
    const [last] = await db.select({ outDir: runs.outDir }).from(runs)
      .where(and(eq(runs.projectId, projectId), eq(runs.kind, 'build'))).orderBy(desc(runs.createdAt)).limit(1);
    const dir = a?.dir ?? last?.outDir;
    if (dir && existsSync(dir)) await run('docker', ['compose', 'stop'], dir, 60_000);
  }

  async function stopAllApps() {
    for (const id of [...apps.keys()]) await stopApp(id);
    await freeAppPorts();
  }

  async function recover() {
    const n = await recoverStaleBuilds({
      staleBuildIds: async () => (await db.select({ id: runs.id }).from(runs).where(and(eq(runs.kind, 'build'), inArray(runs.status, ['RUNNING', 'CANCELLING'])))).map((r) => r.id),
      markFailed: async (ids, error) => { await db.update(runs).set({ status: 'FAILED', error, finishedAt: new Date() }).where(inArray(runs.id, ids)); },
    });
    if (n) console.log(`Build Agent: ${n} build dang dở của lần chạy trước → FAILED`);
  }

  async function handle(job: Job<BuildJobData>) {
    const { projectId, runId, resumeDir } = job.data;
    const [r] = await db.select().from(runs).where(eq(runs.id, runId));
    if (!r || r.status !== 'QUEUED') return; // idempotent (R-JOB-1): đã chạy/hủy
    const [gen] = await db.select().from(runs)
      .where(and(eq(runs.projectId, projectId), eq(runs.kind, 'generate'), eq(runs.status, 'DONE')))
      .orderBy(desc(runs.createdAt)).limit(1);
    const started = Date.now();
    await db.update(runs).set({ status: 'RUNNING', error: null }).where(eq(runs.id, runId));
    await db.update(projects).set({ status: 'BUILDING', error: null, updatedAt: new Date() }).where(eq(projects.id, projectId));
    await emit(runId)('status', { status: 'RUNNING' });

    let out: BuildOutcome;
    try {
      if (!gen?.outDir) throw new Error('Chưa có gói hợp lệ để build');
      await stopAllApps(); // cổng cố định → chỉ 1 web chạy tại một thời điểm
      // DB của các gói build trước có thể còn giữ cổng 5432 (vd worker bị tắt đột ngột) → dừng gọn, giữ dữ liệu
      const prev = await db.select({ outDir: runs.outDir }).from(runs).where(eq(runs.kind, 'build')).orderBy(desc(runs.createdAt)).limit(50);
      for (const d of staleBuildDirs(prev, (p) => existsSync(p))) await run('docker', ['compose', 'stop'], d, 60_000);
      out = await runBuild({
        env,
        srcDir: gen.outDir,
        slug: basename(gen.outDir),
        runId,
        projectId,
        repoRoot,
        usingApiKey: env.CLAUDE_USE_API_KEY && Boolean(process.env.ANTHROPIC_API_KEY),
        resumeDir,
      }, {
        emit: tracker(runId),
        isCancelled: async () => (await db.select({ s: runs.status }).from(runs).where(eq(runs.id, runId)))[0]?.s === 'CANCELLING',
        checkDocker,
        ports: [...appPorts, 5432],
      });
    } catch (err) {
      out = { status: 'FAILED', step: 'prepare', error: (err as Error).message, tasks: { done: 0, total: 0 } };
    }

    if (out.status === 'DONE' && out.appPid && out.dir) apps.set(projectId, { pid: out.appPid, dir: out.dir });
    const report = { step: out.step, appUrl: out.appUrl ?? null, acceptance: out.acceptance ?? null, tasks: out.tasks, costUsd: out.claude?.costUsd ?? null, numTurns: out.claude?.numTurns ?? null, sessionId: out.claude?.sessionId ?? null, exitCode: out.exitCode ?? null, warnings: out.warnings ?? [] };
    await db.update(runs).set({ status: out.status, outDir: out.dir ?? null, report, error: out.error ?? null, durationMs: Date.now() - started, finishedAt: new Date() }).where(eq(runs.id, runId));
    const projectStatus = out.status === 'DONE' ? 'BUILT' : out.status === 'CANCELLED' ? 'READY' : 'BUILD_FAILED';
    await db.update(projects).set({ status: projectStatus, error: out.error?.slice(0, 1000) ?? null, updatedAt: new Date() }).where(eq(projects.id, projectId));
    await emit(runId)('status', { status: out.status, step: out.step, error: out.error ?? null, appUrl: out.appUrl ?? null });
    console.log(`[build ${runId}] ${out.status} @${out.step}${out.error ? `: ${out.error}` : ''}`);
  }

  return { recover, handle, stopApp, stopAllApps };
}

export const BUILD_LOCK_MS = LOCK_MS;
export const resolveBuildsDir = (repoRoot: string, dir: string) => resolve(repoRoot, dir);

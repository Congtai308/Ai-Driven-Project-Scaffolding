import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildAgentCommand, readPackPermissions } from './command';
import type { BuildEnvT } from './config';
import { isPortFree, killTree, spawnTracked, waitForHttp } from './proc';
import { createStreamParser } from './stream';
import { countTasks } from './tasks';
import { commitWip, prepareWorkspace } from './workspace';

export type BuildStep = 'prepare' | 'preflight' | 'code' | 'verify' | 'start';

export interface BuildDeps {
  emit(type: string, data: Record<string, unknown>): Promise<void>;
  isCancelled(): Promise<boolean>;
  checkDocker(): Promise<boolean>;
  /** Cổng web sinh ra phải trống trước khi build (FE, BE, DB). */
  ports: number[];
  /** Chu kỳ kiểm tra hủy (ms), mặc định 5000. */
  pollMs?: number;
}

export interface BuildOutcome {
  status: 'DONE' | 'FAILED' | 'CANCELLED';
  step: BuildStep;
  dir?: string;
  error?: string;
  appUrl?: string;
  appPid?: number;
  acceptance?: { passed: number; total: number };
  tasks: { done: number; total: number };
  claude?: { costUsd: number | null; numTurns: number; sessionId: string };
  exitCode?: number;
  /** Cảnh báo không làm hỏng build (vd nghiệm thu không chạy được). */
  warnings?: string[];
}

export interface BuildInput {
  env: BuildEnvT;
  srcDir: string;
  slug: string;
  runId: string;
  projectId: string;
  repoRoot: string;
  usingApiKey: boolean;
  /** Tiếp tục build trong thư mục cũ (không chép lại gói). */
  resumeDir?: string;
}

const APP_WAIT_MS = 180_000;
const firstLine = (s: string) => s.split(/\r?\n/).map((l) => l.trim()).find(Boolean)?.slice(0, 300) ?? '';
const lastLines = (s: string, n = 3) => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(-n).join(' | ').slice(0, 500);

function readTasks(dir: string) {
  try { return countTasks(readFileSync(join(dir, 'docs', 'TASKS.md'), 'utf8')); } catch { return { done: 0, total: 0 }; }
}

/** Chạy 1 lệnh npm trong thư mục build, gom output. */
async function npm(dir: string, env: Record<string, string>, args: string[]) {
  let out = '';
  const p = spawnTracked('npm', args, { cwd: dir, env, onStdout: (s) => { out += s; }, onStderr: (s) => { out += s; } });
  return { code: await p.done, out };
}

/** Build Agent (spec 5.1): chuẩn bị → kiểm tra → code → chấm điểm → chạy web. */
export async function runBuild(o: BuildInput, deps: BuildDeps): Promise<BuildOutcome> {
  let step: BuildStep = 'prepare';
  let tasks = { done: 0, total: 0 };
  const go = async (s: BuildStep) => { step = s; await deps.emit('build-step', { step: s }); };
  const fail = (error: string, extra: Partial<BuildOutcome> = {}): BuildOutcome => ({ status: 'FAILED', step, error, tasks, ...extra });

  /* 1. Chuẩn bị */
  await go('prepare');
  let dir: string;
  try {
    dir = o.resumeDir ?? prepareWorkspace({ srcDir: o.srcDir, buildsDir: o.env.BUILDS_DIR, slug: o.slug, runId: o.runId, repoRoot: o.repoRoot });
  } catch (err) {
    return fail((err as Error).message);
  }
  tasks = readTasks(dir);
  await deps.emit('tasks', tasks);
  const permissions = readPackPermissions(dir);
  const agent = buildAgentCommand(o.env, { usingApiKey: o.usingApiKey, permissions });

  /* 2. Kiểm tra môi trường */
  await go('preflight');
  if (!(await deps.checkDocker())) return fail('Docker chưa chạy – mở Docker Desktop rồi bấm Build lại', { dir });
  const busy: number[] = [];
  for (const port of deps.ports) if (!(await isPortFree(port))) busy.push(port);
  if (busy.length) return fail(`Cổng ${busy.join(', ')} đang bị ứng dụng khác dùng – tắt ứng dụng đó (hoặc bấm Dừng web) rồi Build lại`, { dir });
  const doctor = await npm(dir, agent.env, ['run', 'doctor', '--', '--fix']);
  if (doctor.code !== 0) return fail(`Doctor lỗi: ${lastLines(doctor.out)}`, { dir });

  /* 3. Code (Claude Code không tương tác) */
  await go('code');
  const parser = createStreamParser({ cwd: dir });
  let stderr = '';
  let result: { ok: boolean; costUsd: number | null; numTurns: number; sessionId: string; error?: string } | undefined;
  const queue: Promise<void>[] = [];
  const onEvents = (evs: ReturnType<typeof parser.push>) => {
    for (const e of evs) {
      if (e.type === 'result') { result = e; continue; }
      const { type, ...data } = e;
      queue.push(deps.emit(type, data));
      if (e.type === 'edit' && e.path === 'docs/TASKS.md') {
        tasks = readTasks(dir);
        queue.push(deps.emit('tasks', tasks));
      }
    }
  };
  const proc = spawnTracked(agent.cmd, agent.args, { cwd: dir, env: agent.env, onStdout: (s) => onEvents(parser.push(s)), onStderr: (s) => { stderr += s; } });

  type Stop = 'cancel' | 'timeout';
  let stopped: Stop | undefined;
  const timeoutMs = o.env.BUILD_TIMEOUT_MIN * 60_000;
  const timer = setTimeout(() => { stopped ??= 'timeout'; void killTree(proc.pid); }, timeoutMs);
  const poll = setInterval(() => {
    void deps.isCancelled().then((c) => { if (c && !stopped) { stopped = 'cancel'; void killTree(proc.pid); } });
  }, deps.pollMs ?? 5000);
  const exitCode = await proc.done;
  clearTimeout(timer);
  clearInterval(poll);
  onEvents(parser.end());
  await Promise.all(queue);
  tasks = readTasks(dir);
  await deps.emit('tasks', tasks);
  const claude = result ? { costUsd: result.costUsd, numTurns: result.numTurns, sessionId: result.sessionId } : undefined;

  if (stopped) {
    commitWip(dir);
    if (stopped === 'cancel') return { status: 'CANCELLED', step, dir, tasks, claude, exitCode };
    return fail(`Quá thời gian build (${o.env.BUILD_TIMEOUT_MIN} phút) – việc dở đã lưu, bấm Tiếp tục build`, { dir, claude, exitCode });
  }
  if (exitCode !== 0 || !result?.ok) {
    commitWip(dir);
    return fail(result?.error ?? (firstLine(stderr) || `Agent thoát với mã ${exitCode}`), { dir, claude, exitCode });
  }

  /* 4. Chấm điểm (AIPSO tự chạy nghiệm thu, không tin lời Agent) */
  await go('verify');
  const hasTests = blueprintTestCount(dir) > 0;
  if (hasTests) await npm(dir, agent.env, ['run', 'acceptance']);
  const report = await npm(dir, agent.env, ['run', 'aipco:report', '--', '--checks', '--upload', o.env.API_PUBLIC_URL, '--project', o.projectId]);
  if (report.code !== 0) await deps.emit('log', { message: `Không gửi được báo cáo lên Dashboard: ${lastLines(report.out, 1)}` });
  let acceptance: BuildOutcome['acceptance'];
  try {
    const r = JSON.parse(readFileSync(join(dir, '.aipco', 'build-report.json'), 'utf8')) as { acceptance?: { passed: number; total: number } | null; tasks?: { done: number; total: number } };
    if (r.acceptance && r.acceptance.total > 0) acceptance = { passed: r.acceptance.passed, total: r.acceptance.total };
    if (r.tasks) tasks = { done: r.tasks.done, total: r.tasks.total };
  } catch { /* không có báo cáo */ }
  const warnings: string[] = [];
  if (!acceptance && !hasTests) {
    await deps.emit('log', { message: 'Test Agent đang tắt – bỏ qua nghiệm thu, chỉ chấm lint/typecheck/build/test' });
  } else if (!acceptance) {
    // 0 test chạy = nghiệm thu hỏng (vd globalSetup lỗi) – không được hiểu thành 0/0 "đạt"
    warnings.push('Nghiệm thu không chạy được (0 test) – xem acceptance-report trong thư mục build');
    await deps.emit('log', { message: warnings[0]! });
  }
  await deps.emit('verify', { acceptance: acceptance ?? null, tasks });

  /* 5. Chạy web */
  await go('start');
  const db = await npm(dir, agent.env, ['run', 'db:up']);
  if (db.code !== 0) return fail(`Không bật được database: ${lastLines(db.out)}`, { dir, claude, acceptance, exitCode });
  const app = spawnTracked('npm', ['run', 'dev:all'], { cwd: dir, env: agent.env });
  const up = (await waitForHttp(o.env.BUILD_HEALTH_URL, APP_WAIT_MS)) && (await waitForHttp(o.env.BUILD_APP_URL, APP_WAIT_MS));
  if (!up) {
    await killTree(app.pid);
    return fail('Web không lên sau 3 phút – xem log trong thư mục build', { dir, claude, acceptance, exitCode });
  }
  return { status: 'DONE', step, dir, tasks, acceptance, claude, exitCode, appUrl: o.env.BUILD_APP_URL, appPid: app.pid, ...(warnings.length ? { warnings } : {}) };
}

/** Số test nghiệm thu trong blueprint của gói (0 khi Test Agent đang tắt; không đọc được → coi như có test). */
export function blueprintTestCount(dir: string): number {
  try {
    const bp = JSON.parse(readFileSync(join(dir, 'blueprint.json'), 'utf8')) as { tests?: unknown[] };
    return Array.isArray(bp.tests) ? bp.tests.length : 1;
  } catch {
    return 1;
  }
}

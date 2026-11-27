import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer as createNetServer, type AddressInfo, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BuildEnv } from './config';
import { killTree } from './proc';
import { runBuild, type BuildDeps, type BuildOutcome } from './run-build';

const FIX = join(__dirname, '__fixtures__');
const MINI = join(FIX, 'mini-pack');
const FAKE = `${process.execPath} ${join(FIX, 'fake-agent.mjs')}`;

function asciiTmp(prefix: string) {
  const base = /^[\x20-\x7E]+$/.test(tmpdir()) ? tmpdir() : join(process.cwd(), '..', '..', '.superpowers', 'tmp');
  mkdirSync(base, { recursive: true });
  return mkdtempSync(join(base, prefix));
}

async function freePort(): Promise<number> {
  const s = createNetServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const p = (s.address() as AddressInfo).port;
  await new Promise<void>((r) => s.close(() => r()));
  return p;
}

const cleanup: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const f of cleanup.splice(0)) await f();
  for (const k of ['FAKE_EXIT', 'FAKE_SLEEP_MS', 'FAKE_FE_PORT', 'FAKE_BE_PORT', 'FAKE_ACC_TOTAL']) delete process.env[k];
});

async function setup(extra: Record<string, string> = {}) {
  const fe = await freePort();
  const be = await freePort();
  process.env.FAKE_FE_PORT = String(fe);
  process.env.FAKE_BE_PORT = String(be);
  const env = BuildEnv.parse({
    BUILDS_DIR: asciiTmp('builds-'),
    BUILD_AGENT_CMD: FAKE,
    BUILD_APP_URL: `http://127.0.0.1:${fe}`,
    BUILD_HEALTH_URL: `http://127.0.0.1:${be}/api/health`,
    API_PUBLIC_URL: 'http://127.0.0.1:1',
    ...extra,
  });
  const events: { type: string; data: Record<string, unknown> }[] = [];
  let cancel = false;
  const deps: BuildDeps = {
    emit: async (type, data) => { events.push({ type, data }); },
    isCancelled: async () => cancel,
    checkDocker: async () => true,
    ports: [fe, be],
    pollMs: 100,
  };
  const run = (o: Partial<Parameters<typeof runBuild>[0]> = {}) => runBuild({ env, srcDir: MINI, slug: 'mini', runId: 'abcdef0123456789', projectId: 'p1', repoRoot: asciiTmp('repo-'), usingApiKey: false, ...o }, deps)
    .then((r: BuildOutcome) => { if (r.appPid) cleanup.push(() => killTree(r.appPid!)); return r; });
  return { env, deps, events, run, fe, be, setCancel: () => { cancel = true; } };
}

const steps = (evs: { type: string; data: Record<string, unknown> }[]) => evs.filter((e) => e.type === 'build-step').map((e) => e.data.step);

describe('runBuild', () => {
  it('happy path – chạy đủ 5 bước, web lên, có số liệu', async () => {
    const t = await setup();
    const r = await t.run();
    expect(r.status).toBe('DONE');
    expect(r.tasks).toEqual({ done: 3, total: 3 });
    expect(r.acceptance).toEqual({ passed: 5, total: 5 });
    expect(r.appUrl).toBe(`http://127.0.0.1:${t.fe}`);
    expect(r.claude?.numTurns).toBe(7);
    expect(steps(t.events)).toEqual(['prepare', 'preflight', 'code', 'verify', 'start']);
    expect(t.events.filter((e) => e.type === 'agent-start').map((e) => e.data.agent)).toEqual(['backend-dev', 'frontend-dev']);
    expect(t.events.some((e) => e.type === 'tasks' && e.data.done === 3)).toBe(true);
  }, 60_000);

  it('nghiệm thu không chạy được (0 test) → acceptance rỗng + cảnh báo, không báo 0/0', async () => {
    const t = await setup();
    process.env.FAKE_ACC_TOTAL = '0';
    const r = await t.run();
    expect(r.status).toBe('DONE');
    expect(r.acceptance).toBeUndefined();
    expect(r.warnings).toContain('Nghiệm thu không chạy được (0 test) – xem acceptance-report trong thư mục build');
    expect(t.events.some((e) => e.type === 'log' && String(e.data.message).startsWith('Nghiệm thu không chạy được'))).toBe(true);
  }, 60_000);

  it('agent exits non-zero → FAILED at step code', async () => {
    const t = await setup();
    process.env.FAKE_EXIT = '1';
    const r = await t.run();
    expect(r.status).toBe('FAILED');
    expect(r.step).toBe('code');
    expect(r.error).toContain('Invalid API key');
  }, 30_000);

  it('docker down → FAILED preflight', async () => {
    const t = await setup();
    t.deps.checkDocker = async () => false;
    const r = await t.run();
    expect(r).toMatchObject({ status: 'FAILED', step: 'preflight' });
    expect(r.error).toContain('Docker chưa chạy');
  }, 30_000);

  it('port busy by foreign process → FAILED preflight, foreign process alive', async () => {
    const t = await setup();
    const foreign: Server = createNetServer();
    await new Promise<void>((r) => foreign.listen(t.be, '0.0.0.0', r));
    cleanup.push(() => new Promise<void>((r) => foreign.close(() => r())));
    const r = await t.run();
    expect(r).toMatchObject({ status: 'FAILED', step: 'preflight' });
    expect(r.error).toContain(String(t.be));
    expect(foreign.listening).toBe(true);
  }, 30_000);

  it('cancel during code → CANCELLED, việc dở được commit wip', async () => {
    const t = await setup();
    process.env.FAKE_SLEEP_MS = '20000';
    setTimeout(t.setCancel, 2500);
    const started = Date.now();
    const r = await t.run();
    expect(r.status).toBe('CANCELLED');
    expect(Date.now() - started).toBeLessThan(15_000);
    const dir = r.dir!;
    expect(execFileSync('git', ['log', '-1', '--pretty=%s'], { cwd: dir, encoding: 'utf8' }).trim()).toBe('wip: dừng giữa chừng');
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }).trim()).toBe('');
    expect(existsSync(join(dir, 'backend-done.txt'))).toBe(true);
  }, 30_000);

  it('timeout → FAILED "Quá thời gian build"', async () => {
    const t = await setup({ BUILD_TIMEOUT_MIN: '0.05' });
    process.env.FAKE_SLEEP_MS = '20000';
    const r = await t.run();
    expect(r).toMatchObject({ status: 'FAILED', step: 'code' });
    expect(r.error).toContain('Quá thời gian build');
  }, 30_000);

  it('resume reuses workspace – không chép lại gói, giữ commit cũ', async () => {
    const t = await setup();
    process.env.FAKE_SLEEP_MS = '20000';
    setTimeout(t.setCancel, 2500);
    const first = await t.run();
    expect(first.status).toBe('CANCELLED');
    delete process.env.FAKE_SLEEP_MS;
    const t2 = await setup();
    const r = await t2.run({ resumeDir: first.dir! });
    expect(r.status).toBe('DONE');
    expect(r.dir).toBe(first.dir);
    const log = execFileSync('git', ['log', '--pretty=%s'], { cwd: r.dir!, encoding: 'utf8' });
    expect(log).toContain('wip: dừng giữa chừng');
    expect(readFileSync(join(r.dir!, 'docs', 'TASKS.md'), 'utf8')).not.toContain('- [ ]');
  }, 60_000);
});

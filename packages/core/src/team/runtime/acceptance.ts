import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { AcceptanceResult } from '@aipco/contracts';
import type { Shell } from './shell';

/** Thời gian tối đa một lần chạy test nghiệm thu (bật web, reset DB, chạy cả bộ). */
export const ACCEPTANCE_MS = 25 * 60_000;
const REPORT = 'acceptance-report/results.json';
const SPEC = /\.spec\.ts$/;
const TEST_ID = /^(AT-(?:R\d{2}|SEC)-\d{2})\b/;

/** Khung có test nghiệm thu chưa (Agent Test đã ghi spec vào acceptance/api|e2e|security). */
export function hasAcceptanceSpecs(dir: string): boolean {
  return ['api', 'e2e', 'security'].some((d) => existsSync(join(dir, 'acceptance', d)) && readdirSync(join(dir, 'acceptance', d)).some((f) => SPEC.test(f)));
}

/** Biểu thức --grep chọn test của các requirement (tag @R05); [] = không có test nào cho phần này. */
export function grepFor(scopes: string[]): string | null {
  return scopes.length ? `@(${scopes.join('|')})\\b` : null;
}

// Mã màu ANSI trong lỗi của Playwright (ký tự ESC là cố ý).
// eslint-disable-next-line no-control-regex
const stripAnsi = (s: string) => s.replace(/\u001b\[[0-9;]*m/g, '');

interface PwSpec { title: string; ok: boolean; tests?: { results?: { status?: string; error?: { message?: string }; errors?: { message?: string }[] }[] }[] }
interface PwSuite { specs?: PwSpec[]; suites?: PwSuite[] }

/** Đọc báo cáo JSON của Playwright: tổng, đạt, test trượt (id, tiêu đề, lỗi rút gọn). */
export function parseAcceptanceReport(json: string): Omit<AcceptanceResult, 'ok' | 'ms'> | null {
  let r: { suites?: PwSuite[]; errors?: { message?: string }[] };
  try {
    r = JSON.parse(json) as typeof r;
  } catch {
    return null;
  }
  const specs: PwSpec[] = [];
  const walk = (s: PwSuite) => {
    specs.push(...(s.specs ?? []));
    for (const c of s.suites ?? []) walk(c);
  };
  for (const s of r.suites ?? []) walk(s);
  const failed = specs
    .filter((s) => !s.ok)
    .map((s) => {
      const last = s.tests?.[0]?.results?.at(-1);
      const msg = stripAnsi(last?.error?.message ?? last?.errors?.[0]?.message ?? `trạng thái ${last?.status ?? 'không rõ'}`);
      return { id: TEST_ID.exec(s.title)?.[1] ?? s.title.slice(0, 40), title: s.title, error: msg.split('\n').slice(0, 12).join('\n').slice(0, 1200) };
    });
  const setup = (r.errors ?? []).map((e) => stripAnsi(e.message ?? '')).filter(Boolean);
  return { total: specs.length, passed: specs.length - failed.length, failed, ...(setup.length ? { setupError: setup.join('\n').slice(0, 1500) } : {}) };
}

/**
 * Chạy test nghiệm thu trong khung (S2-83): bật DB, `npx playwright test` (playwright.config tự bật backend + frontend,
 * global-setup kiểm .lock và reset DB về seed). grep chọn test của module; null = cả bộ. Trình duyệt: Edge/Chrome có sẵn
 * qua channel, không có thì chromium của Playwright.
 */
export async function runAcceptance(dir: string, shell: Shell, o: { grep: string | null; channel?: string | null; logDir: string; signal?: AbortSignal; rerunFailed?: boolean }): Promise<AcceptanceResult> {
  const t0 = Date.now();
  const first = await runOnce(dir, shell, o, t0);
  if (!o.rerunFailed || first.ok || first.setupError || !first.failed.length || first.failed.length > rerunLimit(first.total)) return first;
  // Chạy lại một lần (S2-93): cả file của các requirement có test trượt (test sau dựa vào dữ liệu test trước, chạy riêng sẽ sai).
  const scopes = [...new Set(first.failed.map((f) => /^AT-(R\d{2}|SEC)-/.exec(f.id)?.[1]).filter((x): x is string => !!x))];
  if (!scopes.length) return first;
  // DB vừa bật ở lần đầu: không bật lại.
  const again = await runOnce(dir, shell, { ...o, grep: grepFor(scopes) }, t0, false);
  if (again.setupError) return { ...first, ms: again.ms };
  const stillFailed = first.failed.filter((f) => again.failed.some((g) => g.id === f.id)).map((f) => again.failed.find((g) => g.id === f.id)!);
  const newly = again.failed.filter((g) => !first.failed.some((f) => f.id === g.id));
  const failed = [...stillFailed, ...newly];
  const flaky = first.failed.filter((f) => !again.failed.some((g) => g.id === f.id)).map((f) => f.id);
  return { ok: !failed.length, total: first.total, passed: first.total - failed.length, failed, ms: again.ms, flaky };
}

/** Chỉ chạy lại khi ít test trượt (≤ 3 hoặc ≤ 20% tổng): trượt nhiều thì gần như chắc là lỗi thật, chạy lại chỉ tốn thời gian. */
const rerunLimit = (total: number) => Math.max(3, Math.floor(total * 0.2));

async function runOnce(dir: string, shell: Shell, o: { grep: string | null; channel?: string | null; logDir: string; signal?: AbortSignal }, t0: number, dbUp = true): Promise<AcceptanceResult> {
  rmSync(join(dir, REPORT), { force: true });
  const db = !dbUp ? { code: 0, tail: '' } : await shell.run('npm', ['run', 'db:up'], { cwd: dir, timeoutMs: 3 * 60_000, logFile: join(o.logDir, 'acceptance-db.log'), signal: o.signal });
  if (db.code !== 0) return { ok: false, total: 0, passed: 0, failed: [], ms: Date.now() - t0, setupError: `Không bật được PostgreSQL (npm run db:up):\n${db.tail.split('\n').slice(-15).join('\n')}` };
  const args = ['playwright', 'test', ...(o.grep ? ['--grep', o.grep] : [])];
  const r = await shell.run('npx', args, { cwd: dir, timeoutMs: ACCEPTANCE_MS, logFile: join(o.logDir, 'acceptance.log'), signal: o.signal, ...(o.channel ? { env: { AIPSO_PW_CHANNEL: o.channel } } : {}) });
  const ms = Date.now() - t0;
  if (/No tests found/i.test(r.tail)) return { ok: true, total: 0, passed: 0, failed: [], ms };
  const parsed = existsSync(join(dir, REPORT)) ? parseAcceptanceReport(readFileSync(join(dir, REPORT), 'utf8')) : null;
  if (!parsed) return { ok: false, total: 0, passed: 0, failed: [], ms, setupError: `Playwright không ra báo cáo (mã ${r.code}${r.timedOut ? ', quá thời gian' : ''}):\n${r.tail.split('\n').slice(-30).join('\n')}` };
  return { ok: r.code === 0 && !parsed.failed.length && !parsed.setupError, ...parsed, ms };
}

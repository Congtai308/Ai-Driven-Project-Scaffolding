import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LlmCallRecord, RunFile, RunLogEntry, STORE_PATHS, TeamEvent } from '@aipco/contracts';
import type { z } from 'zod';

/** Dữ liệu thô của một lần chạy đọc từ .aipso/runs/<id>/. */
export interface RunData {
  id: string;
  run: RunFile | null;
  events: TeamEvent[];
  calls: LlmCallRecord[];
  log: RunLogEntry[];
  /** Dòng không đọc được (file bị cắt khi tắt ngang, sai cấu trúc). */
  badLines: number;
}

export interface Finding {
  level: 'error' | 'warn' | 'info';
  /** Mã cố định để đếm và so giữa các lần chạy. */
  code: string;
  message: string;
  /** Việc nên làm tiếp. */
  hint?: string;
}

export interface TaskStat {
  id: string;
  state: 'xong' | 'bo-qua' | 'dang-do' | 'loi';
  attempts: number;
  /** Tổng thời gian các lần thử (không tính lúc chờ). */
  ms: number;
  calls: number;
  cacheHits: number;
  tokensIn: number;
  tokensOut: number;
  /** Token của các lần thử trượt cổng: phần tiết kiệm được nếu làm đúng ngay lần đầu. */
  wasted: number;
  reasons: string[];
}

export interface RunReport {
  id: string;
  status: string;
  pause: string | null;
  startedAt: string | null;
  durationMs: number;
  tokensIn: number;
  tokensOut: number;
  wasted: number;
  calls: number;
  cacheHits: number;
  aiErrors: number;
  sessions: number;
  tickets: { opened: number; closed: number };
  gates: Record<string, boolean>;
  tasks: TaskStat[];
  findings: Finding[];
}

/** Việc lâu hơn mức này được nêu trong báo cáo. */
export const SLOW_TASK_MS = 10 * 60_000;

export function readRun(aipsoDir: string, id: string): RunData {
  let badLines = 0;
  const text = (rel: string) => (existsSync(join(aipsoDir, rel)) ? readFileSync(join(aipsoDir, rel), 'utf8') : '');
  const lines = <T>(rel: string, schema: z.ZodType<T>): T[] =>
    text(rel).split('\n').filter((l) => l.trim()).flatMap((l) => {
      try {
        const r = schema.safeParse(JSON.parse(l));
        if (r.success) return [r.data];
      } catch { /* dòng cụt */ }
      badLines++;
      return [];
    });
  let run: RunFile | null = null;
  try {
    run = RunFile.parse(JSON.parse(text(STORE_PATHS.run(id))));
  } catch { /* thiếu hoặc hỏng: báo ở findings */ }
  const events = lines(STORE_PATHS.events(id), TeamEvent);
  const calls = lines(STORE_PATHS.calls(id), LlmCallRecord);
  const log = lines(STORE_PATHS.log(id), RunLogEntry);
  return { id, run, events, calls, log, badLines };
}

const short = (s: string, n = 220) => (s.length > n ? `${s.slice(0, n)}…` : s).replace(/\s*\n\s*/g, ' ');
export const fmtMs = (ms: number) => (ms >= 60_000 ? `${Math.floor(ms / 60_000)} phút ${Math.round((ms % 60_000) / 1000)} giây` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} giây`);
const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Phân tích một lần chạy: thời gian, token, lần làm lại từng việc và các dấu hiệu lỗi. Hàm thuần. */
export function analyzeRun(d: RunData): RunReport {
  const tasks = new Map<string, TaskStat & { from: number; cur: number }>();
  const task = (id: string) => {
    let t = tasks.get(id);
    if (!t) tasks.set(id, (t = { id, state: 'dang-do', attempts: 0, ms: 0, calls: 0, cacheHits: 0, tokensIn: 0, tokensOut: 0, wasted: 0, reasons: [], from: 0, cur: 0 }));
    return t;
  };
  const gates: Record<string, boolean> = {};
  const findings: Finding[] = [];
  const add = (level: Finding['level'], code: string, message: string, hint?: string) => findings.push({ level, code, message, ...(hint ? { hint } : {}) });
  let waits = 0;
  let waitMs = 0;
  let opened = 0;
  let closed = 0;
  const stopClock = (t: { from: number; ms: number }, at: number) => {
    if (t.from) t.ms += Math.max(0, at - t.from);
    t.from = 0;
  };
  for (const e of d.events) {
    const at = Date.parse(e.at);
    if (e.kind === 'task.start') {
      const t = task(e.taskId);
      stopClock(t, at);
      Object.assign(t, { state: 'dang-do', attempts: t.attempts + 1, from: at, cur: 0 });
    } else if (e.kind === 'task.skip') task(e.taskId).state = 'bo-qua';
    else if (e.kind === 'task.done') {
      const t = task(e.taskId);
      stopClock(t, at);
      t.state = 'xong';
    } else if (e.kind === 'task.fail') {
      const t = task(e.taskId);
      stopClock(t, at);
      t.state = 'loi';
      add('error', 'viec-loi', `Việc ${e.taskId} lỗi, cả lần chạy dừng: ${short(e.reason)}`, 'Lỗi trong mã AIPSO hoặc khi ghi .aipso/. Gửi kèm log.jsonl khi báo lỗi.');
    } else if (e.kind === 'call') {
      const t = task(e.taskId);
      t.calls++;
      if (e.cacheHit) t.cacheHits++;
      t.tokensIn += e.tokensIn;
      t.tokensOut += e.tokensOut;
      t.cur += e.tokensIn + e.tokensOut;
    } else if (e.kind === 'gate') {
      if (e.gateId) gates[e.gateId] = e.passed;
      const t = task(e.taskId);
      if (!e.passed && t.from) {
        stopClock(t, at);
        t.wasted += t.cur;
        t.cur = 0;
        t.reasons.push(short(e.problems.join('; ')));
      }
    } else if (e.kind === 'ratelimit') {
      stopClock(task(e.taskId), at);
      waits++;
      waitMs += e.waitMs;
    } else if (e.kind === 'await' || e.kind === 'pause' || e.kind === 'run.end') {
      if (e.kind === 'await') stopClock(task(e.taskId), at);
      else for (const t of tasks.values()) stopClock(t, at);
    } else if (e.kind === 'ticket.open') opened++;
    else if (e.kind === 'ticket.close') closed++;
  }
  const list = [...tasks.values()].map(({ from: _f, cur: _c, ...t }) => t);

  const started = d.run?.startedAt ?? d.events[0]?.at ?? null;
  const ended = d.run?.finishedAt ?? d.events.at(-1)?.at ?? d.log.at(-1)?.at ?? started;
  const status = d.run?.status ?? 'khong-ro';
  if (!d.run) add('error', 'thieu-run-json', 'run.json thiếu hoặc sai cấu trúc.');
  if (status === 'running') add('error', 'chay-dang-do', 'Lần chạy chưa kết thúc: đang chạy, hoặc bộ chạy đã chết giữa chừng.', 'Không còn chạy thì bấm Chạy tiếp; AIPSO làm tiếp từ việc đã xong.');
  if (status === 'failed') add('error', 'chay-loi', `Lần chạy lỗi${d.run?.pauseDetail ? `: ${short(d.run.pauseDetail, 400)}` : '.'}`);
  if (d.run?.pauseReason && status === 'paused') {
    const own = d.run.pauseReason === 'user' || d.run.pauseReason === 'review';
    add(own ? 'info' : 'warn', `dung-${d.run.pauseReason}`, `Tạm dừng (${d.run.pauseReason}${d.run.pauseScreen ? `, ${d.run.pauseScreen}` : ''})${d.run.pauseDetail ? `: ${short(d.run.pauseDetail, 400)}` : '.'}`);
  }
  for (const t of list) {
    if (t.reasons.length) {
      const same = t.reasons.length > 1 && new Set(t.reasons).size === 1;
      add(same || t.reasons.length > 2 ? 'warn' : 'info', same ? 'lap-cung-loi' : 'lam-lai', `${t.id} trượt ${t.reasons.length} lần${same ? ' cùng một lỗi' : ''}: ${t.reasons.at(-1)}`, same ? 'Lỗi không đổi sau khi làm lại: xem đặc tả đầu vào của việc này hoặc cổng kiểm.' : undefined);
    }
    if (t.ms > SLOW_TASK_MS) add('info', 'viec-lau', `${t.id} mất ${fmtMs(t.ms)}.`);
  }
  if (waits) add('warn', 'gioi-han-tan-suat', `Gặp 429 hoặc máy chủ quá tải ${waits} lần, chờ tổng ${fmtMs(waitMs)}.`, 'Giảm số worker, hoặc chạy vào lúc khác.');
  for (const [k, v] of Object.entries(gates)) if (!v) add('error', 'cong-truot', `Cổng ${k} chưa đạt ở lần kiểm cuối.`);

  // Gộp dòng nhật ký giống nhau để một lỗi lặp nhiều lần chỉ ra một dòng.
  const groups = new Map<string, { e: RunLogEntry; n: number }>();
  for (const e of d.log) {
    if (e.level === 'info') continue;
    const k = `${e.source}|${e.event}|${e.message}`;
    const g = groups.get(k);
    if (g) g.n++;
    else groups.set(k, { e, n: 1 });
  }
  for (const { e, n } of groups.values()) add(e.level === 'error' ? 'error' : 'warn', `${e.source}.${e.event}`, `${n > 1 ? `${n} lần: ` : ''}${e.taskId ? `[${e.taskId}] ` : ''}${short(e.message, 400)}`);
  if (d.badLines) add('warn', 'nhat-ky-hong', `${d.badLines} dòng nhật ký không đọc được.`);

  const tokensIn = d.run?.tokensIn ?? 0;
  const tokensOut = d.run?.tokensOut ?? 0;
  const seenIn = list.reduce((n, t) => n + t.tokensIn + t.tokensOut, 0);
  if (d.events.length && status !== 'running' && seenIn !== tokensIn + tokensOut) add('warn', 'lech-token', `run.json ghi ${num(tokensIn + tokensOut)} token nhưng sự kiện cộng lại ${num(seenIn)}.`);
  const rank = { error: 0, warn: 1, info: 2 };
  return {
    id: d.id, status, pause: d.run?.pauseReason ?? null, startedAt: started,
    durationMs: started && ended ? Math.max(0, Date.parse(ended) - Date.parse(started)) : 0,
    tokensIn, tokensOut, wasted: list.reduce((n, t) => n + t.wasted, 0),
    calls: d.calls.length, cacheHits: d.calls.filter((c) => c.cacheHit).length,
    aiErrors: d.log.filter((e) => e.source === 'ai').length,
    sessions: d.log.filter((e) => e.source === 'claude-code').length,
    tickets: { opened, closed }, gates, tasks: list,
    findings: findings.sort((a, b) => rank[a.level] - rank[b.level]),
  };
}

const ICON = { error: 'LỖI', warn: 'CẢNH BÁO', info: 'Ghi chú' } as const;
const cell = (s: string) => s.replace(/\|/g, '\\|');

export function renderRunReport(r: RunReport): string {
  const ran = r.tasks.filter((t) => t.state !== 'bo-qua');
  const skipped = r.tasks.length - ran.length;
  return [
    `# Nhật ký đo lần chạy ${r.id}`,
    '',
    `Trạng thái: **${r.status}**${r.pause ? ` (${r.pause})` : ''} · ${fmtMs(r.durationMs)} · ${num(r.tokensIn)} token vào, ${num(r.tokensOut)} token ra`,
    '',
    `Lời gọi AI: ${r.calls} (${r.cacheHits} trúng cache, ${r.aiErrors} lỗi hoặc bị cắt) · phiên Claude Code: ${r.sessions} · token của lần thử trượt: ${num(r.wasted)} · phiếu: ${r.tickets.opened} mở, ${r.tickets.closed} đóng`,
    ...(Object.keys(r.gates).length ? ['', `Cổng: ${Object.entries(r.gates).map(([k, v]) => `${k} ${v ? 'đạt' : 'CHƯA ĐẠT'}`).join(' · ')}`] : []),
    '',
    '## Phát hiện',
    '',
    ...(r.findings.length ? r.findings.map((f) => `- **${ICON[f.level]}** \`${f.code}\` ${f.message}${f.hint ? ` → ${f.hint}` : ''}`) : ['Không có lỗi hay dấu hiệu bất thường.']),
    '',
    '## Từng việc',
    '',
    ...(ran.length
      ? ['| Việc | Kết quả | Lần thử | Thời gian | Lời gọi (cache) | Token vào | Token ra | Token lần trượt |', '|---|---|---|---|---|---|---|---|',
        ...[...ran].sort((a, b) => b.ms - a.ms).map((t) => `| ${cell(t.id)} | ${t.state} | ${t.attempts} | ${fmtMs(t.ms)} | ${t.calls} (${t.cacheHits}) | ${num(t.tokensIn)} | ${num(t.tokensOut)} | ${num(t.wasted)} |`)]
      : ['Không có việc nào chạy.']),
    ...(skipped ? ['', `${skipped} việc đã có kết quả từ trước nên bỏ qua.`] : []),
    '',
  ].join('\n');
}

export interface PartResult { part: string; rounds: number; passed: boolean; tests: { passed: number; total: number } | null }
export interface ProjectRunReport { runs: RunReport[]; parts: PartResult[]; findings: Finding[] }

/** Cả dự án: mọi lần chạy, kết quả từng phần build, lý do dừng lặp lại nhiều lần liền. */
export function analyzeProject(aipsoDir: string): ProjectRunReport {
  const dirs = (rel: string) => (existsSync(join(aipsoDir, rel)) ? readdirSync(join(aipsoDir, rel), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : []);
  const data = dirs('runs').map((id) => readRun(aipsoDir, id));
  const runs = data.map(analyzeRun);
  const parts = dirs('modules').flatMap((m): PartResult[] => {
    try {
      const x = (JSON.parse(readFileSync(join(aipsoDir, STORE_PATHS.module(m)), 'utf8')) as { data: { rounds: number; g4: { passed: boolean; acceptance?: { passed: number; total: number } } } }).data;
      return [{ part: m, rounds: x.rounds, passed: x.g4.passed, tests: x.g4.acceptance ? { passed: x.g4.acceptance.passed, total: x.g4.acceptance.total } : null }];
    } catch {
      return [];
    }
  });
  const findings: Finding[] = [];
  // Cùng một lý do dừng nhiều lần liền: người dùng bấm Chạy tiếp mà không khỏi (như L-19, L-26).
  let n = 1;
  const why = (d: RunData | undefined) => (d?.run?.status === 'paused' && d.run.pauseReason !== 'user' ? (d.run.pauseDetail ?? d.events.flatMap((e) => (e.kind === 'pause' && e.detail ? [e.detail] : [])).at(-1) ?? null) : null);
  data.forEach((d, i) => {
    const cur = why(d);
    if (cur && cur === why(data[i + 1])) n++;
    else {
      if (cur && n >= 3) findings.push({ level: 'error', code: 'dung-lap-lai', message: `${n} lần chạy liền dừng cùng một lý do: ${short(cur)}`, hint: 'Bấm Chạy tiếp không giải quyết được: xử lý đúng nguyên nhân trong lời nhắn trước.' });
      n = 1;
    }
  });
  for (const p of parts) if (!p.passed) findings.push({ level: 'error', code: 'phan-chua-dat', message: `Phần ${p.part} chưa đạt G4.` });
  return { runs, parts, findings };
}

export function renderProjectRunReport(p: ProjectRunReport): string {
  const sum = (f: (r: RunReport) => number) => p.runs.reduce((n, r) => n + f(r), 0);
  return [
    '# Nhật ký đo cả dự án',
    '',
    `${p.runs.length} lần chạy · ${fmtMs(sum((r) => r.durationMs))} · ${num(sum((r) => r.tokensIn))} token vào, ${num(sum((r) => r.tokensOut))} token ra · ${num(sum((r) => r.wasted))} token của lần thử trượt`,
    '',
    ...p.findings.map((f) => `- **${ICON[f.level]}** \`${f.code}\` ${f.message}${f.hint ? ` → ${f.hint}` : ''}`),
    ...(p.findings.length ? [''] : []),
    '| Lần chạy | Trạng thái | Thời gian | Token vào | Token ra | Lỗi | Cảnh báo |',
    '|---|---|---|---|---|---|---|',
    ...p.runs.map((r) => `| ${r.id} | ${r.status}${r.pause ? ` (${r.pause})` : ''} | ${fmtMs(r.durationMs)} | ${num(r.tokensIn)} | ${num(r.tokensOut)} | ${r.findings.filter((f) => f.level === 'error').length} | ${r.findings.filter((f) => f.level === 'warn').length} |`),
    ...(p.parts.length ? ['', '| Phần build | G4 | Vòng sửa | Test nghiệm thu |', '|---|---|---|---|', ...p.parts.map((x) => `| ${x.part} | ${x.passed ? 'đạt' : 'chưa đạt'} | ${x.rounds} | ${x.tests ? `${x.tests.passed}/${x.tests.total}` : 'không chạy'} |`)] : []),
    '',
  ].join('\n');
}

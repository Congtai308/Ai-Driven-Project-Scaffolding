import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { redact, type RunLogEntry } from '@aipco/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CodeAgentResult } from './runtime/code-agent';
import { fakeShell } from './runtime/fake-shell';
import { loggedCodeAgent, loggedShell } from './runtime/logged';
import { analyzeProject, analyzeRun, readRun, renderProjectRunReport, renderRunReport } from './run-report';

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'nhat ky đo ')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

const at = (s: number) => new Date(Date.UTC(2026, 11, 23) + s * 1000).toISOString();
const jsonl = (xs: unknown[]) => xs.map((x) => JSON.stringify(x)).join('\n') + '\n';
let seq = 0;
const ev = (s: number, kind: string, o: object = {}) => ({ seq: ++seq, at: at(s), runId: 'r', kind, ...o });
function put(id: string, run: object | null, events: unknown[] = [], log: unknown[] = [], tail = '') {
  const d = join(root, 'runs', id);
  mkdirSync(d, { recursive: true });
  if (run) writeFileSync(join(d, 'run.json'), JSON.stringify({ id, startedAt: at(0), finishedAt: at(100), status: 'done', fromStep: 'analyze', tokensIn: 0, tokensOut: 0, ...run }));
  writeFileSync(join(d, 'events.jsonl'), jsonl(events) + tail);
  if (log.length) writeFileSync(join(d, 'log.jsonl'), jsonl(log));
}
const start = (s: number, id: string, attempt = 1) => ev(s, 'task.start', { taskId: id, agent: 'spec', step: 'analyze', attempt, level: 'normal' });
const call = (s: number, id: string, tin: number, tout: number) => ev(s, 'call', { taskId: id, tokensIn: tin, tokensOut: tout, cacheHit: false });
const gate = (s: number, id: string, passed: boolean, problems: string[] = [], gateId: string | null = null) => ev(s, 'gate', { taskId: id, gateId, passed, problems });
const done = (s: number, id: string) => ev(s, 'task.done', { taskId: id, durationMs: 1, hash: 'a'.repeat(64) });
const codes = (r: { findings: { code: string }[] }) => r.findings.map((f) => f.code);

describe('phân tích một lần chạy (S2-97)', () => {
  it('đếm lần thử, thời gian, token lần trượt; lần chạy sạch không có lỗi hay cảnh báo', () => {
    put('a', { tokensIn: 30, tokensOut: 12 }, [start(0, 'spec'), call(5, 'spec', 10, 5), gate(10, 'spec', false, ['thiếu R02']), start(10, 'spec', 2), call(20, 'spec', 20, 7), gate(30, 'spec', true, [], 'G1'), done(30, 'spec')]);
    const r = analyzeRun(readRun(root, 'a'));
    expect(r.tasks).toEqual([expect.objectContaining({ id: 'spec', state: 'xong', attempts: 2, ms: 30_000, tokensIn: 30, tokensOut: 12, wasted: 15, reasons: ['thiếu R02'] })]);
    expect(r).toMatchObject({ durationMs: 100_000, wasted: 15, gates: { G1: true } });
    expect(r.findings.filter((f) => f.level !== 'info')).toEqual([]);
  });

  it('nêu đúng dấu hiệu: lặp cùng lỗi, cổng trượt, 429, đang dở, lệch token, dòng hỏng', () => {
    put('a', { status: 'running', finishedAt: null }, [start(0, 'g3'), gate(5, 'g3', false, ['lint lỗi'], 'G3'), start(5, 'g3', 2), gate(9, 'g3', false, ['lint lỗi'], 'G3'), ev(9, 'ratelimit', { taskId: 'g3', waitMs: 60_000 })], [], '{"kind":"task.do');
    expect(codes(analyzeRun(readRun(root, 'a')))).toEqual(expect.arrayContaining(['chay-dang-do', 'cong-truot', 'lap-cung-loi', 'gioi-han-tan-suat', 'nhat-ky-hong']));
    put('b', { tokensIn: 5 }, [start(0, 'x'), call(1, 'x', 50, 1), done(2, 'x')]);
    expect(codes(analyzeRun(readRun(root, 'b')))).toContain('lech-token');
  });

  it('thời gian chờ người dùng duyệt không tính vào việc', () => {
    put('a', {}, [start(0, 'approve'), ev(1, 'await', { taskId: 'approve', screen: 'M2', detail: 'chờ' }), ev(90, 'run.end', { status: 'paused', tokensIn: 0, tokensOut: 0, durationMs: 1 })]);
    expect(analyzeRun(readRun(root, 'a')).tasks[0]!.ms).toBe(1000);
  });

  it('dòng nhật ký lỗi giống nhau gộp thành một phát hiện; báo cáo markdown có đủ mục', () => {
    const e = { at: at(1), level: 'error', source: 'ai', event: 'call.error', message: 'hết giờ', taskId: 'spec' };
    put('a', {}, [start(0, 'spec'), done(2, 'spec')], [e, e, e]);
    const r = analyzeRun(readRun(root, 'a'));
    expect(r.findings).toEqual([{ level: 'error', code: 'ai.call.error', message: '3 lần: [spec] hết giờ' }]);
    const md = renderRunReport(r);
    expect(md).toContain('## Phát hiện');
    expect(md).toMatch(/\| spec \| xong \| 1 \| 2\.0 giây/);
  });

  it('cả dự án: ba lần liền dừng cùng lý do thì nêu lỗi dừng lặp lại; chưa có dữ liệu thì không lỗi', () => {
    for (const id of ['1', '2', '3']) put(id, { status: 'paused', pauseReason: 'env', pauseDetail: 'Cổng 4000 đang bận.' });
    const p = analyzeProject(root);
    expect(codes(p)).toEqual(['dung-lap-lai']);
    expect(renderProjectRunReport(p)).toContain('3 lần chạy liền');
    expect(analyzeProject(join(root, 'khong-co')).runs).toEqual([]);
  });
});

describe('ghi nhật ký phiên Claude Code và lệnh', () => {
  const res: CodeAgentResult = { code: 0, text: 'xong', sessionId: 's', tokensIn: 9, tokensOut: 3, cacheReadTokens: 4, limited: false, limitKind: null, resumeAt: null, unavailable: null };
  const opts = { cwd: 'D:/x', prompt: 'NOI-DUNG-PROMPT', allow: [], deny: [], timeoutMs: 1, label: 'orders T05' };

  it('một dòng mỗi phiên: token, công cụ; không có nội dung prompt; hết giờ là lỗi', async () => {
    const log: Omit<RunLogEntry, 'at'>[] = [];
    const seen: string[] = [];
    const agent = loggedCodeAgent({ run: async (o) => { o.onProgress?.({ tokensIn: 1, tokensOut: 1, tool: 'Edit' }); o.onProgress?.({ tokensIn: 1, tokensOut: 1, tool: 'Edit' }); return res; } }, (e) => log.push(e));
    expect(await agent.run({ ...opts, onProgress: (p) => seen.push(p.tool!) })).toBe(res);
    expect(seen).toEqual(['Edit', 'Edit']);
    expect(log).toMatchObject([{ level: 'info', event: 'session', message: 'orders T05: xong', data: { congCu: 'Edit×2', tokenVao: 9 } }]);
    expect(JSON.stringify(log)).not.toContain('NOI-DUNG-PROMPT');
    await loggedCodeAgent({ run: async () => ({ ...res, code: 1, text: 'Quá thời gian 3600 giây' }) }, (e) => log.push(e)).run(opts);
    expect(log[1]).toMatchObject({ level: 'error', data: { ketThuc: 'het-gio' } });
  });

  it('lệnh lỗi kèm dòng cuối, đã che bí mật; lệnh khác của shell giữ nguyên', async () => {
    const log: Omit<RunLogEntry, 'at'>[] = [];
    const sh = loggedShell(fakeShell({ results: { 'npm run lint': { code: 1, tail: 'DATABASE_URL=postgresql://app:matkhau123@localhost:5432/x' } } }), (e) => log.push(e)); // secret-scan:allow
    await sh.run('npm', ['run', 'lint'], { cwd: '.', timeoutMs: 1 });
    expect(log[0]).toMatchObject({ level: 'warn', event: 'command' });
    expect(log[0]!.message).toContain('mã thoát 1');
    expect(JSON.stringify(log)).not.toContain('matkhau123');
    expect(typeof sh.portFree).toBe('function');
  });

  it('redact che API key, token GitHub, bearer', () => {
    const s = redact(['sk-ant-api03-abcdefghijk', 'ghp_abcdefghijklmnopqrstuv', 'Authorization: Bearer abc.def-ghi123', 'password=bimat99'].join(' '));
    expect(s).not.toMatch(/abcdefghijk|abc\.def|bimat99/);
  });
});

#!/usr/bin/env node
// Báo cáo chỉ số build (AIPCO) – chạy SAU khi Claude Code làm xong:
//   npm run aipco:report                         → ghi .aipco/build-report.json + in tóm tắt
//   npm run aipco:report -- --checks             → chạy thêm lint/typecheck/build/test để chấm điểm
//   npm run aipco:report -- --upload http://localhost:4100 [--project <id>]   → gửi lên dashboard AIPCO
// Do AIPCO sinh – không sửa.
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : undefined; };
const root = process.cwd();
const readJson = (p, d) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } };
const readLines = (p) => { try { return readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; } };
const sh = (cmd) => { try { return execSync(cmd, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };

/* ------------------------------------------------------------ sự kiện hook */
const events = readLines(join(root, '.aipco', 'metrics', 'events.jsonl'));
const sessions = [...new Set(events.map((e) => e.session).filter(Boolean))];
const prompts = events.filter((e) => e.event === 'UserPromptSubmit');
const ts = (e) => Date.parse(e.t);

/** Thời gian làm việc thực = tổng các đoạn [UserPromptSubmit → Stop kế tiếp] (không tính lúc chờ người). */
function activeMs() {
  let total = 0;
  let open;
  for (const e of [...events].sort((a, b) => ts(a) - ts(b))) {
    if (e.event === 'UserPromptSubmit' && open === undefined) open = ts(e);
    if ((e.event === 'Stop' || e.event === 'SessionEnd') && open !== undefined) { total += ts(e) - open; open = undefined; }
  }
  return total;
}

/* ------------------------------------------------------------ transcript */
const mainFiles = [...new Set(events.map((e) => e.transcript).filter(Boolean))].filter(existsSync);
const subFiles = new Map();
for (const e of events) if (e.agentTranscript && existsSync(e.agentTranscript)) subFiles.set(e.agentTranscript, e.agentType || 'subagent');
// Dự phòng: transcript subagent nằm trong <thư mục transcript>/<session>/subagents/*.jsonl
for (const f of mainFiles) {
  const dir = join(dirname(f), basename(f, '.jsonl'), 'subagents');
  if (existsSync(dir)) for (const n of readdirSync(dir)) if (n.endsWith('.jsonl') && !subFiles.has(join(dir, n))) subFiles.set(join(dir, n), 'subagent');
}

const zero = () => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 });
function parseTranscript(file) {
  const seen = new Set();
  const tools = new Set();
  const usage = zero();
  const byModel = {};
  const toolNames = {};
  let first; let last;
  for (const l of readLines(file)) {
    const t = Date.parse(l.timestamp ?? '');
    if (!Number.isNaN(t)) { first = first === undefined ? t : Math.min(first, t); last = last === undefined ? t : Math.max(last, t); }
    const m = l.message;
    if (l.type !== 'assistant' || !m) continue;
    for (const c of Array.isArray(m.content) ? m.content : []) {
      if (c.type === 'tool_use' && c.id && !tools.has(c.id)) { tools.add(c.id); toolNames[c.name] = (toolNames[c.name] ?? 0) + 1; }
    }
    const id = m.id ?? l.requestId ?? l.uuid;
    if (!m.usage || seen.has(id)) continue; // một message có thể ghi nhiều dòng với cùng usage
    seen.add(id);
    const u = {
      input: m.usage.input_tokens ?? 0,
      output: m.usage.output_tokens ?? 0,
      cacheRead: m.usage.cache_read_input_tokens ?? 0,
      cacheWrite: m.usage.cache_creation_input_tokens ?? 0,
    };
    for (const k of Object.keys(u)) usage[k] += u[k];
    const bm = (byModel[m.model ?? 'unknown'] ??= zero());
    for (const k of Object.keys(u)) bm[k] += u[k];
  }
  usage.total = usage.input + usage.output + usage.cacheRead + usage.cacheWrite;
  for (const v of Object.values(byModel)) v.total = v.input + v.output + v.cacheRead + v.cacheWrite;
  return { usage, byModel, toolNames, toolCalls: tools.size, messages: seen.size, first, last };
}

const add = (a, b) => { for (const k of Object.keys(a)) a[k] += b[k] ?? 0; return a; };
const main = mainFiles.map(parseTranscript);
const subs = [...subFiles].map(([file, type]) => ({ type, file, ...parseTranscript(file) }));
const all = [...main, ...subs];
const tokens = all.reduce((acc, p) => add(acc, p.usage), zero());
const byModel = {};
for (const p of all) for (const [m, u] of Object.entries(p.byModel)) add((byModel[m] ??= zero()), u);
const toolNames = {};
for (const p of all) for (const [n, c] of Object.entries(p.toolNames)) toolNames[n] = (toolNames[n] ?? 0) + c;
const times = all.flatMap((p) => [p.first, p.last]).filter((x) => x !== undefined);
const eventTimes = events.map(ts).filter((x) => !Number.isNaN(x));
const start = Math.min(...(times.length ? times : eventTimes));
const end = Math.max(...(times.length ? times : eventTimes));

/* ------------------------------------------------------------ task (TASKS.md + git) */
const tasksMd = existsSync(join(root, 'docs/TASKS.md')) ? readFileSync(join(root, 'docs/TASKS.md'), 'utf8') : '';
const taskLines = [...tasksMd.matchAll(/^- \[( |x|X)\] \*\*(T\d+) – (.+?)\*\*/gm)];
const commits = sh('git log --reverse --format=%ct%x09%s').split('\n').filter(Boolean).map((l) => {
  const [t, ...s] = l.split('\t');
  return { at: Number(t) * 1000, subject: s.join('\t') };
});
const taskCommits = new Map();
for (const c of commits) for (const id of c.subject.match(/\bT\d{2}\b/g) ?? []) if (!taskCommits.has(id)) taskCommits.set(id, c.at);
const doneIds = new Set([...taskLines.filter((m) => m[1] !== ' ').map((m) => m[2]), ...taskCommits.keys()]);
const ordered = [...taskCommits].sort((a, b) => a[1] - b[1]);
const perTask = ordered.map(([id, at], i) => ({ id, minutes: Math.round(((at - (i ? ordered[i - 1][1] : start || at)) / 60000) * 10) / 10 }));

/* ------------------------------------------------------------ nghiệm thu (Playwright JSON) */
function acceptance() {
  const r = readJson(join(root, 'acceptance-report/results.json'));
  if (!r) return null;
  const out = { total: 0, passed: 0, failed: 0, flaky: 0, skipped: 0, durationMs: Math.round(r.stats?.duration ?? 0), failedIds: [] };
  const walk = (suite) => {
    for (const s of suite.suites ?? []) walk(s);
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        out.total += 1;
        const st = t.status; // expected | unexpected | flaky | skipped
        if (st === 'expected') out.passed += 1;
        else if (st === 'flaky') { out.flaky += 1; out.passed += 1; }
        else if (st === 'skipped') out.skipped += 1;
        else { out.failed += 1; out.failedIds.push((spec.title.match(/AT-[A-Z0-9]+-\d+/) ?? [spec.title])[0]); }
      }
    }
  };
  for (const s of r.suites ?? []) walk(s);
  // file sinh bởi `playwright test --list` (chưa chạy test nào) → coi như chưa có kết quả
  if (out.total > 0 && out.skipped === out.total) return null;
  return out;
}

/* ------------------------------------------------------------ chạy kiểm tra (tùy chọn) */
function checks() {
  if (!flag('checks')) return null;
  const out = {};
  for (const name of ['lint', 'typecheck', 'build', 'test']) {
    const t0 = Date.now();
    const r = spawnSync('npm', ['run', name], { cwd: root, stdio: 'ignore', shell: process.platform === 'win32' });
    out[name] = { ok: r.status === 0, ms: Date.now() - t0 };
    console.log(`  ${out[name].ok ? '✓' : '✗'} npm run ${name} (${Math.round(out[name].ms / 1000)}s)`);
  }
  return out;
}

/* ------------------------------------------------------------ code đã viết */
const baseline = commits.length ? sh('git rev-list --max-parents=0 HEAD').split('\n')[0] : '';
const stat = baseline ? sh(`git diff --shortstat ${baseline} HEAD -- frontend backend`) : '';
const num = (re) => Number((stat.match(re) ?? [])[1] ?? 0);

const blueprint = readJson(join(root, 'blueprint.json'), {});
const meta = readJson(join(root, '.aipco/project.json'), {});
const report = {
  schemaVersion: 1,
  createdAt: new Date().toISOString(),
  project: { slug: blueprint.project?.slug, name: blueprint.project?.name, packId: blueprint.stack?.packId, packVersion: blueprint.stack?.packVersion, aipcoProjectId: meta.projectId, aipcoRunId: meta.runId },
  scope: { requirements: blueprint.requirements?.length ?? 0, endpoints: blueprint.endpoints?.length ?? 0, pages: blueprint.pages?.length ?? 0, tests: blueprint.tests?.length ?? 0 },
  session: {
    sessions: sessions.length,
    start: Number.isFinite(start) ? new Date(start).toISOString() : null,
    end: Number.isFinite(end) ? new Date(end).toISOString() : null,
    wallMs: Number.isFinite(start) && Number.isFinite(end) ? end - start : 0,
    // không có cặp UserPromptSubmit→Stop (vd hook chưa chạy) → coi như bằng tổng thời gian
    activeMs: activeMs() || (Number.isFinite(start) && Number.isFinite(end) ? end - start : 0),
    prompts: prompts.length,
    // Zero-question: lần nhắn đầu là PROMPT.md; mỗi lần nhắn thêm = 1 lần người phải can thiệp
    interventions: Math.max(0, prompts.length - sessions.length),
    askUser: toolNames.AskUserQuestion ?? 0,
  },
  tokens: { ...tokens, byModel, main: main.reduce((a, p) => add(a, p.usage), zero()) },
  subagents: subs.map((s) => ({ type: s.type, tokens: s.usage, toolCalls: s.toolCalls, durationMs: s.first && s.last ? s.last - s.first : 0 })),
  tools: { total: Object.values(toolNames).reduce((a, b) => a + b, 0), byName: toolNames },
  tasks: { total: taskLines.length, done: [...doneIds].filter((id) => taskLines.some((m) => m[2] === id)).length, perTask },
  acceptance: acceptance(),
  checks: checks(),
  code: { filesChanged: num(/(\d+) files? changed/), insertions: num(/(\d+) insertions?/), deletions: num(/(\d+) deletions?/), commits: commits.length },
};

mkdirSync(join(root, '.aipco'), { recursive: true });
writeFileSync(join(root, '.aipco/build-report.json'), `${JSON.stringify(report, null, 2)}\n`);

const min = (ms) => `${Math.round(ms / 6000) / 10} phút`;
const k = (n) => `${Math.round(n / 100) / 10}k`;
console.log(`\nAIPCO – báo cáo build: ${report.project.name ?? ''}`);
console.log(`  Thời gian      : ${min(report.session.wallMs)} (làm việc thực ${min(report.session.activeMs)})`);
console.log(`  Token          : ${k(tokens.total)} (vào ${k(tokens.input)} · ra ${k(tokens.output)} · cache đọc ${k(tokens.cacheRead)} · cache ghi ${k(tokens.cacheWrite)})`);
console.log(`  Subagent       : ${subs.length} · công cụ gọi: ${report.tools.total}`);
console.log(`  Task           : ${report.tasks.done}/${report.tasks.total}`);
console.log(`  Can thiệp      : ${report.session.interventions} lần nhắn thêm · ${report.session.askUser} lần agent hỏi`);
if (report.acceptance) console.log(`  Nghiệm thu     : ${report.acceptance.passed}/${report.acceptance.total} pass${report.acceptance.failed ? ` · fail: ${report.acceptance.failedIds.slice(0, 10).join(', ')}` : ''}`);
else console.log('  Nghiệm thu     : chưa có acceptance-report/results.json (chạy npm run acceptance)');
if (!events.length) console.log('  ! Chưa có .aipco/metrics/events.jsonl – hook chưa chạy (mở dự án bằng Claude Code sau khi giải nén gói).');
console.log('  → .aipco/build-report.json');

const upload = opt('upload');
if (upload) {
  const projectId = opt('project') ?? meta.projectId;
  if (!projectId) { console.error('Thiếu --project <id> (dự án tạo bằng CLI không có .aipco/project.json)'); process.exit(1); }
  const url = `${upload.replace(/\/$/, '')}/api/projects/${projectId}/build-reports`;
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
  if (!res.ok) { console.error(`Gửi thất bại (${res.status}): ${await res.text()}`); process.exit(1); }
  console.log('  ✓ Đã gửi – mở giao diện AIPCO → Dashboard để xem và so sánh');
}

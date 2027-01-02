import { renderChangeBox } from './change-view.js';
// Màn M3 (Đội Agent) vẽ từ TeamSnapshot theo mockup docs/mockups/extension/M3a.png, M3d.png, M3.png.
// Chỉ import kiểu để webview không phải gộp zod.
import type { AgentId, BuildPartResult, GateId, PipelineStep, ProjectView, RecentItem, TaskView, TeamSnapshot } from '@aipco/contracts';
import { box } from './frame.js';
import { renderError } from './explain.js';
import { avatar, icon, type AvatarState } from './art.js';
import { ARCH_NAMES, renderQuality } from './result-view.js';
import { renderProgress, fold } from './feature-progress.js';
import { fxRun, progressBar } from './fx.js';

/** Giống STEP_LABEL trong @aipco/contracts (test kiểm). */
export const STEP_NAMES: Record<PipelineStep, string> = {
  analyze: 'Phân tích yêu cầu',
  design: 'Kiến trúc và giao diện',
  scaffold: 'Dựng khung project',
  build: 'Build đủ chức năng',
};
const STEPS: PipelineStep[] = ['analyze', 'design', 'scaffold', 'build'];
const GATES: GateId[] = ['G1', 'G2a', 'G2', 'G3', 'G4'];
/** Cổng chính hiện dưới mỗi bước (mockup: "Phân tích yêu cầu · G1 đạt"). */
const STEP_GATE: Record<PipelineStep, GateId> = { analyze: 'G1', design: 'G2', scaffold: 'G3', build: 'G4' };

export const AGENT_NAME: Record<string, string> = {
  orchestrator: 'Agent tổng', extract: 'Trích xuất', spec: 'Spec', domain: 'Mô hình nghiệp vụ', accept: 'Tiêu chí chấp nhận',
  critic: 'Phản biện', arch: 'Kiến trúc', design: 'Thiết kế module', ux: 'UX/UI', scaffold: 'Scaffold', validator: 'Validator',
  fix: 'Sửa khung', build: 'Build',
};
const HANDLE: Record<string, string> = { orchestrator: 'lead' };
/** Tên ngắn trên thẻ ở làn (bản vẽ v4); tên đầy đủ ở title và bảng chi tiết. */
const SHORT: Record<string, string> = { domain: 'Nghiệp vụ', accept: 'Tiêu chí', design: 'Thiết kế' };
const shortName = (a: string) => SHORT[a] ?? AGENT_NAME[a] ?? a;
const RUN_STATE: Record<TeamSnapshot['status'], [string, string]> = {
  idle: ['optional', 'Chưa chạy'],
  running: ['warn', 'Đang chạy'],
  paused: ['blue', 'Tạm dừng'],
  done: ['pos', 'Xong'],
  failed: ['neg', 'Lỗi'],
};
const PAUSE: Record<string, string> = {
  user: 'Bạn đã tạm dừng',
  budget: 'Chạm ngân sách bạn đặt',
  tickets: 'Còn phiếu nghiêm trọng sau khi hết vòng sửa, cần bạn quyết: xem các phiếu Đang mở bên dưới, bấm Chạy tiếp để chấp nhận phần còn lại và đi tiếp',
  ai: 'AI chưa dùng được, làm lại cũng không khỏi',
  review: 'Chờ bạn xác nhận',
  env: 'Máy chưa sẵn sàng, sửa xong bấm Chạy tiếp',
  fix: 'Còn lỗi chưa sửa được sau các lượt sửa. Xem lỗi bên dưới, bấm Sửa lỗi để Build sửa tiếp theo đúng lý do',
};

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Số kiểu Việt Nam: 12.500 (không phụ thuộc ICU của trình duyệt). */
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Thời lượng gọn: 42 giây, 3 phút, 1 giờ 5 phút. */
function dur(ms: number): string {
  if (!ms) return '–';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} giây`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} phút` : `${Math.floor(m / 60)} giờ ${m % 60} phút`;
}
/** Token gọn: 231 nghìn, 1,2 triệu. */
const tokensShort = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')} triệu` : n >= 1000 ? `${Math.round(n / 1000)} nghìn` : String(n));
/** Hẹn tự chạy tiếp khi gói Claude mở lại (extension giữ hẹn, giờ hiển thị theo giờ máy). */
function autoResume(view: ProjectView | null): string {
  if (!view?.autoResumeAt) return '';
  const d = new Date(view.autoResumeAt);
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return ` <b>Tự chạy tiếp lúc ${hhmm}</b> (khi cửa sổ còn mở). <button type="button" data-action="run.cancelAutoResume">Hủy tự chạy</button>`;
}

/** Ruy băng 4 trạm (bản 4): ô tròn, tên bước, cổng chính, thời gian; đường nối xanh khi xong, nét đứt chạy khi đang chạy. */
function ribbon(s: TeamSnapshot, eta = '', g1Score: number | null = null): string {
  const live = s.status === 'running';
  const parts = Object.values(s.tasks).filter((x) => x.step === 'build' && x.agent === 'build');
  const items = STEPS.map((st, i) => {
    const state = s.steps[st];
    const g = STEP_GATE[st];
    const gv = s.gates[g];
    const cls = gv === false || state === 'failed' ? 'fail' : state === 'done' ? 'ok' : state === 'running' && live ? 'run' : state === 'paused' || state === 'running' ? 'wait' : 'pending';
    const mark = cls === 'ok' ? '✓' : cls === 'fail' || cls === 'wait' ? '!' : String(i + 1);
    const ms = Object.values(s.tasks).filter((x) => x.step === st).reduce((a, x) => a + x.durationMs, 0);
    // Build đang chạy: G4 ghi số phần đã xong trên tổng (bản vẽ: "G4 2/4").
    const gate = gv === true && g === 'G1' && g1Score !== null ? `G1 ${Math.round(g1Score)}` : gv === true ? `${g} đạt` : gv === false ? `${g} trượt` : st === 'build' && parts.length && state !== 'pending' ? `${g} ${parts.filter(isDone).length}/${parts.length}` : `${g} chưa`;
    const time = st === 'build' && cls === 'run' && eta ? `${dur(ms)} · còn ~${eta}` : dur(ms);
    return `<li class="nd ${cls}">${cls === 'run' ? '<span class="spark fx-spark" aria-hidden="true"></span>' : ''}<span class="o${fxRun(cls === 'run', 'pulse')}">${mark}</span><b title="${esc(STEP_NAMES[st])}">${esc(LANE_NAME[st])}</b><span class="gt${gv === true ? ' pos' : gv === false ? ' neg' : cls === 'run' ? ' run' : ''}">${gate}</span><span class="small muted">${time}</span></li>`;
  }).join('');
  let done = 0;
  while (done < STEPS.length && s.steps[STEPS[done]!] === 'done') done++;
  const solid = Math.max(0, Math.min(done, 4) - 1) * 100;
  const flow = live && done > 0 && done < 4 ? `<line class="fl fx-flow" x1="${(done - 1) * 100}" y1="2" x2="${done * 100}" y2="2"/>` : '';
  const line = `<svg class="rib-ln" viewBox="0 0 300 4" preserveAspectRatio="none" aria-hidden="true"><line class="bg" x1="0" y1="2" x2="300" y2="2"/>${solid ? `<line class="ok" x1="0" y1="2" x2="${solid}" y2="2"/><line class="shine" x1="0" y1="2" x2="${solid}" y2="2"/>` : ''}${flow}</svg>`;
  const gates = GATES.map((g) => {
    const v = s.gates[g];
    const [cls, text] = v === true ? ['ok', 'đạt'] : v === false ? ['missing', 'trượt'] : ['optional', 'chưa'];
    return `<span class="chip ${cls}">${g} ${text}</span>`;
  }).join(' ');
  void gates;
  return `<div class="rib-wrap">${line}<ol class="ribbon" aria-label="4 bước">${items}</ol></div>`;
}

interface AgentRow {
  agent: AgentId;
  tasks: [string, TaskView][];
}

/** Gộp việc theo Agent, giữ thứ tự xuất hiện. */
function byAgent(s: TeamSnapshot): AgentRow[] {
  const rows = new Map<AgentId, AgentRow>();
  for (const [id, t] of Object.entries(s.tasks)) {
    const r = rows.get(t.agent) ?? { agent: t.agent, tasks: [] };
    r.tasks.push([id, t]);
    rows.set(t.agent, r);
  }
  return [...rows.values()];
}

type ProjectUsage = NonNullable<ProjectView['usage']>;

/** Đồng hồ trực tiếp: main.ts cập nhật mọi [data-since] mỗi giây. */
const since = (iso: string | undefined) => (iso ? `<span class="since" data-since="${esc(iso)}">0:00</span>` : '');

function agentRow(r: AgentRow, usage: ProjectUsage | null = null, animate = false): string {
  const ts = r.tasks.map(([, t]) => t);
  const running = r.tasks.find(([, t]) => t.state === 'running' || t.state === 'retrying');
  const failed = r.tasks.find(([, t]) => t.state === 'failed');
  const done = ts.filter((t) => t.state === 'done' || t.state === 'skipped').length;
  const skipped = ts.filter((t) => t.state === 'skipped').length;
  const all = ts.length;
  const state: AvatarState = running ? 'work' : done === all ? 'done' : '';
  const pct = Math.round((done / all) * 100);
  let line: string;
  if (running) {
    const [id, t] = running;
    line = `${t.state === 'retrying' ? 'Làm lại' : 'Đang làm'} <code>${esc(id)}</code>${t.attempt > 1 ? ` · lần ${t.attempt}` : ''}${t.note ? ` · ${esc(t.note)}` : ''}${all > 1 ? ` · ${done}/${all} việc xong` : ''}`;
  } else if (failed) line = `<span class="neg">Lỗi ở <code>${esc(failed[0])}</code></span>`;
  else if (done === all) line = `Xong · ${all} việc${skipped ? ` · ${skipped} đã có, bỏ qua` : ''}`;
  else line = `Chờ · ${done}/${all} việc xong`;
  const ms = ts.reduce((a, t) => a + t.durationMs, 0);
  const tokens = ts.reduce((a, t) => a + t.tokensIn + t.tokensOut, 0);
  const live = running ? running[1] : null;
  const metric = live ? since(live.startedAt) || 'đang chạy' : all > 1 && done < all ? `${done} / ${all} việc` : ms ? dur(ms) : skipped === all ? 'đã có' : '–';
  const mine = usage?.byAgent.find((a) => a.agent === r.agent);
  const projTok = mine ? mine.tokensIn + mine.tokensOut : 0;
  const tokText = [tokens ? `${num(tokens)} token lần này` : '', projTok ? `${tokensShort(projTok)} token cả dự án` : ''].filter(Boolean).join(' · ');
  const name = AGENT_NAME[r.agent] ?? r.agent;
  const fx = !!live && animate;
  const face = fx ? `<span class="ring fx-ring">${avatar(r.agent, 28, state)}</span>` : avatar(r.agent, 28, state);
  return `<li class="agent${live ? ' live' : ''}${fxRun(fx, 'breath')}" data-agent="${esc(r.agent)}">${face}
<div class="who"><div><b>${esc(name)}</b> <span class="muted">@${esc(HANDLE[r.agent] ?? r.agent)}</span>${live ? ' <span class="chip live-chip"><i class="dot" aria-hidden="true"></i>Đang làm</span>' : ''}</div><div class="small line">${line}</div>${tokText ? `<div class="small muted tok">${tokText}</div>` : ''}</div>
${progressBar(Math.max(live ? 8 : 0, pct), fx, `${pct}% việc xong${live ? ', đang làm' : ''}`)}
<span class="small metric">${metric}</span>
<span class="tools"><button type="button" class="ic sm" disabled title="Chưa có: chạy lại riêng một Agent" aria-label="Chạy lại ${esc(name)}: chưa có">${icon('refresh')}</button><button type="button" class="ic sm" disabled title="Chưa có: xem log riêng (log ở .aipso/runs/)" aria-label="Log ${esc(name)}: chưa có">${icon('term')}</button></span></li>`;
}

function recentText(r: RecentItem): string {
  const who = r.agent ? `@${HANDLE[r.agent] ?? r.agent}` : 'Agent tổng';
  if (r.kind === 'done') return `${who} xong <code>${esc(r.taskId ?? '')}</code>`;
  if (r.kind === 'retry') return `${who} làm lại <code>${esc(r.taskId ?? '')}</code> ${esc(r.detail)}`;
  if (r.kind === 'ticket') return `${who} mở phiếu: ${esc(r.detail)}`;
  return `Cổng ${esc(r.detail)}`;
}

/** Chỉ phiếu đang mở (S2-159): phiếu đã sửa không cần xem lại. */
function ticketList(tickets: TeamSnapshot['tickets']): string {
  return `<ul class="tickets">${tickets
    .map((t) => `<li>${avatar(t.fromAgent, 24)}<div><div>${esc(t.title)}</div><div class="small muted">gửi ${esc(AGENT_NAME[t.toAgent] ?? t.toAgent)}</div></div><span class="chip soft warn">Đang mở</span></li>`)
    .join('')}</ul>`;
}

/** M3d: chờ bạn duyệt kiến trúc (chế độ "Có điểm duyệt"). */
function designWait(view: ProjectView): string {
  const a = view.architecture!;
  const top = [...a.scores].sort((x, y) => y.score - x.score).slice(0, 3);
  const max = Math.max(1, ...top.map((x) => x.score));
  const cards = top
    .map((x, i) => `<li class="option${x.pattern === a.pattern ? ' on' : ''}"><span class="no">${i + 1}</span><div><b>${esc(ARCH_NAMES[x.pattern] ?? x.pattern)}</b>${x.pattern === a.pattern ? ' <span class="chip soft blue">Đã chọn</span>' : ''}<div class="small muted">${esc(x.reasons.join('; ') || 'Không có điểm cộng')}</div>${x.pattern === a.pattern ? '' : `<button type="button" class="sm" data-action="design.choosePattern" data-pattern="${esc(x.pattern)}" aria-label="Chọn mẫu ${esc(ARCH_NAMES[x.pattern] ?? x.pattern)}">Chọn mẫu này</button>`}</div><div class="score"><b>${x.score}</b> <span class="muted">điểm</span><span class="pbar"><b class="w${Math.round((x.score / max) * 10) * 10}"></b></span></div></li>`)
    .join('');
  const entities = new Set(a.modules.flatMap((m) => m.entities)).size;
  const modules = a.modules.map((m) => `<tr><th scope="row">${esc(m.name)}</th><td class="small"><code>${esc(m.id)}</code> · ${m.requirements.length} requirement</td></tr>`).join('');
  return `<div class="cols wide-side"><div>
<div class="say">${avatar('arch', 44)}<section class="panel"><b>@arch: dữ kiện mình dùng để chọn kiến trúc</b>
<ul class="facts">${[`${a.modules.length} module`, `${entities} bảng dữ liệu`, `${a.roadmap.length} chức năng lộ trình chừa chỗ`].map((f) => `<li class="chip line">${esc(f)}</li>`).join('')}</ul>
<ol class="options">${cards}</ol><p class="small muted">Điểm do code chấm theo yêu cầu phi chức năng và quy mô; mặc định chọn mẫu điểm cao nhất. Bấm "Chọn mẫu này" để đổi: Agent Kiến trúc và Thiết kế làm lại theo mẫu đó (mất vài phút) rồi dựng khung luôn, không hỏi duyệt lần nữa.</p>
${a.roadmap.length ? `<details><summary>Lộ trình giai đoạn sau (chừa chỗ)</summary><ul>${a.roadmap.map((r) => `<li><b>${esc(r.name)}</b> <span class="muted">${esc(r.plan)}</span></li>`).join('')}</ul></details>` : ''}</section></div>
<label class="ask"><span class="sr-only">Hỏi lại Agent Kiến trúc</span><input type="text" disabled placeholder="Hỏi lại hoặc yêu cầu sửa kiến trúc… (chưa có)" title="Chưa có: hỏi lại Agent Kiến trúc bằng lời"><button type="button" class="cta sm" disabled>Gửi</button></label>
</div><div>
<section class="panel"><h2>Kiến trúc đã chọn</h2>
<div class="kv"><span>Mẫu kiến trúc</span><b>${esc(ARCH_NAMES[a.pattern] ?? a.pattern)}</b></div>
<div class="kv"><span>Module</span><b>${a.modules.length}</b></div>
<div class="kv"><span>Bảng dữ liệu</span><b>${entities}</b></div>
<div class="kv"><span>Lộ trình chừa chỗ</span><b>${a.roadmap.length}</b></div>
<p class="small muted">Hợp đồng chung đã chốt, mã kiểm <code>${esc(a.contractHash.slice(0, 4))}…${esc(a.contractHash.slice(-3))}</code></p></section>
<section class="card"><h3>Module</h3><table class="compact"><tbody>${modules}</tbody></table></section>
<section class="card"><h3>Sau khi bạn duyệt</h3><p class="small">Đội Agent dựng khung theo kiến trúc đã chọn. Giao diện Agent UX/UI vẽ sẽ chờ bạn duyệt ở màn Duyệt giao diện.</p></section>
</div></div>`;
}

/** Đội Agent mặc định theo bước, hiện khi chưa chạy lần nào (mockup v2): ai làm gì, sẵn sàng. */
const ROSTER: [PipelineStep, [AgentId, string][]][] = [
  ['analyze', [['extract', 'Đọc SRS, PRD, user stories'], ['spec', 'Hỏi lại, viết requirements'], ['domain', 'Vai trò, dữ liệu, quy tắc'], ['accept', 'GWT, luồng màn hình'], ['critic', 'Chấm ISO 29148, tìm lỗ hổng']]],
  ['design', [['arch', 'Chọn mẫu kiến trúc, viết ADR'], ['design', 'Bảng, API, trang của từng module'], ['ux', 'Vẽ mockup, chọn phong cách']]],
  ['scaffold', [['scaffold', 'Sinh khung tất định, không dùng AI'], ['fix', 'Sửa khung khi G3 chưa đạt']]],
  ['build', [['orchestrator', 'Điều phối, kiểm diff, ghép nhánh'], ['build', 'Viết code theo từng module']]],
];

const LANE_NAME: Record<PipelineStep, string> = { analyze: 'Phân tích', design: 'Kiến trúc', scaffold: 'Dựng khung', build: 'Build' };
function readyRoster(): string {
  return `<div class="lanes ready">${ROSTER.map(([st, list]) => `<section class="lane pending" aria-label="${esc(STEP_NAMES[st])}"><h3 class="lh"><span>${LANE_NAME[st]}</span><span class="small muted">${list.length}</span></h3><ul class="agents">${list
    .map(([a, does]) => `<li class="agent ready" data-agent="${a}">${avatar(a, 24)}<span class="nm"><b>${esc(AGENT_NAME[a] ?? a)}</b><span class="small muted">${esc(does)}</span></span><span class="rdy" title="Sẵn sàng"><i aria-hidden="true"></i><span class="sr-only">Sẵn sàng</span></span></li>`)
    .join('')}</ul></section>`).join('')}</div>`;
}

const isDone = (x: TaskView) => x.state === 'done' || x.state === 'skipped';
const isLive = (x: TaskView) => x.state === 'running' || x.state === 'retrying';
/** Tên phần build: build-module:orders → orders; build-foundation → Nền tảng; build-integration → Tích hợp + HDSD. */
function partName(id: string): string {
  if (id === 'build-foundation') return 'Nền tảng';
  if (id === 'build-integration') return 'Tích hợp + HDSD';
  if (id === 'build-preflight') return 'Kiểm trước khi build';
  if (id === 'build-verify') return 'Chạy test mới';
  if (id === 'build-visual') return 'So với mockup';
  return id.replace(/^build-module:/, '').replace(/^build-/, '');
}

/** Agent đã xong mọi việc: thẻ gọn (ảnh, tên, dòng kết quả, ✓). */
function doneCard(r: AgentRow): string {
  const ts = r.tasks.map(([, x]) => x);
  const skipped = ts.filter((x) => x.state === 'skipped').length;
  const ms = ts.reduce((a, x) => a + x.durationMs, 0);
  // Bản vẽ v4: thẻ gọn, một số kết quả ngắn; đủ chi tiết ở title.
  const line = skipped === ts.length ? 'đã có' : `${ts.length > 1 ? `${ts.length} việc · ` : ''}${ms ? dur(ms) : 'xong'}`;
  const full = `Xong · ${ts.length} việc${skipped ? ` · ${skipped} đã có, bỏ qua` : ''}${ms ? ` · ${dur(ms)}` : ''}`;
  return `<li class="agent done" data-agent="${esc(r.agent)}" title="${esc(`${AGENT_NAME[r.agent] ?? r.agent}: ${full}`)}">${avatar(r.agent, 24, 'done')}<span class="nm"><b>${esc(shortName(r.agent))}</b><span class="small muted">${line}</span></span><span class="okm" aria-label="xong">✓</span></li>`;
}

/** Mã việc của phần build trong snapshot: _foundation → build-foundation, _integration → build-integration, còn lại build-module:<m>. */
const partKey = (part: string) => (part === '_foundation' ? 'build-foundation' : part === '_integration' ? 'build-integration' : `build-module:${part}`);

/** Làn Build: mỗi phần (nền tảng, từng module, tích hợp) một thẻ. */
function buildParts(tasks: [string, TaskView][], animate: boolean, usage: ProjectUsage | null, results: BuildPartResult[] = []): string {
  const cards = tasks.map(([id, x]) => {
    const res = results.find((p) => partKey(p.part) === id);
    const code = res?.tasks.length ? (res.tasks.length > 1 ? `${res.tasks[0]}–${res.tasks[res.tasks.length - 1]}` : res.tasks[0]!) : '';
    const live = isLive(x);
    const cls = live ? 'live' : isDone(x) ? 'done' : x.state === 'failed' ? 'fail' : 'wait';
    const fx = live && animate;
    const face = fx ? `<span class="ring fx-ring">${avatar(x.agent, 24, 'work')}</span>` : avatar(x.agent, 24, cls === 'done' ? 'done' : cls === 'wait' ? 'off' : '');
    const state = live ? since(x.startedAt) || 'đang làm' : cls === 'done' ? (x.durationMs ? `xong · ${dur(x.durationMs)}` : 'xong') : cls === 'fail' ? 'lỗi' : 'chờ';
    const bar = live ? `<span class="fxbar indet" role="img" aria-label="Đang làm"><i data-w="100"${fx ? ' class="fx-shim"' : ''}></i></span>` : '';
    const foot = cls === 'done' && res ? `<span class="f small ell ok">${res.g4.passed ? '✓ G4 đạt' : 'G4 trượt'} · ${esc(res.commit.slice(0, 7))}</span>` : x.note ? `<span class="f small ell" title="${esc(x.note)}">✎ ${esc(x.note)}</span>` : '';
    return `<li class="part ${cls}${fxRun(fx, 'breath', 'sweep')}" data-part="${esc(id)}"><span class="r1">${face}<b class="ell" title="${esc(id)}">${esc(partName(id))}</b><span class="small muted mono">${code ? esc(code) : state}</span></span>${bar}${foot}</li>`;
  }).join('');
  const mine = usage?.byAgent.find((a) => a.agent === 'build');
  const tok = mine ? mine.tokensIn + mine.tokensOut : 0;
  return cards + (tok ? `<li class="lane-foot small muted">${tokensShort(tok)} token cả dự án</li>` : '');
}

/** 4 làn theo bước (bản 4); chưa chạy lần nào thì danh sách Agent sẵn sàng. */
function lanes(s: TeamSnapshot, usage: ProjectUsage | null = null, results: BuildPartResult[] = []): string {
  if (!Object.keys(s.tasks).length) return readyRoster();
  const animate = s.status === 'running';
  const cols = STEPS.map((st) => {
    const entries = Object.entries(s.tasks).filter(([, x]) => x.step === st);
    const sub: TeamSnapshot = { ...s, tasks: Object.fromEntries(entries) };
    const rows = byAgent(sub);
    const live = entries.filter(([, x]) => isLive(x)).length;
    const body = st === 'build'
      ? buildParts(entries, animate, usage, results)
      : rows.map((r) => (r.tasks.every(([, x]) => isDone(x)) ? doneCard(r) : agentRow(r, usage, animate))).join('');
    const count = st === 'build' ? (live ? `<span class="bl">${live} đang chạy</span>` : `${entries.length} phần`) : `${rows.length}`;
    return `<section class="lane ${s.steps[st]}" aria-label="${esc(STEP_NAMES[st])}"><h3 class="lh"><span>${st === 'build' ? 'Build · module' : LANE_NAME[st]}</span><span class="small muted">${count}</span></h3><ul class="agents">${body || '<li class="small muted empty">Chưa tới bước này</li>'}</ul></section>`;
  }).join('');
  const all = Object.values(s.tasks);
  const finished = all.every(isDone);
  const chip = finished ? `<span class="chip ok">xong ${all.length} việc</span>` : `<span class="chip">${all.filter(isDone).length}/${all.length} việc</span>`;
  return fold('lanes', 'Đội Agent', chip, `<div class="lanes">${cols}</div>`, !finished);
}

/** Bảng soi: việc đang chạy (không có thì việc xong gần nhất): vòng %, 3 số, terminal sống. */
function inspector(s: TeamSnapshot, results: BuildPartResult[] = [], parallel = false): string {
  const entries = Object.entries(s.tasks);
  const pick = entries.find(([, x]) => isLive(x)) ?? [...entries].reverse().find(([, x]) => isDone(x));
  if (!pick) return `<section class="box inspector idle" aria-label="Việc đang xem"><div class="ih">${avatar('orchestrator', 44, 'off')}<div><b>Agent tổng</b><div class="small muted">Chưa chạy</div></div></div><div class="dial" data-p="0"><div><b>0%</b><span>chưa chạy</span></div></div><p class="small muted">Tạo dự án ở Dự án mới hoặc bấm Chạy thử để xem đội Agent làm việc: mỗi việc đang chạy hiện ở đây kèm terminal.</p></section>`;
  const [id, x] = pick;
  const animate = s.status === 'running' && isLive(x);
  const stepTasks = entries.filter(([, y]) => y.step === x.step).map(([, y]) => y);
  const pct = Math.round((stepTasks.filter(isDone).length / Math.max(1, stepTasks.length)) * 100);
  const face = animate ? `<span class="ring fx-ring">${avatar(x.agent, 44, 'work')}</span>` : avatar(x.agent, 44, isDone(x) ? 'done' : '');
  const lines = (s.recent ?? []).slice(0, 5).reverse().map((r) => `<div class="${r.kind === 'done' ? 'ok' : r.kind === 'retry' ? 'warn' : ''}">${r.kind === 'done' ? '✓' : '›'} ${recentText(r)}</div>`).join('');
  const now = x.note ? `<div class="now${fxRun(animate, 'caret')}">› ${esc(x.note)}</div>` : animate ? '<div class="now fx-caret">› đang làm</div>' : '';
  const isPart = x.step === 'build' && x.agent === 'build';
  const res = results.find((p) => partKey(p.part) === id);
  const title = isPart ? partName(id) : AGENT_NAME[x.agent] ?? x.agent;
  const subline = isPart
    ? [`@${HANDLE[x.agent] ?? x.agent}`, res?.tasks.length ? (res.tasks.length > 1 ? `${res.tasks[0]}–${res.tasks[res.tasks.length - 1]}` : res.tasks[0]) : null, parallel && id.startsWith('build-module:') ? 'worktree riêng' : null].filter(Boolean).join(' · ')
    : `<code>${esc(id)}</code>`;
  return `<section class="box inspector" aria-label="Việc đang xem"><div class="ih">${face}<div><b>${esc(title)}</b><div class="small muted">${isPart ? esc(subline) : subline}</div></div></div>
<div class="dial" data-p="${pct}" role="img" aria-label="${esc(STEP_NAMES[x.step])}: ${pct}% việc xong">${animate ? '<span class="glow fx-ring" aria-hidden="true"></span>' : ''}<div><b>${pct}%</b><span>${esc(LANE_NAME[x.step])}</span></div></div>
<div class="kv3"><div><b>${tokensShort(x.tokensIn + x.tokensOut)}</b><span>token</span></div><div><b>${x.attempt || 1}</b><span>lần thử</span></div><div><b>${animate ? since(x.startedAt) || '–' : dur(x.durationMs)}</b><span>thời gian</span></div></div>
<div class="term" role="log">${lines}${now}</div></section>`;
}

/** Đồ thị token/phút: polyline từ các hiệu số; dưới 3 điểm thì không vẽ. */
export function sparkline(series: number[]): string {
  if (series.length < 3) return '';
  const max = Math.max(1, ...series);
  const pts = series.map((v, i) => `${Math.round((i / (series.length - 1)) * 110)},${Math.round(24 - (v / max) * 22)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 110 26" role="img" aria-label="Token theo thời gian"><polyline points="${pts}"/></svg>`;
}

/** Thời gian còn lại của Build (m:ss) theo thời gian trung bình các phần đã xong; rỗng khi chưa tính được. */
function buildEta(s: TeamSnapshot): string {
  const build = Object.values(s.tasks).filter((x) => x.step === 'build');
  const doneB = build.filter(isDone);
  const left = build.length - doneB.length;
  if (s.status !== 'running' || !doneB.length || left <= 0) return '';
  const sec = Math.round((doneB.reduce((a, x) => a + x.durationMs, 0) / doneB.length / 1000) * left);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

const PAUSE_SHORT: Record<string, string> = { user: 'Bạn đã tạm dừng', budget: 'Chạm ngân sách', tickets: 'Chờ bạn quyết phiếu', ai: 'AI chưa dùng được', review: 'Chờ bạn duyệt', env: 'Máy chưa sẵn sàng', fix: 'Cần bạn xem lỗi' };
/** Dock dưới: việc chờ bạn, thời gian còn lại (chỉ khi tính được), đồ thị token, kết quả. */
function dock(s: TeamSnapshot, series: number[]): string {
  const ask = s.status === 'paused' && s.pauseReason
    ? `<span class="ask warn">${icon('alert')}${esc(PAUSE_SHORT[s.pauseReason] ?? s.pauseReason)}${s.pauseReason === 'review' && s.pauseScreen ? ` <button type="button" class="cta sm" data-screen="${esc(s.pauseScreen)}">Mở</button>` : ''}</span>`
    : `<span class="ask ok">${icon('check')}Không có việc chờ bạn</span>`;
  const left = buildEta(s);
  const eta = left ? `<span class="eta">xong sau <b>~${left}</b></span>` : '';
  const chart = sparkline(series);
  // Bản vẽ v4: "Mở web" sáng lên khi build xong; dựng khung xong (chưa build) thì xem kết quả ở M4.
  const built = s.steps.build === 'done';
  const res = built
    ? `<button type="button" class="cta" data-action="build.openWebsite">${icon('rocket')}Mở web</button>`
    : s.status === 'done'
      ? `<button type="button" class="cta" data-screen="M4">${icon('rocket')}Xem kết quả</button>`
      : `<button type="button" disabled title="Sáng lên khi build xong">${icon('rocket')}Mở web</button>`;
  const key = s.status === 'running' && !s.stopping ? '<span class="kbh"><kbd>Space</kbd><span class="small muted">tạm dừng</span></span>' : '';
  return `<div class="dock">${ask}${eta}${chart ? `<span class="burn">${chart}<span class="small muted">token/phút</span></span>` : ''}<span class="sp"></span>${key}${res}</div>`;
}

/**
 * Một ô nút chạy theo đúng trạng thái: đang chạy chỉ có Tạm dừng; đang dừng có Chạy tiếp; tạm dừng/lỗi/chưa chạy có nút chạy màu nhấn; chờ bạn
 * ở M2/M3/M11 thì nút mở đúng màn (Chạy tiếp lúc đó chỉ dừng lại chỗ cũ); xong thì không còn nút chạy.
 */
function runButton(s: TeamSnapshot, view: ProjectView | null, w: { waitDesign: boolean; waitM2: boolean; waitM11: boolean }): string {
  // Dừng ngay có trong mọi lúc đang chạy, kể cả khi Tạm dừng đang chờ việc dở; bấm rồi thì thôi.
  const stop = s.halting ? '' : `<button type="button" class="danger" data-action="run.stop" title="Hủy cả việc đang làm dở. Phần đã xong được giữ">${icon('stop')}Dừng ngay</button>`;
  // Đang dừng (làm nốt việc dở, có khi vài phút): vẫn có Chạy tiếp để hẹn; đã hẹn thì có Tạm dừng để bỏ hẹn.
  if (s.status === 'running' && s.stopping && !s.resumeQueued) return `<button type="button" class="cta hdrun" data-action="run.resume" title="Dừng xong thì tự chạy tiếp ngay">${icon('play')}Chạy tiếp</button>${stop}`;
  if (s.status === 'running') return `<button type="button" data-action="run.pause" title="Làm nốt việc đang dở rồi dừng, không mất gì">${icon('pause')}Tạm dừng</button>${stop}`;
  if (w.waitDesign) return `<button type="button" class="cta" data-action="design.approve">${icon('check')}Duyệt và chạy tiếp</button>`;
  if (w.waitM2) return `<button type="button" class="cta" data-screen="M2">${icon('check')}Mở Chức năng &amp; hỏi lại</button>`;
  if (w.waitM11) return `<button type="button" class="cta" data-screen="M11">${icon('check')}Mở Duyệt giao diện</button>`;
  if (s.status === 'done' || !view) return '';
  const label = s.status === 'paused' && s.pauseReason === 'fix' ? 'Sửa lỗi' : s.status === 'failed' ? 'Chạy lại' : s.status === 'idle' && !Object.keys(s.tasks).length ? 'Bắt đầu chạy' : 'Chạy tiếp';
  return `<button type="button" class="cta hdrun" data-action="run.resume">${icon('play')}${label}</button>`;
}

/** view: dự án thật đang chạy (điểm duyệt, điểm chất lượng); không có khi chạy thử bằng Agent giả. */
export function renderTeam(s: TeamSnapshot, view: ProjectView | null = null, series: number[] = []): string {
  const waitM2 = s.status === 'paused' && s.pauseReason === 'review' && s.pauseScreen === 'M2';
  const waitM11 = s.status === 'paused' && s.pauseReason === 'review' && s.pauseScreen === 'M11';
  const ad = s.tasks['approve-design']?.state;
  const waitDesign = s.status === 'paused' && s.pauseReason === 'review' && s.pauseScreen === 'M3' && !!view?.architecture && ad !== 'done' && ad !== 'skipped';
  const [tone, stateText] = waitDesign || waitM2 || waitM11 ? ['blue', 'Chờ bạn duyệt'] : RUN_STATE[s.status];
  const tasks = Object.values(s.tasks);
  const done = tasks.filter((t) => t.state === 'done' || t.state === 'skipped').length;
  const cur = STEPS.find((st) => s.steps[st] === 'running' || s.steps[st] === 'paused');
  const sub = [
    view ? null : 'Chạy thử bằng Agent giả, không gọi AI',
    cur ? `${STEP_NAMES[cur]}` : null,
    tasks.length ? `${done} / ${tasks.length} việc xong` : 'Chưa có lần chạy',
    view ? `cách chạy ${view.runMode === 'review' ? 'Có điểm duyệt' : 'Agent tự quyết'}` : null,
    s.startedAt && s.status === 'running' ? `bắt đầu ${new Date(s.startedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : null,
  ].filter(Boolean).join(' · ');
  const running = s.status === 'running';
  const elsewhere = view?.busy && !view.busy.here ? view.busy.name : null;
  // Dừng vì lỗi: ba ý dễ hiểu và một nút, dòng lỗi gốc thu gọn (S2-150).
  const broken = s.status === 'failed' || (s.status === 'paused' && ['ai', 'env', 'fix'].includes(s.pauseReason ?? ''));
  const raw = broken ? (s.pauseDetail || tasks.find((t) => t.state === 'failed')?.note || PAUSE[s.pauseReason ?? ''] || '') : '';
  const acts = [
    view?.scaffold ? '<button type="button" data-action="result.prompt">Xem PROMPT.md</button>' : '',
    view?.scaffold ? `<button type="button" class="ic" data-action="result.folder" aria-label="Mở thư mục khung" title="Mở thư mục khung">${icon('folder')}</button>` : '',
    // Chạy thử bằng Agent giả chỉ cho màn chạy thử hoặc dự án chưa chạy lần nào.
    (!view || !tasks.length) && !running && !elsewhere ? '<button type="button" data-action="run.demo">Chạy thử (Agent giả)</button>' : '',
    elsewhere ? '' : runButton(s, view, { waitDesign, waitM2, waitM11 }),
  ].join('');
  const detail = s.pauseDetail ? `: ${esc(s.pauseDetail)}` : '';
  const pause = broken ? renderError(raw, s.pauseReason ?? '', autoResume(view)) : s.status === 'paused' && s.pauseReason && !waitDesign
    ? `<p class="note" role="status">${esc(PAUSE[s.pauseReason] ?? s.pauseReason)}${detail}${autoResume(view)}</p>`
    : '';
  const busyN = tasks.filter(isLive).length;
  const stopping = running && !!s.stopping;
  const stopNote = stopping
    ? `<p class="note" role="status">${s.resumeQueued ? 'Đã hẹn chạy tiếp: dừng xong là đội Agent tự chạy lại từ chỗ dở. Bấm Tạm dừng để bỏ hẹn.' : s.halting ? 'Đang dừng ngay: hủy việc dở, vài giây là xong. Phần đã xong được giữ nguyên.' : `Đang làm nốt ${busyN ? `${busyN} việc dở` : 'việc dở'} rồi dừng, có thể mất vài phút. Không muốn chờ thì bấm Dừng ngay, đổi ý thì bấm Chạy tiếp.`}</p>`
    : '';
  const doneNote = s.status === 'done' && view?.scaffold ? '<p class="note ok" role="status">Đã dựng xong khung project. <button type="button" class="cta sm" data-screen="M4">Xem kết quả</button></p>' : '';
  const table = renderProgress(s, view, buildEta(s));
  const results = view?.build?.parts ?? [];
  const parallel = view?.build?.request?.mode === 'parallel';
  const workers = view?.options?.workers ?? view?.build?.workers ?? null;
  // Chưa chạy lần nào: tiêu đề nhỏ cho danh sách Agent sẵn sàng; đang/đã chạy thì làn đứng ngay dưới ruy băng như bản vẽ.
  const team = `<section class="flowlanes">${tasks.length ? '' : `<div class="fl-h"><h2>${icon('users')}Đội Agent</h2><span class="r"><span class="small muted">12 Agent · sẵn sàng · chưa chạy lần nào</span></span></div>`}${lanes(s, view?.usage ?? null, results)}</section>`;
  // Bảng soi như bản vẽ; điểm chất lượng và phiếu chỉ hiện khi có.
  const open = s.tickets.filter((t) => t.status !== 'closed');
  const side = `<div class="stackv">${inspector(s, results, parallel)}
${view?.review ? qualityFold(view, s.status !== 'running' && !view.scaffold) : ''}
${open.length ? box('Phiếu', 'list', ticketList(open), { body: 'tight', right: `<span class="chip">${open.length}</span>` }) : ''}</div>`;
  // Tiến độ chức năng trải hết chiều ngang dưới đội Agent (đủ chỗ cho ba cột Chờ / Đang làm / Xong).
  const body = waitDesign && view ? `${designWait(view)}<div class="stackv">${team}${table}</div>` : `<div class="grid-side"><div class="stackv">${team}</div>${side}</div>${table}`;
  const retries = tasks.reduce((a, x) => a + Math.max(0, x.attempt - 1), 0);
  const openT = s.tickets.filter((x) => x.status === 'open').length;
  const m = (v: string, l: string, cls = '') => `<span><b class="${cls}">${v}</b>${l}</span>`;
  const meta = tasks.length
    ? `<div class="meta4">${[
        s.startedAt && running ? m(since(s.startedAt), 'đã chạy') : '',
        m(tokensShort(s.tokensIn + s.tokensOut), 'token'),
        m(`${done}/${tasks.length}`, 'task'),
        m(String(retries), 'làm lại'),
        m(String(openT), 'phiếu mở', openT ? 'warn' : ''),
      ].join('')}</div>`
    : '';
  // Nhãn trạng thái: đang chạy thì xanh có chấm nhịp, ghi bước và số worker khi build (bản vẽ: "Đang build · 3 worker").
  const pill = stopping
    ? `<span class="livep stop"><i aria-hidden="true"></i>${s.resumeQueued ? 'Sắp chạy tiếp' : 'Đang dừng'}</span>`
    : running
    ? `<span class="livep"><i class="fx-pulse" aria-hidden="true"></i>${cur === 'build' ? `Đang build${workers ? ` · ${workers} worker` : ''}` : `Đang chạy · ${esc(LANE_NAME[cur ?? 'analyze'])}`}</span>`
    : `<span class="chip soft ${tone}">${esc(stateText)}</span>`;
  return `<div class="team flow">
<div class="hd"><div><h1>${esc(view?.name ?? 'Chạy thử đội Agent')} ${pill}</h1>${tasks.length && view ? '' : `<p class="sub">${esc(sub)}</p>`}</div><div class="acts">${acts}</div></div>
${meta}
${elsewhere ? `<p class="note" role="status">Đội Agent đang chạy dự án ${esc(elsewhere)}. Mỗi cửa sổ chạy một dự án một lúc: chờ dự án đó xong, hoặc bấm nút Dừng cạnh tên nó ở khung bên.</p>` : `${pause}${stopNote}${doneNote}${view ? renderChangeBox(view, running) : ''}`}
<section class="box pad mb flowtop">${ribbon(s, buildEta(s), view?.review?.score ?? null)}</section>
${body}
${dock(s, series)}
</div>`;
}

/** Chất lượng requirement ở cột bên: gập được (S2-158); chỉ mở sẵn khi còn lỗi bạn sửa được ngay tại đây. */
function qualityFold(view: ProjectView, canFix: boolean): string {
  const r = view.review!;
  const chip = `<span class="chip ${r.score >= 85 ? 'ok' : 'missing'}">${String(r.score).replace('.', ',')}/100</span>`;
  return fold('quality', 'Chất lượng requirement', chip, renderQuality(view, canFix), canFix && !!view.criticReview?.issues.length);
}

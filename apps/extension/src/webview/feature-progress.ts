// M3 "Tiến độ chức năng" (S2-86): mỗi requirement đang chờ, đang làm hay đã xong, ở bước nào. Chỉ import kiểu để webview không gộp zod.
import { COST_EXTRA, COST_EXTRA_LABEL, freshTokens, paidUsd, type BuildPartResult, type CostPart, type ProjectView, type TaskView, type TeamSnapshot } from '@aipco/contracts';

export type FpState = 'wait' | 'live' | 'fix' | 'done';
type Stage = 'd' | 'l' | 'f' | 'w';
export const FP_STAGES = ['Spec', 'Nghiệp vụ', 'GWT', 'Thiết kế', 'Test', 'Build', 'G4'] as const;
/** Agent của 5 bước đầu (cùng cho mọi requirement); Build và G4 theo phần build của requirement. */
const STAGE_AGENTS: string[][] = [['spec'], ['domain'], ['accept'], ['arch', 'design', 'ux'], ['test']];
const STEP_OF = ['analyze', 'analyze', 'analyze', 'design', 'design'] as const;
/** Việc đang làm ở 5 bước đầu (câu ngắn trên thẻ). */
const DOING = ['viết requirement', 'lập mô hình nghiệp vụ', 'viết kịch bản GWT', 'thiết kế API và trang', 'sinh test nghiệm thu'];
const AGENT_LABEL: Record<string, string> = { spec: 'Spec Agent', domain: 'Mô hình nghiệp vụ', accept: 'Tiêu chí chấp nhận', arch: 'Kiến trúc', design: 'Thiết kế module', ux: 'UX/UI', test: 'Agent Test', build: 'Build Agent', validator: 'Validator' };

/** Chức năng của bộ Agent giả (packages/core/src/team/demo.ts: R01, R07, R12; module orders, menu, users; một việc build). */
export const DEMO_REQS: NonNullable<ProjectView['reqs']> = [
  { id: 'R01', title: 'Đặt món', desc: 'Khách chọn món, ghi chú, gửi đơn cho quầy.', module: 'orders', part: 'build', order: 0, tests: 3 },
  { id: 'R07', title: 'Hủy đơn', desc: 'Khách hủy đơn khi quầy chưa pha.', module: 'orders', part: 'build', order: 1, tests: 2 },
  { id: 'R12', title: 'Pha chế', desc: 'Nhân viên nhận đơn, pha và báo xong.', module: 'menu', part: 'build', order: 2, tests: 2 },
  { id: 'R15', title: 'Tài khoản', desc: 'Khách đăng ký, đăng nhập.', module: 'users', part: 'build', order: 3, tests: 2 },
];

export interface FpRow {
  id: string;
  title: string;
  desc: string;
  module: string | null;
  part: string | null;
  order: number;
  state: FpState;
  stages: Stage[];
  /** Agent đang làm (live/fix) hoặc sắp nhận (wait). */
  agent: string;
  /** Câu ngắn: đang làm gì / chờ gì / kết quả. */
  sub: string;
  /** Giờ bắt đầu việc đang chạy (đếm trực tiếp). */
  startedAt?: string;
  durationMs: number;
  tests: { passed: number; total: number } | null;
  failedTests: string[];
  commit: string | null;
  tokens: number;
  /** Ghi chú mới nhất của việc liên quan (dòng log). */
  note: string | null;
}

const done = (x?: TaskView) => !!x && (x.state === 'done' || x.state === 'skipped');
const live = (x?: TaskView) => !!x && (x.state === 'running' || x.state === 'retrying');
const partOfResult = (p: BuildPartResult) => (p.part === '_foundation' ? 'build-foundation' : p.part === '_integration' ? 'build-integration' : `build-module:${p.part}`);

/** Trạng thái chung của một nhóm việc: có việc lỗi → f, đang chạy → l, xong hết → d, còn lại w. */
function groupStage(tasks: TaskView[], stepDone: boolean): Stage {
  if (!tasks.length) return stepDone ? 'd' : 'w';
  if (tasks.some((t) => t.state === 'failed')) return 'f';
  if (tasks.some(live)) return 'l';
  if (tasks.every(done)) return 'd';
  return 'w';
}

/**
 * Gộp trạng thái đội Agent thành tiến độ từng requirement. 5 bước đầu theo việc của Agent tương ứng; Build theo việc của phần build
 * chứa requirement; G4 theo kết quả phần build (module.json) và test nghiệm thu trượt (mã AT-<R>-…). Requirement có test trượt
 * hoặc phần build đang làm lại thì "đang sửa lỗi".
 */
export function featureRows(s: TeamSnapshot, view: ProjectView | null): FpRow[] {
  // Chạy thử (Agent giả, không có dự án): danh sách chức năng mẫu của bộ Agent giả để thấy bảng chạy theo đội Agent.
  const reqs = view ? view.reqs ?? [] : DEMO_REQS;
  const tasks = Object.entries(s.tasks);
  const results = view?.build?.parts ?? [];
  const stageTasks = STAGE_AGENTS.map((ags, i) => tasks.filter(([, t]) => ags.includes(t.agent) && t.step === STEP_OF[i]).map(([, t]) => t));
  const early = stageTasks.map((ts, i) => groupStage(ts, s.steps[STEP_OF[i]!] === 'done'));
  return reqs.map((r) => {
    const stages: Stage[] = [...early];
    const task = r.part ? s.tasks[r.part] : undefined;
    const res = r.part ? results.find((p) => partOfResult(p) === r.part) : undefined;
    const acc = res?.g4.acceptance;
    const failedTests = (acc?.failed ?? []).map((f) => f.id).filter((id) => id.startsWith(`AT-${r.id}-`));
    const noteFail = !!task?.note && task.note.includes(`AT-${r.id}-`) && /trượt|sai|fail/i.test(task.note);
    // Build: việc của phần build; chưa có việc (chưa yêu cầu build) thì chờ.
    if (done(task) || (!task && res)) {
      stages[5] = 'd';
      stages[6] = res && !res.g4.passed ? 'f' : failedTests.length ? 'f' : 'd';
    } else if (task && (task.state === 'failed' || (task.state === 'retrying' && noteFail) || noteFail)) {
      stages[5] = 'l';
      stages[6] = 'f';
    } else if (live(task)) {
      stages[5] = 'l';
      stages[6] = 'w';
    } else {
      stages[5] = 'w';
      stages[6] = 'w';
    }
    const state: FpState = stages.includes('f') ? 'fix' : stages.includes('l') ? 'live' : stages.every((x) => x === 'd') ? 'done' : 'wait';
    const cur = stages.findIndex((x) => x !== 'd');
    const curTask = cur >= 0 && cur < 5 ? stageTasks[cur]!.find(live) ?? stageTasks[cur]![0] : task;
    const agentId = cur >= 0 && cur < 5 ? curTask?.agent ?? STAGE_AGENTS[cur]![0]! : cur === 6 && state !== 'fix' ? 'validator' : 'build';
    const total = r.tests;
    const passed = state === 'done' ? total : res && acc ? Math.max(0, total - failedTests.length) : 0;
    const where = r.module ? `module ${r.module}` : 'phần tích hợp';
    // Ghi chú của phiên build nói về test của requirement khác (cùng module) thì không gắn vào requirement này.
    const ownNote = (n?: string) => (n && (!/AT-R\d+-/.test(n) || n.includes(`AT-${r.id}-`)) ? n : undefined);
    const sub =
      state === 'done' ? `${total ? `${passed}/${total} test đạt` : 'Đạt G4'}${res ? ` · commit ${res.commit.slice(0, 7)}` : ''}`
      : state === 'fix' ? (failedTests.length ? `${failedTests.join(', ')} trượt · Build sửa theo lý do Agent Test` : task?.note ?? 'Build đang sửa lỗi')
      : state === 'live' ? `${AGENT_LABEL[agentId] ?? agentId} · ${cur >= 5 ? `viết code ${where}` : DOING[cur]}${ownNote(curTask?.note) ? ` · ${ownNote(curTask?.note)}` : ''}`
      : cur >= 5 ? (task ? `Chờ tới lượt build ${where}` : 'Chờ bấm Build đủ chức năng') : `Chờ ${FP_STAGES[cur]}`;
    return {
      id: r.id, title: r.title, desc: r.desc, module: r.module, part: r.part, order: r.order, state, stages,
      agent: AGENT_LABEL[agentId] ?? agentId, sub,
      startedAt: live(curTask) ? curTask?.startedAt : undefined,
      durationMs: state === 'done' ? task?.durationMs ?? 0 : curTask?.durationMs ?? 0,
      tests: total ? { passed, total } : null,
      failedTests,
      commit: res?.commit ?? null,
      tokens: res ? res.tokensIn - (res.cacheReadTokens ?? 0) + res.tokensOut : 0,
      note: ownNote(cur >= 5 ? task?.note : curTask?.note) ?? null,
    };
  });
}

/** Phần đọc lại từ cache tính khoảng 1/10 giá vào (cùng cách tính với Dashboard, tokenUsd). */
const CACHE_READ_RATE = 0.1;

/**
 * Tiền quy đổi (USD) của lần chạy (S2-88): token từng việc × giá model của Agent làm việc đó. Phần build đã xong trong lần chạy
 * này dùng kết quả phần build (tách được token đọc lại từ cache); việc đang chạy tính theo token hiện có. Không có bảng giá thì null.
 */
export function runCostUsd(s: TeamSnapshot, view: ProjectView | null): number | null {
  const pr = view?.pricing;
  if (!pr) return null;
  const results = view?.build?.parts ?? [];
  let usd = 0;
  for (const [id, t] of Object.entries(s.tasks)) {
    const p = pr.agents[t.agent];
    if (!p || (!t.tokensIn && !t.tokensOut)) continue;
    const res = t.agent === 'build' && t.state === 'done' ? results.find((r) => partOfResult(r) === id) : undefined;
    const tin = res ? res.tokensIn : t.tokensIn;
    const tout = res ? res.tokensOut : t.tokensOut;
    const cache = Math.min(tin, res?.cacheReadTokens ?? 0);
    usd += ((tin - cache) * p.usdInPerM + cache * p.usdInPerM * CACHE_READ_RATE + tout * p.usdOutPerM) / 1_000_000;
  }
  return usd;
}

/** Token chưa cache của lần chạy: phần build xong dùng kết quả phần build (bỏ token đọc lại cache), việc khác theo token hiện có. */
export function runFreshTokens(s: TeamSnapshot, view: ProjectView | null): number {
  const results = view?.build?.parts ?? [];
  let n = 0;
  for (const [id, t] of Object.entries(s.tasks)) {
    if (!t.tokensIn && !t.tokensOut) continue;
    const res = t.agent === 'build' && t.state === 'done' ? results.find((r) => partOfResult(r) === id) : undefined;
    n += res ? Math.max(0, res.tokensIn - (res.cacheReadTokens ?? 0)) + res.tokensOut : t.tokensIn + t.tokensOut;
  }
  return n;
}

/**
 * Câu tiền của lần chạy theo chế độ AI (S2-89): API key thì quy theo giá API; gói Claude thì chỉ tiền gói = token chưa cache
 * × giá gói ÷ sức chứa ước tính của gói. Chưa có token hoặc không có bảng giá thì rỗng.
 */
export function runCostText(s: TeamSnapshot, view: ProjectView | null): string {
  const pr = view?.pricing;
  const usd = runCostUsd(s, view);
  if (!pr || usd === null || !(s.tokensIn + s.tokensOut) || usd <= 0) return '';
  // Chế độ nào hiện tiền chế độ đó: gói Claude thì tiền gói theo token chưa cache; API key thì giá API.
  if (!pr.plan) return `≈ ${vnd(usd, pr.vndPerUsd)} quy đổi`;
  const share = runFreshTokens(s, view) / pr.plan.tokensPerMonth;
  return `≈ ${vnd(pr.plan.usdPerMonth * share, pr.vndPerUsd)} gói (${pctTxt(share)} gói tháng)`;
}

/** Phần trăm gói: 5,8% · 0,4% · <0,1%. */
export function pctTxt(share: number): string {
  const p = share * 100;
  return p < 0.1 ? '<0,1%' : `${(p < 10 ? Math.round(p * 10) / 10 : Math.round(p)).toString().replace('.', ',')}%`;
}

/** Tiền VNĐ làm tròn tới 500 đ: 412.000 đ. */
export function vnd(usd: number, rate: number): string {
  return `${String(Math.round((usd * rate) / 500) * 500).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} đ`;
}

/** Trạng thái giao diện giữ qua các lần vẽ lại (snapshot đổi liên tục khi đang chạy). */
export interface FpUi {
  mod: string;
  q: string;
  open: Set<string>;
  /** Khung Tiến độ chức năng đang mở. */
  box: boolean;
  /** Cột đang xem hết (mặc định mỗi cột chỉ hiện vài việc). */
  more: Set<string>;
  /** Khung gập đã bấm (S2-159): khóa theo data-fold; chưa bấm thì theo mặc định của khung. */
  fold: Record<string, boolean>;
}
export const fpUi: FpUi = { mod: 'all', q: '', open: new Set(), box: true, more: new Set(), fold: {} };

/** Khung gập: dòng tiêu đề kèm nhãn, bấm mới hiện nội dung. */
export function fold(key: string, title: string, badge: string, body: string, openDefault = false): string {
  return `<details class="qfold" data-fold="${key}"${(fpUi.fold[key] ?? openDefault) ? ' open' : ''}><summary><b>${title}</b>${badge}</summary>${body}</details>`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function dur(ms: number): string {
  if (!ms) return '–';
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} giây` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
const tok = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')} tr` : n >= 1000 ? `${Math.round(n / 1000)} n` : String(n));
const since = (iso?: string) => (iso ? `<span class="since" data-since="${esc(iso)}">0:00</span>` : '');
const STATE_WORD: Record<FpState, string> = { wait: 'Đang chờ', live: 'Đang làm', fix: 'Đang sửa lỗi', done: 'Đã xong' };

/** Dải 7 bước dạng nút tròn nối nhau (giống ruy băng 4 bước ở đầu M3). */
function steps(r: FpRow): string {
  const label = r.stages.map((k, i) => `${FP_STAGES[i]} ${{ d: 'xong', l: 'đang làm', f: 'trượt', w: 'chờ' }[k]}`).join(', ');
  const nodes = r.stages.map((k, i) => `<li class="fp-n ${k}"><span class="o">${k === 'd' ? '✓' : k === 'l' ? '▶' : k === 'f' ? '!' : i + 1}</span><span class="l">${FP_STAGES[i]}</span></li>`).join('');
  return `<ol class="fp-steps" role="img" aria-label="${esc(label)}">${nodes}</ol>`;
}

function card(r: FpRow, idx: number): string {
  const open = fpUi.open.has(r.id);
  const right = r.state === 'wait' ? `#${idx + 1}` : r.state === 'done' ? `✓ ${dur(r.durationMs)}` : since(r.startedAt) || dur(r.durationMs);
  const dn = r.stages.filter((x) => x === 'd').length;
  const pct = Math.min(100, Math.round(((dn + (r.state === 'done' ? 0 : 0.5)) / 7) * 100));
  const bar = r.state === 'live' || r.state === 'fix'
    ? `<span class="fp-bar" role="img" aria-label="${pct}% các bước"><i class="fp-stripes" data-w="${pct}"></i></span><b class="fp-step">${r.state === 'fix' ? 'sửa lỗi' : `${FP_STAGES[Math.max(0, r.stages.findIndex((x) => x !== 'd'))]} ${dn + 1}/7`}</b>`
    : '';
  const tag = r.state === 'fix' && r.failedTests.length ? `<span class="fp-tag">! ĐANG SỬA LỖI · ${esc(r.failedTests[0]!)}</span>` : r.state === 'fix' ? '<span class="fp-tag">! ĐANG SỬA LỖI</span>' : '';
  const facts: [string, string][] = [
    ['Agent', r.state === 'done' ? 'Validator đã duyệt' : r.agent],
    ['Module', r.module ?? 'tích hợp'],
    ['Test nghiệm thu', r.tests ? `${r.tests.passed}/${r.tests.total}${r.failedTests.length ? ` · ${r.failedTests.length} trượt` : ''}` : 'chưa có'],
    ['Thời gian', r.state === 'wait' ? 'chưa bắt đầu' : r.startedAt ? 'đang chạy' : dur(r.durationMs)],
    ['Token phần build', r.tokens ? tok(r.tokens) : '–'],
    ['Commit', r.commit ? r.commit.slice(0, 7) : '–'],
  ];
  const detail = open
    ? `<div class="fp-detail"><p class="fp-sub">${esc(r.sub)} · ${esc(r.module ?? 'tích hợp')}</p>${r.desc ? `<p class="fp-desc">${esc(r.desc)}</p>` : ''}<dl class="fp-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${steps(r)}${r.note ? `<div class="fp-log">› ${esc(r.note)}</div>` : ''}</div>`
    : '';
  return `<li class="fp-card ${r.state}"><button type="button" class="fp-head" data-fp-open="${esc(r.id)}" aria-expanded="${open}"><span class="fp-r1"><span class="fp-id">${esc(r.id)}</span><b class="fp-name">${esc(r.title)}</b><span class="fp-right">${right}</span></span>${tag}${bar ? `<span class="fp-r3">${bar}</span>` : ''}</button>${detail}</li>`;
}

const ICON: Record<'wait' | 'live' | 'done', string> = {
  wait: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2.6 2.3"/></svg>',
  live: '<svg viewBox="0 0 16 16" aria-hidden="true" class="fp-spin"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="26 14" stroke-linecap="round"/></svg>',
  done: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M5 8.2l2.1 2.1 4-4.2" fill="none" stroke="#0e2417" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

/** Một ô thống kê: nhãn, số, đơn vị, thanh, dòng phụ. */
const kpi = (label: string, v: string, unit: string, segs: [string, string, boolean][], sub: string, cls = '') =>
  `<div class="fp-kpi ${cls}"><span class="k">${label}</span><span class="v"><b>${v}</b>${unit}</span><span class="fp-meter">${segs.map(([w, c, st]) => `<i class="${c}${st ? ' fp-stripes' : ''}" data-w="${w}"></i>`).join('')}</span><span class="s">${esc(sub)}</span></div>`;

/** Số việc hiện sẵn mỗi cột (S2-158): phần còn lại sau nút Xem thêm, cột không kéo dài cả màn. */
const FP_SHOWN = 6;

const colBox = (k: 'wait' | 'live' | 'done', title: string, hint: string, cards: string[]) => {
  const all = fpUi.more.has(k);
  const more = cards.length > FP_SHOWN ? `<li><button type="button" class="fp-more" data-fp-more="${k}" aria-expanded="${all}">${all ? 'Thu gọn' : `Xem thêm ${cards.length - FP_SHOWN} việc`}</button></li>` : '';
  return `<section class="fp-col ${k}" aria-label="${title}"><h3 class="fp-ch">${ICON[k]}<span>${title}</span><span class="fp-cnt">${cards.length}</span><span class="fp-hint">${esc(hint)}</span></h3><ul>${cards.length ? (all ? cards : cards.slice(0, FP_SHOWN)).join('') + more : '<li class="fp-empty">Không có việc nào.</li>'}</ul></section>`;
};

/** Tiền của một phần chi phí theo chế độ AI: "33.000 đ gói" hoặc "442.000 đ". */
function partMoney(p: CostPart, view: ProjectView): string {
  const pr = view.pricing;
  if (!pr) return '';
  return `≈ ${vnd(paidUsd(p, pr.plan, view.cost?.quota), pr.vndPerUsd)}${pr.plan ? ' gói' : ''}`;
}

/** Dự án chạy AI thật thì có chi phí cả dự án; Chạy thử hoặc chưa gọi AI thì không. */
const costOf = (view: ProjectView | null) => (view?.cost && view.cost.total.calls ? view.cost : null);

/**
 * Chi phí cả dự án (L-50): tổng thật qua mọi lần chạy, phần của một lần chạy không lỗi, phần tốn thêm do lỗi. Không đổi về 0 khi
 * bấm Chạy tiếp; cập nhật sau mỗi việc xong.
 */
export function renderProjectCost(view: ProjectView | null): string {
  const c = costOf(view);
  if (!c || !view) return '';
  const extra = COST_EXTRA.reduce<CostPart>((a, k) => {
    const x = c.extra[k];
    return x ? { calls: a.calls + x.calls, tokensIn: a.tokensIn + x.tokensIn, tokensOut: a.tokensOut + x.tokensOut, cacheRead: a.cacheRead + x.cacheRead, usd: a.usd + x.usd } : a;
  }, { calls: 0, tokensIn: 0, tokensOut: 0, cacheRead: 0, usd: 0 });
  const finished = view.done4 || (!!view.scaffold && !!view.g3 && !view.build?.request);
  const share = (p: CostPart) => (freshTokens(c.total) ? `${Math.round((freshTokens(p) / freshTokens(c.total)) * 100)}% tổng` : '');
  const cell = (cls: string, label: string, p: CostPart, note: string) =>
    `<div class="fp-cost ${cls}"><dt>${label}</dt><dd><b>${tok(freshTokens(p))}</b> token<span class="m">${partMoney(p, view)}</span><span class="s">${esc(note)}</span></dd></div>`;
  const why = COST_EXTRA.filter((k) => c.extra[k]?.calls).map((k) => `<li><span>${COST_EXTRA_LABEL[k]}</span><span class="n">${tok(freshTokens(c.extra[k]!))} token</span><span class="n">${partMoney(c.extra[k]!, view)}</span></li>`).join('');
  const notes = [
    c.unfinished.length ? `Phần chạy không lỗi còn thiếu ${c.unfinished.slice(0, 4).join(', ')} (chưa xong).` : '',
    !finished ? 'Dự án còn bước phía sau, các số sẽ tăng tới khi xong.' : '',
    view.pricing?.plan ? (c.quota?.weekUsd ? 'Tiền gói tính theo hạn mức tuần Claude báo.' : 'Tiền gói ước tính theo sức chứa token trong Settings, chính xác hơn khi có đủ số đo hạn mức thật.') : '',
    c.quota && view.pricing?.plan ? `Hạn mức tuần tăng ${pctTxt(c.quota.week / 100)} trong lúc AIPSO chạy (gồm cả phần bạn dùng Claude ở nơi khác).` : '',
  ].filter(Boolean);
  return `<section class="fp-costs" aria-label="Chi phí AI cả dự án"><h3>${finished ? 'Tổng chi phí AI của dự án' : 'Chi phí AI của dự án tới lúc này'}</h3><dl>${[
    cell('total', 'Tổng thực tế', c.total, `${c.total.calls} lời gọi, mọi lần chạy`),
    cell('clean', 'Nếu chạy không lỗi', c.clean, share(c.clean)),
    cell('extra', 'Tốn thêm do lỗi, làm lại', extra, share(extra)),
  ].join('')}</dl>${why ? `<details><summary>Phần tốn thêm gồm những gì</summary><ul>${why}</ul></details>` : ''}<p>${notes.map(esc).join(' ')}</p></section>`;
}

const costKpi = (s: TeamSnapshot, view: ProjectView | null) =>
  kpi(costOf(view) ? 'Lần chạy này' : 'Token · chi phí', tok(s.tokensIn + s.tokensOut), 'token', [], [
    runCostText(s, view),
    s.calls ? `${s.calls} lời gọi · cache ${Math.round((s.cacheHits / s.calls) * 100)}%` : 'chưa gọi AI',
  ].filter(Boolean).join(' · '));

/** Agent phân tích theo thứ tự làm, và việc của từng Agent (thẻ trước khi có requirement). */
const EARLY: [string, string][] = [
  ['extract', 'Đọc tài liệu, trích yêu cầu'],
  ['spec', 'Viết danh sách chức năng'],
  ['domain', 'Lập vai trò, dữ liệu, quy tắc'],
  ['accept', 'Viết kịch bản chấp nhận'],
  ['critic', 'Chấm và tìm lỗ hổng đặc tả'],
];
const EARLY_LABEL: Record<string, string> = { ...AGENT_LABEL, extract: 'Trích xuất', critic: 'Phản biện' };

/**
 * Trước khi Spec Agent viết xong requirement: vẫn đủ 5 ô thống kê và ba cột, thẻ là việc thật của đội Agent; cột Chờ là các Agent
 * phân tích chưa bắt đầu (bỏ Agent người dùng tắt ở M1). Có requirement thì bảng chuyển sang theo chức năng.
 */
function renderEarly(s: TeamSnapshot, view: ProjectView | null): string {
  const tasks = Object.entries(s.tasks);
  const on = view?.options?.agents;
  const next = EARLY.filter(([a]) => !tasks.some(([, t]) => t.agent === a) && !(a === 'extract' && tasks.length) && !(a === 'accept' && on && !on.accept) && !(a === 'critic' && on && !on.critic));
  const cardOf = (state: FpState, name: string, right: string, sub: string, chip: string, foot: string) =>
    `<li class="fp-card ${state}"><div class="fp-head"><span class="fp-r1"><b class="fp-name" title="${esc(name)}">${esc(name)}</b><span class="fp-right">${right}</span></span><span class="fp-sub">${esc(sub)}</span><span class="fp-r4"><span class="fp-mod">${esc(chip)}</span><span class="fp-foot">${foot}</span></span></div></li>`;
  const taskCard = ([id, t]: [string, TaskView]): string => {
    const part = /^extract-P0*(\d+)$/.exec(id);
    const what = part ? `Đọc tài liệu, phần ${part[1]}` : id === 'extract' ? 'Gộp các yêu cầu đã trích' : EARLY.find(([a]) => a === t.agent)?.[1] ?? id;
    const state: FpState = done(t) ? 'done' : t.state === 'failed' || t.state === 'retrying' ? 'fix' : live(t) ? 'live' : 'wait';
    const right = state === 'done' ? `✓ ${dur(t.durationMs)}` : (live(t) && s.status === 'running' && since(t.startedAt)) || dur(t.durationMs);
    const foot = { done: t.state === 'skipped' ? '✓ Đã có, dùng lại' : '✓ Xong', fix: t.state === 'failed' ? 'Lỗi' : `Làm lại · lần ${t.attempt}`, live: s.status === 'running' ? 'Đang làm' : 'Đang dở', wait: 'Đang chờ' }[state];
    const used = t.tokensIn + t.tokensOut;
    return cardOf(state, what, right, [EARLY_LABEL[t.agent] ?? t.agent, t.note, used ? `${tok(used)} token` : ''].filter(Boolean).join(' · '), id, foot);
  };
  const doneT = tasks.filter(([, t]) => done(t));
  const liveT = tasks.filter(([, t]) => live(t) || t.state === 'failed');
  const waitT = tasks.filter((x) => !doneT.includes(x) && !liveT.includes(x));
  const fixN = liveT.filter(([, t]) => t.state !== 'running').length;
  const waitN = waitT.length + next.length;
  const running = s.status === 'running';
  const kpis = `<div class="fp-kpis">${[
    kpi('Tiến độ', String(doneT.length), 'việc xong', [], `${liveT.length} đang làm · ${waitN} chờ`),
    kpi('Thời gian', s.startedAt && running ? since(s.startedAt) : '–', 'đã chạy', [], running ? 'đang phân tích yêu cầu' : 'không chạy'),
    kpi('Test nghiệm thu', '–', 'chưa có', [], 'có sau khi thiết kế xong'),
    kpi('Cần xử lý', String(fixN), fixN ? 'đang làm lại' : 'không có', fixN ? [['100', 'fix', running]] : [], fixN ? 'Agent tự làm lại' : 'chưa có lỗi nào', fixN ? 'warn' : ''),
    costKpi(s, view),
  ].join('')}</div>${renderProjectCost(view)}`;
  const nextCards = next.map(([a, what], i) => cardOf('wait', what, `#${waitT.length + i + 1}`, `${EARLY_LABEL[a]} · chưa tới lượt`, a, STATE_WORD.wait));
  return `${kpis}<p class="muted fp-early">Đang hiện việc của từng Agent. Danh sách chức năng hiện ở đây khi Spec Agent viết xong requirement.</p><div class="fp-cols">${colBox('wait', 'VIỆC CHỜ', 'theo thứ tự', [...waitT.map(taskCard), ...nextCards])}${colBox('live', 'VIỆC ĐANG LÀM', fixN ? `${fixN} đang làm lại` : '', liveT.map(taskCard))}${colBox('done', 'VIỆC ĐÃ XONG', '', doneT.map(taskCard))}</div>`;
}

/** Ba cột + bộ lọc (phần vẽ lại khi gõ tìm, không mất focus ô tìm). */
export function renderFpBody(rows: FpRow[]): string {
  const q = fpUi.q.trim().toLowerCase();
  const vis = rows.filter((r) => (fpUi.mod === 'all' || (r.module ?? 'tích hợp') === fpUi.mod) && (!q || `${r.id} ${r.title}`.toLowerCase().includes(q)));
  const wait = vis.filter((r) => r.state === 'wait').sort((a, b) => a.order - b.order);
  const work = vis.filter((r) => r.state === 'live' || r.state === 'fix').sort((a, b) => (a.state === b.state ? a.order - b.order : a.state === 'fix' ? -1 : 1));
  const fin = vis.filter((r) => r.state === 'done').sort((a, b) => a.order - b.order);
  const fixN = work.filter((r) => r.state === 'fix').length;
  return `<div class="fp-cols">${colBox('wait', 'VIỆC CHỜ', 'theo thứ tự', wait.map(card))}${colBox('live', 'VIỆC ĐANG LÀM', fixN ? `${fixN} đang sửa lỗi` : '', work.map(card))}${colBox('done', 'VIỆC ĐÃ XONG', 'đạt G4', fin.map(card))}</div>`;
}

/** Khung "Tiến độ chức năng": 5 ô thống kê, lọc module + tìm, ba cột Chờ / Đang làm / Xong. */
export function renderProgress(s: TeamSnapshot, view: ProjectView | null, eta: string): string {
  const rows = featureRows(s, view);
  const head = `<summary class="bh">${'<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5 4h9M5 8h9M5 12h9M2 4h.01M2 8h.01M2 12h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'}<h2>Tiến độ chức năng</h2>${s.status === 'running' ? '<span class="fp-live"><i aria-hidden="true"></i>Trực tiếp</span>' : ''}</summary>`;
  if (!rows.length) {
    return `<details class="fp box" data-fp-box${fpUi.box ? ' open' : ''}>${head}<div class="bb">${renderEarly(s, view)}</div></details>`;
  }
  const n = (k: FpState) => rows.filter((r) => r.state === k).length;
  const total = rows.length;
  const pct = (x: number) => ((x / total) * 100).toFixed(1);
  // Phần Tích hợp chạy cả bộ: có nó thì chỉ lấy nó, cộng thêm từng module là đếm một test hai lần.
  const parts = view?.build?.parts ?? [];
  const whole = parts.find((p) => p.part === '_integration')?.g4.acceptance;
  const accs = (whole ? [whole] : parts.map((p) => p.g4.acceptance)).filter((a): a is NonNullable<typeof a> => !!a);
  const tPass = accs.reduce((a, x) => a + x.passed, 0);
  const tAll = accs.reduce((a, x) => a + x.total, 0);
  const tFail = accs.reduce((a, x) => a + x.failed.length, 0);
  const allTests = (view?.reqs ?? []).reduce((a, r) => a + r.tests, 0);
  const fix = rows.filter((r) => r.state === 'fix');
  const elapsed = s.startedAt && s.status === 'running' ? since(s.startedAt) : '–';
  const kpis = `<div class="fp-kpis">${[
    kpi('Tiến độ', `${n('done')}/${total}`, 'chức năng xong', [[pct(n('done')), 'done', false], [pct(n('live') + n('fix')), 'live', s.status === 'running']], `${n('live') + n('fix')} đang làm · ${n('wait')} chờ`),
    kpi('Thời gian', elapsed, 'đã chạy', [], eta ? `còn khoảng ${eta}` : s.status === 'running' ? 'đang tính thời gian còn lại' : 'không chạy'),
    kpi('Test nghiệm thu', tAll ? `${tPass}/${tAll}` : allTests ? `0/${allTests}` : '–', 'đạt', tAll ? [[((tPass / Math.max(1, allTests || tAll)) * 100).toFixed(1), 'done', false], [((tFail / Math.max(1, allTests || tAll)) * 100).toFixed(1), 'fix', false]] : [], tAll ? `${tFail} trượt · ${Math.max(0, (allTests || tAll) - tAll)} chưa chạy` : view?.options?.acceptance === false ? 'đã tắt' : 'chạy ở G4 của từng module'),
    kpi('Cần xử lý', String(fix.length), fix.length ? 'đang sửa lỗi' : 'không có', fix.length ? [['100', 'fix', s.status === 'running']] : [], fix.length ? `${fix.map((r) => r.id).join(', ')} · Build tự sửa` : 'mọi việc đang chạy bình thường', fix.length ? 'warn' : ''),
    costKpi(s, view),
  ].join('')}</div>${renderProjectCost(view)}`;
  const mods = ['all', ...new Set(rows.map((r) => r.module ?? 'tích hợp'))];
  const filters = `<div class="fp-filters"><label class="sr-only" for="fp-q">Tìm chức năng</label><input id="fp-q" type="search" data-fp-q placeholder="Tìm mã, tên chức năng" value="${esc(fpUi.q)}">${mods
    .map((m) => `<button type="button" class="fp-chip" data-fp-mod="${esc(m)}" aria-pressed="${fpUi.mod === m}">${m === 'all' ? 'Tất cả' : esc(m)}<span>${m === 'all' ? total : rows.filter((r) => (r.module ?? 'tích hợp') === m).length}</span></button>`)
    .join('')}</div>`;
  return `<details class="fp box" data-fp-box${fpUi.box ? ' open' : ''}>${head}<div class="bb">${kpis}${filters}<div data-fp-body>${renderFpBody(rows)}</div></div></details>`;
}

// Màn M0 (Tất cả dự án, UC-03) theo mockup docs/mockups/extension/M0.png. Chỉ import kiểu để webview không phải gộp zod.
import type { PipelineStep, ProjectSummary, StepState } from '@aipco/contracts';
import { icon, mediaUrl } from './art.js';
import { box, kband } from './frame.js';
import { fxRun, progressBar } from './fx.js';
import { esc } from './team-view.js';

export type ProjectFilter = 'all' | 'web' | 'running' | 'waiting' | 'paused' | 'done' | 'missing';
/** Quỹ đạo (mặc định trên màn thật, giao diện R3), thẻ hoặc bảng. */
export type ProjectsLayout = 'orbit' | 'cards' | 'table';
export type ProjectsSort = 'updated' | 'name' | 'status';
export interface ProjectsViewState {
  filter: ProjectFilter;
  query: string;
  /** Dạng thẻ (mặc định) hoặc bảng. */
  layout?: ProjectsLayout;
  sort?: ProjectsSort;
  /** Dự án đang chọn trên quỹ đạo. */
  selected?: string;
}

type Tone = 'pos' | 'warn' | 'blue' | 'neg';
/** Nhóm hiển thị của một dự án: chờ bạn (duyệt, quyết phiếu, chưa chạy) tách khỏi tạm dừng vì lý do khác. */
type Group = 'running' | 'waiting' | 'paused' | 'done' | 'missing';

const STEPS: PipelineStep[] = ['analyze', 'design', 'scaffold', 'build'];
const STEP_SHORT: Record<PipelineStep, string> = { analyze: 'Phân tích', design: 'Kiến trúc', scaffold: 'Dựng khung', build: 'Build' };
const REVIEW: Record<string, [string, string]> = {
  M2: ['Chờ bạn duyệt chức năng', 'Duyệt chức năng'],
  M3: ['Chờ bạn duyệt kiến trúc', 'Duyệt kiến trúc'],
  M11: ['Chờ bạn duyệt giao diện', 'Duyệt giao diện'],
};
const PAUSED: Record<string, string> = { user: 'Bạn đã tạm dừng', budget: 'Chạm ngân sách', ai: 'Hết hạn mức AI', tickets: 'Chờ bạn quyết phiếu' };

function groupOf(p: ProjectSummary): Group {
  if (p.status === 'missing') return 'missing';
  if (p.status === 'running') return 'running';
  if (p.status === 'done') return 'done';
  if (p.status === 'new' || (p.status === 'paused' && (p.pauseReason === 'review' || p.pauseReason === 'tickets'))) return 'waiting';
  return 'paused';
}

/** Bước đang ở (đầu tiên chưa xong), 1–4. */
const stepNo = (p: ProjectSummary) => {
  const i = p.steps ? STEPS.findIndex((s) => p.steps![s] !== 'done') : 0;
  return i < 0 ? 4 : i + 1;
};

export function statusChip(p: ProjectSummary): [Tone, string] {
  const g = groupOf(p);
  if (g === 'missing') return ['neg', 'Mất thư mục'];
  if (g === 'done') return ['pos', 'Khung chạy được'];
  if (g === 'running') {
    const st = p.steps && STEPS.find((s) => p.steps![s] === 'running');
    return ['warn', st ? `Đang chạy · ${STEP_SHORT[st]}` : 'Đang chạy'];
  }
  if (p.status === 'new') return ['blue', 'Chưa chạy'];
  if (g === 'waiting') return ['blue', p.pauseReason === 'review' ? (REVIEW[p.pauseScreen ?? '']?.[0] ?? 'Chờ bạn xác nhận') : PAUSED.tickets!];
  if (p.status === 'failed') return ['neg', `Lỗi ở bước ${stepNo(p)}`];
  return ['neg', `Tạm dừng ở bước ${stepNo(p)}`];
}

const FILTERS: [ProjectFilter, string, Tone | null, (g: Group) => boolean][] = [
  ['all', 'Tất cả', null, () => true],
  ['web', 'Web đang chạy', 'pos', () => false],
  ['running', 'Đang chạy', 'warn', (g) => g === 'running'],
  ['waiting', 'Chờ bạn', 'blue', (g) => g === 'waiting'],
  ['paused', 'Tạm dừng', 'neg', (g) => g === 'paused'],
  ['done', 'Xong khung', 'pos', (g) => g === 'done'],
  ['missing', 'Mất thư mục', 'neg', (g) => g === 'missing'],
];
/** Luôn hiện như mockup; Xong khung, Mất thư mục chỉ hiện khi có. */
const ALWAYS = new Set<ProjectFilter>(['all', 'web', 'running', 'waiting', 'paused']);

/** Bỏ dấu tiếng Việt để tìm "dat lich" ra "Đặt lịch". */
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function ago(iso: string, now: Date): string {
  const min = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min} phút trước`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.round(h / 24);
  return d === 1 ? 'hôm qua' : `${d} ngày trước`;
}

const seg = (st: StepState | undefined) => `<span class="seg ${st ?? 'pending'}"></span>`;

function progress(p: ProjectSummary): string {
  if (!p.steps) return '<span class="muted">–</span>';
  const done = STEPS.filter((s) => p.steps![s] === 'done').length;
  const label = done === 4 ? 'Xong cả 4 bước' : done === 0 && p.status === 'new' ? 'Chưa bắt đầu' : `Bước ${stepNo(p)} · ${STEP_SHORT[STEPS[stepNo(p) - 1]!]}`;
  return `<div class="segs" role="img" aria-label="Xong ${done}/4 bước">${STEPS.map((s) => seg(p.steps![s])).join('')}</div><span class="small muted">${label}</span>`;
}

const btn = (action: string, id: string, text: string, cls = '', extra = '') => `<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}"${extra}>${text}</button>`;

/** Bốn cột bàn giao: tiêu đề và nút dùng chung lưới 4 ô nên icon thẳng hàng với chữ. */
const HANDOVER: [string, string][] = [['rocket', 'Web'], ['cloud', 'GitHub'], ['down', 'ZIP'], ['file', 'HDSD']];
const handoverHead = () => `<span class="ho-grid ho-head">${HANDOVER.map(([, l]) => `<span>${l}</span>`).join('')}</span>`;

/** Bốn nút bàn giao theo mockup; chưa có thì tắt kèm lý do (Web, ZIP, HDSD có ở bước Build; GitHub ở màn GitHub). */
function handover(p?: ProjectSummary): string {
  const off = (name: string, label: string, why: string) => `<button type="button" class="ic sm" disabled title="${esc(why)}" aria-label="${esc(`${label}: ${why}`)}">${icon(name)}</button>`;
  const gh = p?.stats?.github;
  return `<span class="ho-grid">${[
    off('rocket', 'Mở web', 'Chưa có: web chạy được ở bước Build đủ chức năng'),
    gh ? `<button type="button" class="ic sm on" data-action="github" data-id="${esc(p!.id)}" title="Đã đẩy: ${esc(gh)} · mở màn GitHub" aria-label="GitHub: ${esc(gh)}">${icon('cloud')}</button>` : off('cloud', 'GitHub', 'Chưa có: đẩy GitHub ở màn GitHub'),
    off('down', 'Xuất ZIP', 'Chưa có: xuất ZIP ở bước Build đủ chức năng'),
    off('file', 'HDSD', 'Chưa có: HDSD viết ở bước Build đủ chức năng'),
  ].join('')}</span>`;
}

/** Menu "…": mở thư mục, gỡ khỏi danh sách (thư mục mất: khôi phục, tìm lại). */
function more(p: ProjectSummary): string {
  const items =
    p.status === 'missing'
      ? [p.hasBackup ? btn('restore', p.id, 'Khôi phục') : '', btn('relocate', p.id, 'Tìm lại'), btn('remove', p.id, 'Gỡ khỏi danh sách')]
      : [
          btn('open', p.id, 'Mở thư mục'),
          // Khung đã dựng xong: thêm skill từ skills.sh thẳng vào .claude/skills/ của khung, không dựng lại khung.
          ...(p.steps?.scaffold === 'done' ? [btn('addSkill', p.id, 'Thêm skill cho khung')] : []),
          btn('remove', p.id, 'Gỡ khỏi danh sách'),
        ];
  return `<details class="menu"><summary class="ic sm" aria-label="Thêm thao tác cho ${esc(p.name)}">${icon('more')}</summary><div class="menu-list">${items.join('')}</div></details>`;
}

/** Việc tiếp theo: liên kết mở màn duyệt, hoặc nút chạy. */
function nextAction(p: ProjectSummary): string {
  if (p.status === 'missing') return p.hasBackup ? btn('restore', p.id, 'Khôi phục', 'link') : '';
  if (p.status === 'paused' && p.pauseReason === 'review' && REVIEW[p.pauseScreen ?? '']) {
    return btn('review', p.id, REVIEW[p.pauseScreen!]![1], 'link', ` data-review="${esc(p.pauseScreen!)}"`);
  }
  if (p.status === 'paused' && p.pauseReason === 'tickets') return btn('review', p.id, 'Xem phiếu', 'link', ' data-review="M3"');
  if (p.status === 'paused' || p.status === 'failed') return btn('resume', p.id, `${icon('play')}Chạy tiếp`, 'sm');
  if (p.status === 'new') return btn('propose', p.id, `${icon('play')}${esc(p.next ?? 'Bắt đầu')}`, 'sm');
  if (p.status === 'done') return btn('build', p.id, esc(p.next ?? 'Build đủ chức năng'), 'link');
  return '';
}

const ORDER: Record<Group, number> = { waiting: 0, paused: 1, running: 2, missing: 3, done: 4 };
const tokensShort = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.', ',')} tr` : n >= 10_000 ? `${Math.round(n / 1000)} n` : num(n));
const ddmm = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };

const STEP_STATE: Partial<Record<StepState, string>> = { done: 'Xong', running: 'Đang chạy', failed: 'Lỗi' };

/** 4 bước (bản 4): số/ký hiệu, tên, vạch dày, dòng trạng thái. Hiệu ứng chỉ khi dự án đang chạy. */
function stepper(p: ProjectSummary): string {
  if (!p.steps) return '<p class="small muted">Không đọc được tiến độ.</p>';
  const live = p.status === 'running';
  const g = groupOf(p);
  const cur = stepNo(p);
  return `<ol class="pstep big" aria-label="Tiến độ 4 bước">${STEPS.map((s, i) => {
    const st = p.steps![s];
    const isCur = i + 1 === cur && st !== 'done';
    const blocked = isCur && (g === 'waiting' || g === 'paused');
    const mark = st === 'done' ? '✓' : blocked || st === 'failed' ? '!' : String(i + 1);
    const cls = st === 'done' ? 'done' : st === 'failed' ? 'failed' : blocked ? (g === 'waiting' ? 'wait' : 'failed') : st === 'running' && live ? 'running' : 'pending';
    const tasks = s === 'build' && p.stats?.tasksTotal ? p.stats : null;
    const runningHere = live && st === 'running';
    const bar = runningHere && tasks
      ? progressBar((tasks.tasksDone / tasks.tasksTotal) * 100, true, `Build ${tasks.tasksDone}/${tasks.tasksTotal} task`)
      : `<span class="bar"></span>`;
    const note = runningHere && tasks ? `${tasks.tasksDone}/${tasks.tasksTotal} task` : blocked ? (g === 'waiting' ? 'Chờ bạn' : 'Tạm dừng') : st === 'running' && !live ? '–' : STEP_STATE[st] ?? '–';
    return `<li class="${cls}"><span class="lb"><span class="n">${mark}</span><b>${STEP_SHORT[s]}</b></span>${bar}<span class="small muted">${note}</span></li>`;
  }).join('')}</ol>`;
}

/** 3 số lớn của thẻ: Token, Task build, Đạt G4. */
function bigNums(st: NonNullable<ProjectSummary['stats']>): string {
  const kv = (l: string, v: string) => `<div><dt>${l}</dt><dd class="num">${v}</dd></div>`;
  return `<dl class="bignums">${kv('Token', tokensShort(st.tokens))}${kv('Task build', st.tasksTotal ? `${st.tasksDone} / ${st.tasksTotal}` : '–')}${kv('Đạt G4', st.g4Total ? `${st.g4Passed} / ${st.g4Total}` : '–')}</dl>`;
}

/** Thẻ một dự án: đầu thẻ (tên, quy mô, trạng thái), nguồn/cách chạy/GitHub, 4 bước, số liệu, chân thẻ (thời gian, bàn giao, việc tiếp). */
function card(p: ProjectSummary, now: Date): string {
  const [tone, label] = statusChip(p);
  const st = p.stats;
  const name = p.status === 'missing' ? `<b class="ell" title="${esc(p.name)}">${esc(p.name)}</b>` : `<button type="button" class="name ell" data-action="open" data-id="${esc(p.id)}" title="${esc(p.name)} · mở thư mục ${esc(p.dir)}">${esc(p.name)}</button>`;
  const tags = st
    ? [
        st.source ? `<span class="chip">${icon(st.source.kind === 'docs' ? 'file' : 'layers')}${esc(st.source.label)}</span>` : '',
        st.runMode ? `<span class="chip">${st.runMode === 'review' ? 'Có điểm duyệt' : 'Agent tự quyết'}</span>` : '',
      ].join('')
    : '';
  const stats = st ? bigNums(st) : '';
  const live = p.status === 'running';
  return `<article class="pcard big${fxRun(live, 'breath')}" data-tone="${tone}"><header class="pc-head"><span class="proj-ic">${folderMark(p.name, 34)}</span><div class="proj-t">${name}<div class="small muted ell" title="${esc(p.detail ?? '')}">${esc(p.detail ?? 'Chưa phân tích')}</div></div><span class="chip soft ${tone}"><i class="dot${fxRun(live, 'pulse')}"></i>${esc(label)}</span></header>
${tags ? `<div class="chips pc-tags">${tags}</div>` : ''}
${st ? `<div class="pc-repo small">${st.github ? `<span class="chip pos ell" title="${esc(st.github)}">${icon('branch')}${esc(st.github)}</span>` : `<span class="chip muted">${icon('branch')}Chưa đẩy lên GitHub</span>`}</div>` : ''}
${stepper(p)}
${stats}
<div class="pc-meta small muted"><span class="path" title="${esc(p.dir)}">${icon('folder')}${esc(p.dir)}</span><span class="when">${icon('clock')}Cập nhật ${ago(p.updatedAt, now)}${st ? ` · tạo ${ddmm(st.createdAt)}` : ''}</span></div>
<footer class="pc-foot">${handover(p)}<span class="row-actions">${nextAction(p)}${more(p)}</span></footer></article>`;
}

/* ===== Quỹ đạo (giao diện R3, duyệt 12/12/2026): mỗi vòng là một bước, dự án là hành tinh màu theo tên, chữ viết tắt, vành khi khung chạy được ===== */
const RING_R = [70, 112, 154, 196];
const RING_LABEL = ['Phân tích', 'Kiến trúc', 'Khung', 'Build'];
/** Chiều rộng nhãn số ở đỉnh vòng (theo số chữ, font 11 in hoa). */
const pillW = (t: string) => Math.round(t.length * 8 + 24);
const C = 220;
/** Vòng của dự án: bước đang ở (0–3); xong cả 4 bước nằm ở vòng Build. */
/** Vòng của dự án: bước xa nhất đã bắt đầu (đang chạy, tạm dừng, lỗi hoặc xong). Xong khung mà chưa build thì ở vòng Khung,
 *  chỉ lên vòng Build khi bước build đã chạy. Chưa bắt đầu bước nào thì ở vòng Phân tích. */
export const ringOf = (p: Pick<ProjectSummary, 'steps'>) => {
  if (!p.steps) return 0;
  let r = 0;
  STEPS.forEach((s, i) => { if (p.steps![s] !== 'pending') r = i; });
  return r;
};
const TONE_COLOR: Record<Tone, string> = { pos: 'var(--pos)', warn: 'var(--a2, var(--warn))', blue: 'var(--a3, var(--blue))', neg: 'var(--neg)' };
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Màu hành tinh theo tên dự án (cố định giữa các lần mở): cặp nền và vệt sáng. */
const PLANET = [['#e39a3b', '#ffd892'], ['#d06a45', '#f6b08f'], ['#3f9f98', '#97e0d8'], ['#7f9f4f', '#cfe59c'], ['#8a6cc4', '#cfbaf2'], ['#4b86c9', '#a9cdf5'], ['#c0506c', '#f2a3b6'], ['#b08a4a', '#ecd39c']];
const planetHue = (s: string) => PLANET[[...s].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7) % PLANET.length]!;
/** Thân hành tinh vẽ quanh gốc (0,0): màu theo tên, chữ viết tắt, vành sao Thổ khi khung đã chạy được. */
function planetBody(name: string, built: boolean, r: number): string {
  const [base, light] = planetHue(name);
  const ring = (front: boolean) => `<ellipse rx="${(r * 1.5).toFixed(1)}" ry="${(r * 0.42).toFixed(1)}" transform="rotate(-18)" class="pl-band${front ? ' f' : ''}" stroke="${light}"${front ? ' pathLength="100" stroke-dasharray="50 50"' : ''}/>`;
  return `${built ? ring(false) : ''}<circle r="${r}" fill="${base}"/><circle cx="${(-r * 0.3).toFixed(1)}" cy="${(-r * 0.34).toFixed(1)}" r="${(r * 0.58).toFixed(1)}" fill="${light}" opacity=".45"/><circle cx="${(r * 0.35).toFixed(1)}" cy="${(r * 0.4).toFixed(1)}" r="${(r * 0.62).toFixed(1)}" fill="#000" opacity=".18"/><g transform="translate(${(-r * 0.55).toFixed(1)} ${(-r * 0.55).toFixed(1)}) scale(${(r * 0.0458).toFixed(3)})" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${domainGlyph(name)}</g>${built ? ring(true) : ''}`;
}
const isBuilt = (p: Pick<ProjectSummary, 'steps'>) => !!p.steps && STEPS.every((s) => p.steps![s] === 'done');
/** Hành tinh của một dự án (không viền trạng thái): dùng ở Dashboard, nơi vòng 4 bước bao ngoài. */
export function planetMark(name: string, built: boolean, size: number): string {
  return `<svg class="pmini" width="${size}" height="${size}" viewBox="-25 -25 50 50" aria-hidden="true">${planetBody(name, built, 18)}</svg>`;
}
/** Bộ 6 màu thư mục (bộ icon người dùng chọn 12/12): cam, vàng, xanh lá, xanh ngọc, xanh dương, hồng. */
const FOLDER_COLORS = ['#F5AD55', '#EBCD69', '#9DBF77', '#70C2BA', '#79A9DE', '#DA839C'];
const hashOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7);
/** Biểu tượng lĩnh vực đoán từ tên dự án (bỏ dấu, chữ thường); không đoán được thì là hộp. Nét 24×24, màu trắng. */
const DOMAIN: [RegExp, string][] = [
  [/ca ?phe|cafe|coffee|tra sua|quan an|nha hang|banh|do an|food/, '<path d="M4 8h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M16 10h2a2 2 0 0 1 0 4h-2 M8 3v2 M12 3v2"/>'],
  [/sach|thu vien|book|truong|hoc|lop|edu|khoa hoc/, '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z M4 19V5 M8 7h6"/>'],
  [/kham|y te|benh|thuoc|clinic|health|nha khoa|spa/, '<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>'],
  [/hoa|flower|cay|garden/, '<circle cx="12" cy="12" r="3"/><path d="M12 3v4 M12 17v4 M3 12h4 M17 12h4 M6 6l3 3 M15 15l3 3 M18 6l-3 3 M9 15l-3 3"/>'],
  [/shop|cua hang|ban|store|mua|thoi trang|dien thoai|ecommerce/, '<path d="M5 8h14l-1 12H6z M9 8V6a3 3 0 0 1 6 0v2"/>'],
  [/khach san|hotel|phong|dat ve|du lich|tour|travel/, '<path d="M3 18V8 M3 13h18v5 M21 18v-3a3 3 0 0 0-3-3h-7v1 M7 11a1.5 1.5 0 1 0 0-.1"/>'],
  [/gym|the thao|sport|bong/, '<path d="M4 9v6 M8 7v10 M16 7v10 M20 9v6 M8 12h8"/>'],
];
const BOX = '<path d="M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8"/>';
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
export const domainGlyph = (name: string) => DOMAIN.find(([re]) => re.test(fold(name)))?.[1] ?? BOX;
/** Thư mục của một dự án: hình và màu theo bộ icon đã chọn, biểu tượng lĩnh vực trên mặt thư mục. */
export function folderMark(name: string, size: number): string {
  const c = FOLDER_COLORS[hashOf(name) % FOLDER_COLORS.length];
  return `<svg class="fmark" width="${size}" height="${Math.round(size * 0.84)}" viewBox="0 0 120 100" aria-hidden="true"><path fill="${c}" d="M8 24c0-6 4-10 10-10h25c3 0 5.5 1.1 7.7 3.3l5.8 5.8c1.2 1.2 2.4 1.8 4.2 1.8H101c6 0 11 4.5 11 10.5v38.5c0 8-5 13-13 13H21C13 87 8 82 8 74z"/><path fill="#fff" fill-opacity=".16" d="M8 46c0-6 4.5-10 10.5-10h83c6 0 10.5 4 10.5 10v28c0 8-5 13-13 13H21C13 87 8 82 8 74z"/><g class="fglyph" transform="translate(41 42) scale(1.6)" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${domainGlyph(name)}</g></svg>`;
}

/** Quỹ đạo: hành tinh đặt bằng transform; main.ts quay theo thời gian và kéo chuột (data-a góc gốc, data-ri vòng). */
function orbitSvg(shown: ProjectSummary[], sel: ProjectSummary | undefined): string {
  const onRing = RING_R.map(() => 0);
  const total = RING_R.map((_, i) => shown.filter((p) => p.steps && ringOf(p) === i).length);
  const sun = mediaUrl('aipso-mark.png');
  let planets = '';
  let link = '';
  for (const p of shown) {
    if (!p.steps) continue;
    const ri = ringOf(p);
    const k = onRing[ri]!++;
    const a = -Math.PI / 2 + ri * 0.9 + (2 * Math.PI * k) / Math.max(1, total[ri]!);
    const x = C + RING_R[ri]! * Math.cos(a);
    const y = C + RING_R[ri]! * Math.sin(a);
    const [tone] = statusChip(p);
    const on = sel?.id === p.id;
    const r = on ? 24 : 19;
    if (on) link = `<line x1="${C}" y1="${C}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="pl-link k${ri}"/>`;
    planets += `<g class="planet k${ri}${on ? ' sel' : ''}" role="button" tabindex="0" data-pselect="${esc(p.id)}" aria-pressed="${on}" aria-label="${esc(`${p.name}: ${statusChip(p)[1]}`)}" data-a="${a.toFixed(4)}" data-ri="${ri}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${r + 3}" class="pl-ring"/>${planetBody(p.name, isBuilt(p), r - 1)}<circle cx="${(r * 0.78).toFixed(1)}" cy="${(-r * 0.78).toFixed(1)}" r="4.5" class="pl-st" fill="${TONE_COLOR[tone]}"/><text y="${r + 16}" class="pl-name">${esc(short(p.name, 20))}</text></g>`;
  }
  // Quỹ đạo kiểu 1 (duyệt 12/12): mỗi vòng một màu theo bước, dải mờ + nét mảnh, nhãn số ở đỉnh vòng; chú giải dưới hình.
  const rings = RING_R.map((r, i) => `<circle cx="${C}" cy="${C}" r="${r}" class="orb-band k${i}"/><circle cx="${C}" cy="${C}" r="${r}" class="orb-r k${i}"/>`).join('');
  const pills = RING_R.map((r, i) => { const t = `${i + 1} · ${RING_LABEL[i]!.toUpperCase()}`; const w = pillW(t); return `<rect x="${C - w / 2}" y="${C - r - 11}" width="${w}" height="22" rx="11" class="orb-pill k${i}"/><text x="${C}" y="${C - r + 4}" class="orb-pt">${t}</text>`; }).join('');
  const svg = `<svg class="orbit" viewBox="-50 -6 540 452" role="group" aria-label="Quỹ đạo dự án: vòng 1 Phân tích ở trong, vòng 4 Build ở ngoài. Kéo để xoay.">${rings}${link}<circle cx="${C}" cy="${C}" r="34" class="orb-sun"/>${sun ? `<image href="${sun}" x="${C - 20}" y="${C - 20}" width="40" height="40"/>` : ''}${pills}${planets}</svg>`;
  const legend = `<ul class="orb-legend">${RING_LABEL.map((l, i) => { const on = shown.filter((p) => p.steps && ringOf(p) === i); return `<li class="k${i}"><i aria-hidden="true"></i><span class="ell" title="${esc(on.map((p) => p.name).join(', '))}"><b>${i + 1} · ${l}</b>${on.length ? ` · ${esc(on.map((p) => p.name).join(', '))}` : ''}</span><b class="num">${on.length}</b></li>`; }).join('')}</ul>`;
  return `<div class="orb-wrap">${svg}${legend}</div>`;
}

/** Bán kính vòng và tâm quỹ đạo cho main.ts. */
export const ORBIT = { C, R: RING_R };

/** Bảng bên phải quỹ đạo: dự án đang chọn, Agent nói gì, 4 bước, số liệu, việc tiếp. */
function orbitDetail(p: ProjectSummary | undefined, now: Date): string {
  if (!p) return '<div class="orb-detail"><p class="muted">Bấm một hành tinh để xem dự án.</p></div>';
  const [tone, label] = statusChip(p);
  const g = groupOf(p);
  const say = g === 'waiting' ? `${label}. Bạn xem rồi bấm ${REVIEW[p.pauseScreen ?? '']?.[1] ?? 'tiếp tục'} nhé.`
    : g === 'running' ? `Đội Agent đang làm ${label.replace('Đang chạy · ', '').toLowerCase()}.`
      : g === 'done' ? 'Khung chạy được. Bấm Build đủ chức năng để ra web.'
        : g === 'missing' ? 'Không thấy thư mục dự án trên máy.' : `${label}.`;
  return `<div class="orb-detail"><div class="od-head">${folderMark(p.name, 52)}<div class="od-t"><span class="eyebrow">Đang chọn</span><b class="od-name ell" title="${esc(p.name)}">${esc(p.name)}</b><span class="chip soft ${tone}"><i class="dot"></i>${esc(label)}</span></div></div>
<p class="bubble small">${esc(say)}</p>
${stepper(p)}
${p.stats ? bigNums(p.stats) : ''}
<p class="small muted od-meta">${icon('folder')}<span class="ell" title="${esc(p.dir)}">${esc(p.dir)}</span> · ${ago(p.updatedAt, now)}</p>
<div class="od-act">${nextAction(p)}${p.status === 'missing' ? '' : btn('open', p.id, `${icon('folder')}Thư mục`, 'sm')}${more(p)}</div></div>`;
}

/** Danh sách gọn dưới quỹ đạo: bấm tên để chọn trên quỹ đạo. */
function orbitList(shown: ProjectSummary[], sel: ProjectSummary | undefined): string {
  const rows = shown.map((p) => {
    const [tone, label] = statusChip(p);
    const segs = p.steps ? `<span class="segs" role="img" aria-label="${STEPS.filter((s) => p.steps![s] === 'done').length}/4 bước">${STEPS.map((s) => seg(p.steps![s])).join('')}</span>` : '<span class="muted">–</span>';
    return `<div class="orow${sel?.id === p.id ? ' on' : ''}">${folderMark(p.name, 30)}<button type="button" class="name ell" data-pselect="${esc(p.id)}" title="${esc(p.name)}">${esc(p.name)}</button>${segs}<span class="num small">${p.stats ? tokensShort(p.stats.tokens) : '–'}</span><span class="chip soft ${tone}"><i class="dot"></i>${esc(label)}</span><span class="row-actions">${nextAction(p)}${more(p)}</span></div>`;
  }).join('');
  return box('Tất cả dự án', 'list', rows || '<p class="muted">Không có dự án khớp bộ lọc.</p>', { body: 'flush olist', right: `<span class="small muted">${shown.length} dự án</span>` });
}

function tableView(shown: ProjectSummary[], now: Date): string {
  const rows = shown
    .map((p) => {
      const [tone, label] = statusChip(p);
      const name = p.status === 'missing' ? `<b>${esc(p.name)}</b>` : `<button type="button" class="name" data-action="open" data-id="${esc(p.id)}" title="Mở thư mục ${esc(p.dir)}">${esc(p.name)}</button>`;
      const run = p.lastRun ? `<span class="small muted block">${num(p.lastRun.tokens)} token</span>` : '';
      return `<tr><th scope="row"><div class="proj"><span class="proj-ic">${folderMark(p.name, 34)}</span><div class="proj-t">${name}<div class="small muted">${esc(p.detail ?? 'Chưa phân tích')}</div><div class="small muted path">${esc(p.dir)}</div></div></div></th>
<td><span class="chip soft ${tone}"><i class="dot"></i>${esc(label)}</span></td><td>${progress(p)}</td>
<td class="small">${ago(p.updatedAt, now)}${run}</td><td class="ho-cell">${handover(p)}</td><td class="next-cell"><div class="row-actions">${nextAction(p)}${more(p)}</div></td></tr>`;
    })
    .join('');
  return `<div class="table-wrap"><table class="mt projects-t"><thead><tr><th scope="col">Dự án</th><th scope="col">Trạng thái</th><th scope="col">Tiến độ 4 bước</th><th scope="col">Cập nhật</th><th scope="col" class="ho-cell" aria-label="Bàn giao: Web, GitHub, ZIP, HDSD">${handoverHead()}</th><th scope="col" class="next-cell">Việc tiếp theo</th></tr></thead>
<tbody>${rows || '<tr><td colspan="6" class="muted">Không có dự án khớp bộ lọc.</td></tr>'}</tbody></table></div>`;
}

export function renderProjects(list: ProjectSummary[], v: ProjectsViewState, now: Date): string {
  const head = (sub: string, extra = '') => `<div class="hd"><div><h1>Tất cả dự án</h1><p class="sub">${sub}</p></div><div class="acts">${extra}<button type="button" class="cta" data-action="new">${icon('plus')}Dự án mới</button></div></div>`;
  if (!list.length) {
    return `<section class="projects empty">${head('Chưa có dự án AIPSO nào trên máy.')}${box('Bắt đầu', 'folder', `<p>Chưa có dự án AIPSO nào trên máy. Bấm <b>Dự án mới</b> để bắt đầu từ tài liệu yêu cầu hoặc bộ tri thức.</p><button type="button" class="cta" data-action="new">${icon('plus')}Dự án mới</button>`)}</section>`;
  }
  const layout = v.layout ?? 'cards';
  const sort = v.sort ?? 'updated';
  const groups = new Map(list.map((p) => [p.id, groupOf(p)]));
  const count = (f: (g: Group) => boolean) => list.filter((p) => f(groups.get(p.id)!)).length;
  const n = { running: count((g) => g === 'running'), waiting: count((g) => g === 'waiting'), paused: count((g) => g === 'paused'), done: count((g) => g === 'done'), missing: count((g) => g === 'missing') };
  const tokens = list.reduce((a, p) => a + (p.stats?.tokens ?? 0), 0);
  const tasks = list.reduce((a, p) => [a[0]! + (p.stats?.tasksDone ?? 0), a[1]! + (p.stats?.tasksTotal ?? 0)], [0, 0]);
  const pushed = list.filter((p) => p.stats?.github).length;
  const sub = `${list.length} dự án trên máy · 0 web đang chạy · ${n.running} đang chạy · ${n.waiting} chờ bạn · ${n.paused} tạm dừng`;
  const band = kband([
    ['Dự án', String(list.length), n.missing ? `${n.missing} mất thư mục` : `${pushed} đã đẩy GitHub`],
    ['Đang chạy', String(n.running), 'đội Agent đang làm'],
    ['Chờ bạn', String(n.waiting), 'duyệt hoặc quyết phiếu'],
    ['Tạm dừng', String(n.paused), 'gồm lần chạy lỗi'],
    ['Xong khung', String(n.done), 'khung chạy được'],
    ['Task build', tasks[1] ? `${tasks[0]} / ${tasks[1]}` : '–', `${tokensShort(tokens)} token đã dùng`],
  ]);
  const pills = FILTERS.filter(([id, , , f]) => ALWAYS.has(id) || count(f) > 0)
    .map(([id, label, tone, f]) => {
      const off = id === 'web' ? ' disabled title="Chưa có: web chạy ở bước Build đủ chức năng"' : '';
      return `<button type="button" class="pill${tone ? ` dot-${tone}` : ''}" data-filter="${id}" aria-pressed="${v.filter === id}"${off}>${label} <b>${count(f)}</b></button>`;
    })
    .join('');
  const pass = FILTERS.find(([id]) => id === v.filter)?.[3] ?? (() => true);
  const q = fold(v.query.trim());
  const shown = list
    .filter((p) => pass(groups.get(p.id)!) && (!q || fold(p.name).includes(q) || fold(p.dir).includes(q) || fold(p.detail ?? '').includes(q)))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name, 'vi') : sort === 'status' ? ORDER[groups.get(a.id)!] - ORDER[groups.get(b.id)!] || b.updatedAt.localeCompare(a.updatedAt) : b.updatedAt.localeCompare(a.updatedAt)));
  const sortSel = `<label class="psort"><span class="sr-only">Sắp xếp</span><select data-psort>${([['updated', 'Mới cập nhật'], ['status', 'Cần bạn trước'], ['name', 'Tên A–Z']] as const).map(([k, l]) => `<option value="${k}"${k === sort ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const layoutSeg = `<span class="seg2" role="group" aria-label="Kiểu xem"><button type="button" data-layout="orbit" aria-pressed="${layout === 'orbit'}"${layout === 'orbit' ? ' class="on"' : ''}>${icon('target')}Quỹ đạo</button><button type="button" data-layout="cards" aria-pressed="${layout === 'cards'}"${layout === 'cards' ? ' class="on"' : ''}>${icon('layers')}Thẻ</button><button type="button" data-layout="table" aria-pressed="${layout === 'table'}"${layout === 'table' ? ' class="on"' : ''}>${icon('list')}Bảng</button></span>`;
  const sel = shown.find((p) => p.id === v.selected) ?? shown.find((p) => groups.get(p.id) === 'waiting') ?? shown[0];
  const main = layout === 'orbit'
    ? `<section class="orbit-glass">${orbitSvg(shown, sel)}${orbitDetail(sel, now)}</section>${orbitList(shown, sel)}`
    : layout === 'table'
    ? box('Danh sách dự án', 'folder', tableView(shown, now), { body: 'flush', right: `<span class="small muted">${shown.length} / ${list.length} dự án</span>` })
    : shown.length ? `<div class="pcards">${shown.map((p) => card(p, now)).join('')}</div>` : box('Danh sách dự án', 'folder', '<p class="muted">Không có dự án khớp bộ lọc.</p>');
  // Cột phải: việc cần bạn, hoạt động gần đây, dự án đang ở bước nào.
  const need = list.filter((p) => ['waiting', 'paused', 'missing'].includes(groups.get(p.id)!)).sort((a, b) => ORDER[groups.get(a.id)!] - ORDER[groups.get(b.id)!]);
  const needBox = box('Cần bạn xử lý', 'bell', need.length
    ? need.map((p) => { const [tone, label] = statusChip(p); return `<div class="need"><span class="sic ${tone}">${icon(tone === 'blue' ? 'bell' : 'alert')}</span><div><b class="small">${esc(p.name)}</b><div class="small muted">${esc(label)}</div></div><span class="row-actions">${nextAction(p)}</span></div>`; }).join('')
    : `<p class="ok small">${icon('check')} Không có dự án nào chờ bạn.</p>`, { body: 'tight', right: `<span class="chip ${need.length ? 'warn' : 'pos'}">${need.length}</span>` });
  const recent = list.filter((p) => p.lastRun).sort((a, b) => b.lastRun!.at.localeCompare(a.lastRun!.at)).slice(0, 5);
  const RUN: Record<string, [string, string]> = { done: ['pos', 'xong'], running: ['blue', 'đang chạy'], paused: ['warn', 'tạm dừng'], failed: ['neg', 'lỗi'] };
  const recentBox = box('Hoạt động gần đây', 'clock', recent.length
    ? recent.map((p) => { const [t, l] = RUN[p.lastRun!.status] ?? ['', p.lastRun!.status]; return `<div class="ev2"><i class="dot ${t}"></i><span class="small"><b>${esc(p.name)}</b> · lần chạy ${l}</span><span class="small muted">${ago(p.lastRun!.at, now)}</span></div>`; }).join('')
    : '<p class="small muted">Chưa có lần chạy nào.</p>', { body: 'tight' });
  const atStep = [1, 2, 3, 4].map((i) => list.filter((p) => p.steps && p.status !== 'done' && p.status !== 'missing' && stepNo(p) === i).length);
  const stepRows = [...STEPS.map((s, i) => [STEP_SHORT[s], atStep[i]!] as const), ['Xong khung', n.done] as const];
  const max = Math.max(1, ...stepRows.map(([, c]) => c));
  const stepBox = box('Dự án theo bước', 'chart', `<ul class="hbars">${stepRows.map(([l, c]) => `<li><span class="small">${l}</span><span class="track"><span class="fill" data-w="${c ? Math.max(4, Math.round((c / max) * 100)) : 0}"></span></span><span class="num small">${c}</span></li>`).join('')}</ul>`, { body: 'tight' });
  const ringCount = RING_R.map((_, i) => list.filter((p) => p.steps && p.status !== 'missing' && ringOf(p) === i).length);
  const sumBox = box('Trên máy này', 'chart', `<div class="osum"><b class="big">${list.length}</b><span class="small muted">dự án · ${tokensShort(tokens)} token · ${pushed} đã đẩy GitHub</span></div>
<ul class="olegend">${RING_LABEL.map((l, i) => `<li><i class="r${i}"></i><span class="small">${l}</span><b class="num small">${ringCount[i]}</b></li>`).join('')}</ul>`, { body: 'tight' });
  const side = layout === 'orbit' ? `${sumBox}${needBox}${recentBox}` : `${needBox}${recentBox}${stepBox}`;
  return `<section class="projects${layout === 'orbit' ? ' orbit-mode' : ''}">
${head(sub, layoutSeg)}
${layout === 'orbit' ? '' : `<section class="box mb">${band}</section>`}
<div class="toolbar"><div class="filters" role="group" aria-label="Lọc theo trạng thái">${pills}</div>
<div class="tools-r"><label class="search">${icon('search')}<span class="sr-only">Tìm dự án</span><input type="search" data-search placeholder="Tìm theo tên, chức năng…" value="${esc(v.query)}"></label>${sortSel}</div></div>
<div class="grid-side"><div class="stackv">${main}<p class="small muted">${icon('help')} ${layout === 'orbit' ? 'Bấm hành tinh hoặc tên dự án để xem chi tiết.' : 'Bấm tên dự án để mở thư mục.'} Mỗi dự án lưu lịch sử trong .aipso/ của chính nó và có bản sao lưu trên máy.</p></div>
<div class="stackv">${side}</div></div>
</section>`;
}

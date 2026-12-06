// Màn M0 (Tất cả dự án, UC-03) theo mockup docs/mockups/extension/M0.png. Chỉ import kiểu để webview không phải gộp zod.
import type { PipelineStep, ProjectSummary, StepState } from '@aipco/contracts';
import { icon } from './art.js';
import { esc } from './team-view.js';

export type ProjectFilter = 'all' | 'web' | 'running' | 'waiting' | 'paused' | 'done' | 'missing';
export interface ProjectsViewState {
  filter: ProjectFilter;
  query: string;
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
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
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

/** Bốn nút bàn giao theo mockup; chưa có thì tắt kèm lý do (Web, ZIP, HDSD có ở bước Build; GitHub ở màn GitHub). */
function handover(): string {
  const off = (name: string, label: string, why: string) => `<button type="button" class="ic sm" disabled title="${esc(why)}" aria-label="${esc(`${label}: ${why}`)}">${icon(name)}</button>`;
  return [
    off('rocket', 'Mở web', 'Chưa có: web chạy được ở bước Build đủ chức năng'),
    off('cloud', 'GitHub', 'Chưa có: đẩy GitHub ở màn GitHub'),
    off('down', 'Xuất ZIP', 'Chưa có: xuất ZIP ở bước Build đủ chức năng'),
    off('file', 'HDSD', 'Chưa có: HDSD viết ở bước Build đủ chức năng'),
  ].join('');
}

/** Menu "…": mở thư mục, gỡ khỏi danh sách (thư mục mất: khôi phục, tìm lại). */
function more(p: ProjectSummary): string {
  const items =
    p.status === 'missing'
      ? [p.hasBackup ? btn('restore', p.id, 'Khôi phục') : '', btn('relocate', p.id, 'Tìm lại'), btn('remove', p.id, 'Gỡ khỏi danh sách')]
      : [btn('open', p.id, 'Mở thư mục'), btn('remove', p.id, 'Gỡ khỏi danh sách')];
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

export function renderProjects(list: ProjectSummary[], v: ProjectsViewState, now: Date): string {
  const head = (sub: string) => `<div class="hd"><div><h1>Tất cả dự án</h1><p class="sub">${sub}</p></div><div class="acts"><button type="button" class="cta" data-action="new">${icon('plus')}Dự án mới</button></div></div>`;
  if (!list.length) {
    return `<section class="projects empty">${head('Chưa có dự án AIPSO nào trên máy.')}<p>Chưa có dự án AIPSO nào trên máy. Bấm <b>Dự án mới</b> để bắt đầu từ tài liệu yêu cầu hoặc bộ tri thức.</p></section>`;
  }
  const groups = new Map(list.map((p) => [p.id, groupOf(p)]));
  const count = (f: (g: Group) => boolean) => list.filter((p) => f(groups.get(p.id)!)).length;
  const sub = `${list.length} dự án trên máy · 0 web đang chạy · ${count((g) => g === 'running')} đang chạy · ${count((g) => g === 'waiting')} chờ bạn · ${count((g) => g === 'paused')} tạm dừng`;
  const pills = FILTERS.filter(([id, , , f]) => ALWAYS.has(id) || count(f) > 0)
    .map(([id, label, tone, f]) => {
      const off = id === 'web' ? ' disabled title="Chưa có: web chạy ở bước Build đủ chức năng"' : '';
      return `<button type="button" class="pill${tone ? ` dot-${tone}` : ''}" data-filter="${id}" aria-pressed="${v.filter === id}"${off}>${label} <b>${count(f)}</b></button>`;
    })
    .join('');
  const pass = FILTERS.find(([id]) => id === v.filter)?.[3] ?? (() => true);
  const q = fold(v.query.trim());
  const shown = list.filter((p) => pass(groups.get(p.id)!) && (!q || fold(p.name).includes(q) || fold(p.dir).includes(q) || fold(p.detail ?? '').includes(q)));
  const rows = shown
    .map((p) => {
      const [tone, label] = statusChip(p);
      const name = p.status === 'missing' ? `<b>${esc(p.name)}</b>` : `<button type="button" class="name" data-action="open" data-id="${esc(p.id)}" title="Mở thư mục ${esc(p.dir)}">${esc(p.name)}</button>`;
      const run = p.lastRun ? `<br><span class="small muted">${num(p.lastRun.tokens)} token</span>` : '';
      return `<tr><th scope="row">${name}<div class="small muted">${esc(p.detail ?? 'Chưa phân tích')}</div><div class="small muted path">${esc(p.dir)}</div></th>
<td><span class="chip soft ${tone}"><i class="dot"></i>${esc(label)}</span></td><td>${progress(p)}</td>
<td class="col-model"><span class="muted" title="Model đang chọn theo từng Agent trong Cài đặt; chưa lưu riêng cho từng dự án">Theo cài đặt</span></td>
<td>${ago(p.updatedAt, now)}${run}</td><td class="right"><div class="row-actions"><span class="handover">${handover()}</span>${nextAction(p)}${more(p)}</div></td></tr>`;
    })
    .join('');
  return `<section class="projects">
${head(sub)}
<div class="toolbar"><div class="filters" role="group" aria-label="Lọc theo trạng thái">${pills}</div>
<label class="search">${icon('search')}<span class="sr-only">Tìm dự án</span><input type="search" data-search placeholder="Tìm theo tên, chức năng…" value="${esc(v.query)}"></label></div>
<div class="scroll"><table class="grid"><thead><tr><th scope="col">Dự án</th><th scope="col">Trạng thái</th><th scope="col">Tiến độ 4 bước</th><th scope="col" class="col-model">Model</th><th scope="col">Cập nhật</th><th scope="col" class="right">Web · GitHub · ZIP · HDSD</th></tr></thead>
<tbody>${rows || '<tr><td colspan="6" class="muted">Không có dự án khớp bộ lọc.</td></tr>'}</tbody></table></div>
<p class="small muted">Bấm tên dự án để mở thư mục của dự án đó. Mỗi dự án lưu lịch sử trong .aipso/ của chính nó và có bản sao lưu trên máy.</p>
</section>`;
}

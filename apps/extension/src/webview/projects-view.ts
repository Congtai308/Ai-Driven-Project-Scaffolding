// Màn M0 (Tất cả dự án, UC-03). Chỉ import kiểu để webview không phải gộp zod.
import type { AipsoProjectStatus, ProjectSummary, StepState } from '@aipco/contracts';
import { esc } from './team-view.js';

export type ProjectFilter = 'all' | 'running' | 'waiting' | 'paused' | 'done' | 'missing';
export interface ProjectsViewState {
  filter: ProjectFilter;
  query: string;
}

const STATUS: Record<AipsoProjectStatus, [string, string]> = {
  new: ['info', 'Chờ bạn'],
  running: ['warn', 'Đang chạy'],
  paused: ['missing', 'Tạm dừng'],
  done: ['ok', 'Xong khung'],
  failed: ['missing', 'Lỗi'],
  missing: ['missing', 'Mất thư mục'],
};
const FILTERS: [ProjectFilter, string, (s: AipsoProjectStatus) => boolean][] = [
  ['all', 'Tất cả', () => true],
  ['running', 'Đang chạy', (s) => s === 'running'],
  ['waiting', 'Chờ bạn', (s) => s === 'new' || s === 'failed'],
  ['paused', 'Tạm dừng', (s) => s === 'paused'],
  ['done', 'Xong khung', (s) => s === 'done'],
  ['missing', 'Mất thư mục', (s) => s === 'missing'],
];
/** Nút việc tiếp theo trạng thái. */
const NEXT_ACTION: Partial<Record<AipsoProjectStatus, string>> = { paused: 'resume', new: 'propose', failed: 'resume', done: 'build' };
const STEPS = ['analyze', 'design', 'scaffold', 'build'] as const;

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
  return `<div class="segs" role="img" aria-label="Xong ${done}/4 bước">${STEPS.map((s) => seg(p.steps![s])).join('')}</div><span class="muted">Xong ${done}/4 bước</span>`;
}

const btn = (action: string, id: string, text: string, cls = '') => `<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}">${esc(text)}</button>`;

function actions(p: ProjectSummary): string {
  if (p.status === 'missing') {
    return [p.hasBackup ? btn('restore', p.id, 'Khôi phục', 'primary') : '', btn('relocate', p.id, 'Tìm lại'), btn('remove', p.id, 'Gỡ khỏi danh sách')].join('');
  }
  const next = NEXT_ACTION[p.status];
  return [next && p.next ? btn(next, p.id, p.next, 'primary') : '', btn('open', p.id, 'Mở thư mục')].join('');
}

export function renderProjects(list: ProjectSummary[], v: ProjectsViewState, now: Date): string {
  if (!list.length) {
    return `<section class="projects empty"><p>Chưa có dự án AIPSO nào trên máy.</p><button type="button" class="primary" data-action="new">+ Dự án mới</button></section>`;
  }
  const count = (f: (s: AipsoProjectStatus) => boolean) => list.filter((p) => f(p.status)).length;
  const head = `${list.length} dự án trên máy · ${count((s) => s === 'running')} đang chạy · ${count((s) => s === 'new' || s === 'failed')} chờ bạn · ${count((s) => s === 'paused')} tạm dừng`;
  const chips = FILTERS.filter(([id, , f]) => id === 'all' || count(f) > 0)
    .map(([id, label, f]) => `<button type="button" class="filter" data-filter="${id}" aria-pressed="${v.filter === id}">${label} <b>${count(f)}</b></button>`)
    .join('');
  const pass = FILTERS.find(([id]) => id === v.filter)?.[2] ?? (() => true);
  const q = fold(v.query.trim());
  const shown = list.filter((p) => pass(p.status) && (!q || fold(p.name).includes(q) || fold(p.dir).includes(q)));
  const rows = shown
    .map((p) => {
      const [cls, label] = STATUS[p.status];
      const run = p.lastRun ? ` · ${num(p.lastRun.tokens)} token` : '';
      return `<tr><th scope="row"><b>${esc(p.name)}</b><br><span class="muted path">${esc(p.dir)}</span></th><td><span class="chip ${cls}">${label}</span></td><td>${progress(p)}</td><td>${ago(p.updatedAt, now)}<span class="muted">${run}</span></td><td class="row-actions">${actions(p)}</td></tr>`;
    })
    .join('');
  return `<section class="projects">
<div class="actions"><p class="muted">${head}</p><button type="button" class="primary" data-action="new">+ Dự án mới</button></div>
<div class="toolbar"><div class="filters" role="group" aria-label="Lọc theo trạng thái">${chips}</div>
<label class="search"><span class="sr-only">Tìm dự án</span><input type="search" data-search placeholder="Tìm theo tên, thư mục…" value="${esc(v.query)}"></label></div>
<div class="scroll"><table><thead><tr><th scope="col">Dự án</th><th scope="col">Trạng thái</th><th scope="col">Tiến độ 4 bước</th><th scope="col">Cập nhật</th><th scope="col"><span class="sr-only">Thao tác</span></th></tr></thead>
<tbody>${rows || '<tr><td colspan="5" class="muted">Không có dự án khớp bộ lọc.</td></tr>'}</tbody></table></div>
<p class="muted">Mỗi dự án lưu lịch sử trong .aipso/ của chính nó và có bản sao trên máy sau mỗi lần chạy.</p>
</section>`;
}

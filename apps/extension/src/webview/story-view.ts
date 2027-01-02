// Màn M6 Story (S2-160, mẫu H1 đã duyệt): thành phố sáng đèn, mỗi nhóm một tòa nhà, mỗi story một ô cửa sổ;
// một con số thời gian AI làm (không tính lúc chờ); chi tiết lần chạy và việc AI tự quyết gập sẵn. Chỉ import kiểu.
import type { StoryGroup, StoryRun, StoryView } from '@aipco/contracts';
import { icon } from './art.js';
import { esc } from './team-view.js';

const PAUSE: Record<string, string> = { review: 'Chờ bạn duyệt', tickets: 'Còn phiếu', user: 'Bạn tạm dừng', ai: 'AI chưa sẵn sàng', budget: 'Hết ngân sách', env: 'Máy chưa sẵn sàng', fix: 'Cần bạn xem lỗi' };
/** Lý do tạm dừng tính là "cần bạn". */
const NEEDS_YOU = new Set(['review', 'tickets', 'user', 'env', 'fix']);

const p2 = (n: number) => String(n).padStart(2, '0');
const hm = (iso: string) => { const d = new Date(iso); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const day = (iso: string) => { const d = new Date(iso); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`; };
/** Số story hiện sẵn trên mỗi tòa nhà; còn lại gập (dự án lớn không kéo quá dài). */
const SHOWN = 5;
/** Phút để hiện: chưa đo là "–", có làm nhưng dưới 1 phút là "<1". */
const mins = (m: number | null) => (m === null ? '–' : m > 0 && m < 1 ? '&lt;1' : String(Math.round(m)));

/** Mỗi story một ô cao bằng nhau (tối đa 2 dòng, đủ chữ ở title); quá SHOWN thì ẩn tới khi bấm +N. */
const items = (stories: string[]) => stories.map((s, i) => `<li title="${esc(s)}"${i >= SHOWN ? ' class="x"' : ''}><span>${esc(s)}</span></li>`).join('');

function tower(g: StoryGroup, at: (iso: string) => string): string {
  const when = g.state === 'done' ? (g.doneAt ? at(g.doneAt) : 'XONG') : g.state === 'live' ? 'ĐANG LÀM' : 'CHƯA';
  return `<article class="sc-tw ${g.state}"><span class="sc-when">${when}</span><span class="sc-mast" aria-hidden="true"></span><div class="sc-body"><ul>${items(g.stories)}</ul>${g.stories.length > SHOWN ? `<button type="button" class="sc-more" data-action="story.more" aria-expanded="false" data-more="+${g.stories.length - SHOWN} story">+${g.stories.length - SHOWN} story</button>` : ''}</div><h3>${esc(g.name)}</h3></article>`;
}

function runRow(r: StoryRun, at: (iso: string) => string): string {
  const [k, label] = r.status === 'done' ? ['d', 'Xong'] : r.status === 'failed' ? ['f', 'Lỗi'] : r.status === 'running' ? ['l', 'Đang làm'] : ['w', PAUSE[r.pauseReason ?? ''] ?? 'Tạm dừng'];
  return `<li><b>Lần ${r.n}</b><time>${at(r.startedAt)}</time><span class="w">${esc(r.label)}</span><span class="m">${mins(r.activeMinutes)} phút</span><em class="${k}">${label}</em></li>`;
}

const fold = (title: string, body: string) => `<details class="sc-fold"><summary>${title}</summary>${body}</details>`;

export function renderStory(v: StoryView | null): string {
  if (!v) {
    return `<section class="story"><div class="hd"><div><h1>Story</h1><p class="sub">Chọn một dự án để xem các chức năng đã làm xong lúc nào.</p></div></div><button type="button" data-screen="M0">${icon('folder')}Mở danh sách dự án</button></section>`;
  }
  const total = v.groups.reduce((a, g) => a + g.stories.length, 0);
  const doneCount = v.groups.filter((g) => g.state === 'done').reduce((a, g) => a + g.stories.length, 0);
  const runs = [...v.runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const you = runs.filter((r) => r.status === 'paused' && NEEDS_YOU.has(r.pauseReason ?? '')).length;
  const live = v.groups.filter((g) => g.state === 'live').map((g) => g.name);
  const last = runs.at(-1);
  // Làm qua nhiều ngày thì giờ phải kèm ngày.
  const days = new Set([...runs.map((r) => day(r.startedAt)), ...v.groups.flatMap((g) => (g.doneAt ? [day(g.doneAt)] : []))]);
  const at = (iso: string) => (days.size > 1 ? `${day(iso)} ${hm(iso)}` : hm(iso));
  const end = v.groups.map((g) => g.doneAt ?? '').sort().at(-1);
  const sub = v.built
    ? `Web đã làm xong${end ? `, lúc ${at(end)}` : ''}`
    : live.length ? `AI đang làm nhóm ${live.join(', ')}` : last?.status === 'running' ? 'Đội Agent đang làm' : 'Chưa làm đủ chức năng';
  const stat = (b: string, t: string) => `<li><b>${b}</b>${t}</li>`;
  const city = v.groups.length ? `<div class="sc-city">${v.groups.map((g) => tower(g, at)).join('')}</div>` : '<p class="sc-none" role="status">Chưa có danh sách chức năng. Đội Agent đọc yêu cầu xong thì các tòa nhà hiện ở đây.</p>';
  const auto = v.assumptions.map((a) => {
    const cut = a.indexOf(': ');
    return cut > 0 ? `<li><b>${esc(a.slice(0, cut))}</b><span>${esc(a.slice(cut + 2))}</span></li>` : `<li><b>${esc(a)}</b></li>`;
  }).join('');
  return `<section class="story sc"><div class="hd"><div><h1>Story · ${esc(v.project)}</h1><p class="sub">${esc(sub)}</p></div>${v.built ? `<div class="acts"><button type="button" class="cta" data-action="story.open">${icon('play')}Chạy thử web</button></div>` : ''}</div>
<div class="box sc-card"><div class="sc-stats"><div class="sc-time"><b>${mins(v.activeMinutes)}</b><span>phút<br>${v.activeMinutes === null ? 'chưa đo được' : doneCount ? `làm xong ${doneCount} story` : 'AI đã làm việc'}</span></div><ul>${stat(`${doneCount}/${total}`, 'story')}${stat(String(runs.length), 'lần chạy')}${stat(String(you), 'lần cần bạn')}${stat(String(v.summary.retries), 'làm lại')}</ul></div>
${v.built && v.groups.length ? `<p class="sc-done">✓ Đã ghép ${v.groups.length} nhóm chức năng thành một web chạy được</p>` : ''}${city}</div>
${runs.length ? fold(`Chi tiết ${runs.length} lần chạy`, `<ol class="sc-runs">${runs.map((r) => runRow(r, at)).join('')}</ol>`) : ''}
${v.assumptions.length ? fold(`${v.assumptions.length} việc AI tự quyết thay bạn`, `<ul class="sc-auto">${auto}</ul>`) : ''}</section>`;
}

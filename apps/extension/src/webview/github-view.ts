// Màn M5 (GitHub) theo mockup docs/mockups/extension/M5.png. Chỉ import kiểu để webview không phải gộp zod.
import type { GithubView, ProjectSummary } from '@aipco/contracts';
import { avatar, icon } from './art.js';
import { box } from './frame.js';
import { px } from './pixel-icons.js';
import { folderMark, statusChip } from './projects-view.js';
import { esc } from './team-view.js';

function ago(iso: string, now: Date): string {
  const min = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(min)) return '';
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min} phút`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} giờ` : `${Math.round(h / 24)} ngày`;
}

/** Topics mặc định khi người dùng chưa đặt (khớp TOPICS trong github/push.ts). */
const DEFAULT_TOPICS = ['aipso-generated', 'react', 'nestjs', 'postgresql', 'prisma', 'typescript'];

/** Avatar commit theo loại việc: khung (Scaffold), build/ghép (Build), còn lại Agent tổng. */
function commitAgent(subject: string): string {
  if (/^chore: khung/.test(subject)) return 'scaffold';
  if (/^(feat|merge|chore\(build\)|chore\(shared\))/.test(subject)) return 'build';
  return 'orchestrator';
}

export type GhFilter = 'all' | 'pushed' | 'local';

/**
 * Trang đầu của M5: mọi dự án trên máy và repo GitHub của từng dự án (đã đẩy / chưa đẩy).
 * Bấm Quản lý thì mở M5 của đúng dự án đó (projects.action github).
 */
export function renderGithubHome(list: ProjectSummary[], filter: GhFilter, now: Date): string {
  const pushed = list.filter((p) => p.stats?.github);
  const nLocal = list.length - pushed.length;
  const head = `<div class="hd"><div><h1>GitHub <span class="chip lock-c">${icon('lock')}Riêng tư</span></h1></div></div>`;
  if (!list.length) {
    return `<section class="gh gh-home">${head}${box('Dự án trên GitHub', 'cloud', `<p>Chưa có dự án AIPSO nào trên máy. Dựng khung xong thì đẩy lên GitHub ở đây.</p><button type="button" class="cta" data-screen="M1">${icon('plus')}Dự án mới</button>`)}</section>`;
  }
  const band = `<dl class="kband" data-n="3"><div class="kb-i"><dt>Dự án</dt><dd class="v2">${list.length}</dd></div><div class="kb-i"><dt>Đã đẩy lên GitHub</dt><dd class="v2 ok">${pushed.length}</dd></div><div class="kb-i"><dt>Chưa đẩy</dt><dd class="v2">${nLocal}</dd></div></dl>`;
  const pills = ([['all', 'Tất cả', list.length, ''], ['pushed', 'Đã đẩy', pushed.length, ' dot-pos'], ['local', 'Chưa đẩy', nLocal, ' dot-warn']] as const)
    .map(([id, label, n, cls]) => `<button type="button" class="pill${cls}" data-ghf="${id}" aria-pressed="${filter === id}">${label} <b>${n}</b></button>`).join('');
  const shown = list
    .filter((p) => (filter === 'pushed' ? !!p.stats?.github : filter === 'local' ? !p.stats?.github : true))
    .sort((a, b) => Number(!!b.stats?.github) - Number(!!a.stats?.github) || b.updatedAt.localeCompare(a.updatedAt));
  const rows = shown.map((p) => {
    const [tone, label] = statusChip(p);
    const repo = p.stats?.github;
    const lost = p.status === 'missing';
    const noKhung = !repo && p.steps?.scaffold !== 'done';
    const act = lost
      ? '<span class="small muted">Mất thư mục</span>'
      : noKhung
        ? `<button type="button" class="sm" disabled title="Chưa có khung project: đẩy được sau bước Dựng khung">${icon('upload')}Chưa có khung</button>`
        : `<button type="button" class="sm${repo ? '' : ' cta'}" data-action="github" data-id="${esc(p.id)}">${repo ? `${icon('sliders')}Quản lý` : `${icon('upload')}Đẩy lên GitHub`}</button>`;
    return `<tr><th scope="row"><div class="proj"><span class="proj-ic">${icon('folder')}</span><div class="proj-t"><b>${esc(p.name)}</b><div class="small muted"><span class="path" title="${esc(p.dir)}">${esc(p.dir)}</span> · cập nhật ${ago(p.updatedAt, now)} trước</div></div></div></th>
<td><div class="gh-st">${repo ? `<span class="chip pos" title="${esc(repo)}">${icon('branch')}${esc(repo)}</span>` : '<span class="chip warn">Chưa đẩy</span>'}<span class="chip soft ${tone}"><i class="dot"></i>${esc(label)}</span></div></td><td class="right">${act}</td></tr>`;
  }).join('');
  const table = `<div class="table-wrap"><table class="mt gh-repos"><thead><tr><th scope="col">Dự án</th><th scope="col">Repo · trạng thái dự án</th><th scope="col" class="right"><span class="sr-only">Thao tác</span></th></tr></thead>
<tbody>${rows || '<tr><td colspan="3" class="muted">Không có dự án khớp bộ lọc.</td></tr>'}</tbody></table></div>`;
  return `<section class="gh gh-home">${head}
<section class="box mb">${band}</section>
<div class="toolbar"><div class="filters" role="group" aria-label="Lọc theo GitHub">${pills}</div></div>
${box('Dự án trên GitHub', 'cloud', table, { body: 'flush', right: `<span class="small muted">${shown.length} / ${list.length} dự án</span>` })}
<p class="small muted">${icon('help')} Đẩy lên GitHub được sau bước Dựng khung. Mỗi dự án một repo riêng tư, tên dạng &lt;tên-dự-án&gt;-aipso.</p>
</section>`;
}

/** Khung chỉ có nhánh chính (build lần lượt): main là đường ngang, mỗi commit một chấm (tối đa 12, dư ghi "+n"). */
function mainOnly(g: NonNullable<GithubView['git']>, top: number): string {
  const n = g.branches.find((b) => b.current)?.commits ?? g.commits.length;
  const k = Math.min(Math.max(n, 1), 12);
  const dots = Array.from({ length: k }, (_, j) => {
    const x = Math.round(k === 1 ? 360 : 40 + (600 * j) / (k - 1));
    const c = [...g.commits].reverse()[n - k + j];
    return `<circle cx="${x}" cy="${top}" r="${j === k - 1 ? 7 : 6}"><title>${esc(c ? `${c.hash} ${c.subject}` : g.branch)}</title></circle>`;
  }).join('');
  const more = n > 12 ? `<text class="more" x="20" y="${top + 26}">+${n - 12} commit trước</text>` : '';
  return `<svg class="ggraph" viewBox="0 0 700 ${top + 40}" role="img" aria-label="Đồ thị nhánh: chỉ có nhánh ${esc(g.branch)}, ${n} commit"><g class="main"><line x1="20" y1="${top}" x2="690" y2="${top}"/>${dots}<text x="20" y="${top - 12}">${esc(g.branch)}</text><text class="more" x="690" y="${top - 12}" text-anchor="end">${n} commit · build lần lượt, không tách nhánh</text></g>${more}</svg>`;
}

/**
 * Đồ thị nhánh (M5 bản 4): main là đường ngang; mỗi nhánh module một làn, tách ra rồi ghép lại theo thứ tự ghép
 * (BranchCheck), chưa ghép thì chạy tới cuối. Không theo giờ thật. Tối đa 6 chấm, dư ghi "+n"; có vòng sửa thì chấm cuối rỗng.
 */
export function gitGraph(g: NonNullable<GithubView['git']>, checks: GithubView['checks']): string {
  const lanes: { name: string; commits: number; merged: boolean; rounds: number; g4: boolean | null }[] = [];
  for (const c of checks) {
    const b = g.branches.find((x) => x.name === c.branch);
    lanes.push({ name: c.branch, commits: b?.commits ?? Math.max(1, c.tasks.length), merged: true, rounds: c.rounds, g4: c.g4 });
  }
  for (const b of g.branches) if (b.name.startsWith('mod/') && !lanes.some((l) => l.name === b.name)) lanes.push({ name: b.name, commits: b.commits, merged: b.merged, rounds: 0, g4: null });
  const top = 28;
  if (!lanes.length) return mainOnly(g, top);
  const h = 64 + lanes.length * 42;
  const body = lanes.map((l, i) => {
    const y = 70 + i * 42;
    const f = 40 + i * 28;
    const m = Math.min(640, 250 + i * 120);
    const end = l.merged ? m - 40 : 680;
    const path = `M${f},${top} C${f + 20},${top} ${f + 20},${y} ${f + 40},${y} L${end},${y}${l.merged ? ` C${m - 20},${y} ${m - 20},${top} ${m},${top}` : ''}`;
    const k = Math.min(l.commits, 6);
    const x0 = f + 60;
    const x1 = l.merged ? m - 60 : 640;
    const dots = Array.from({ length: k }, (_, j) => {
      const x = Math.round(k === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * j) / (k - 1));
      const redo = l.rounds > 0 && j === k - 1;
      return `<circle class="dot${redo ? ' redo' : ''}" cx="${x}" cy="${y}" r="5"><title>${esc(l.name)}${redo ? ' · commit làm lại' : ''}</title></circle>`;
    }).join('');
    const more = l.commits > 6 ? `<text class="more" x="${x1 + 12}" y="${y + 4}">+${l.commits - 6}</text>` : '';
    const note = l.g4 === null ? (l.merged ? 'đã ghép' : 'chưa ghép') : `G4 ${l.g4 ? 'đạt' : 'trượt'}${l.rounds ? ` · ${l.rounds} lần làm lại` : ''}`;
    return `<g class="lane c${i % 4}"><path d="${path}"/>${dots}${more}<text x="${f + 46}" y="${y - 9}">${esc(l.name)} · ${esc(note)}</text>${l.merged ? `<circle class="merge" cx="${m}" cy="${top}" r="7"><title>Ghép ${esc(l.name)} vào main</title></circle>` : ''}</g>`;
  }).join('');
  return `<svg class="ggraph" viewBox="0 0 700 ${h}" role="img" aria-label="Đồ thị nhánh: ${lanes.length} nhánh module"><g class="main"><line x1="20" y1="${top}" x2="690" y2="${top}"/><circle cx="20" cy="${top}" r="6"><title>main</title></circle><text x="20" y="${top - 12}">main</text></g>${body}</svg>`;
}

/** Tuyến commit (R3): mỗi commit một ga mang avatar Agent làm commit đó, cũ bên trái, mới bên phải; tối đa 8 ga. */
export function commitLine(g: NonNullable<GithubView['git']>): string {
  const list = [...g.commits].slice(0, 8).reverse();
  if (!list.length) return '<p class="muted small">Chưa có commit.</p>';
  return `<ol class="metro" aria-label="Tuyến commit trên ${esc(g.branch)}">${list.map((c) => `<li title="${esc(c.subject)}">${avatar(commitAgent(c.subject), 28)}<code>${esc(c.hash)}</code><span class="small ell">${esc(c.subject.replace(/^[a-z]+(\([^)]*\))?:\s*/, ''))}</span></li>`).join('')}</ol>`;
}

/** Nhịp commit (R3): ô theo ngày, 7 hàng × số tuần gần nhất (tối đa 20), đậm theo số commit trong ngày. */
export function commitHeat(g: NonNullable<GithubView['git']>, now: Date): string {
  const day = (d: Date) => Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86400000);
  const today = day(now);
  const weeks = 20;
  const start = today - (weeks * 7 - 1);
  const count = new Map<number, number>();
  for (const c of g.commits) { const d = day(new Date(c.at)); if (Number.isFinite(d) && d >= start && d <= today) count.set(d, (count.get(d) ?? 0) + 1); }
  const max = Math.max(1, ...count.values());
  const cells = Array.from({ length: weeks * 7 }, (_, i) => { const n = count.get(start + i) ?? 0; return `<i class="h${n ? Math.min(4, Math.ceil((n / max) * 4)) : 0}"${n ? ` title="${n} commit"` : ''}></i>`; }).join('');
  const real = `<div class="heat20" role="img" aria-label="${g.commits.length} commit trong ${weeks} tuần gần nhất">${cells}</div><p class="small muted">${weeks} tuần gần nhất · đậm = nhiều commit trong ngày</p>`;
  return `<div class="heat-bar"><button type="button" class="sm" data-heatdemo aria-pressed="false">${icon('eye')}Xem mẫu demo</button></div><div data-heat="real">${real}</div><div data-heat="demo" hidden>${heatDemo(weeks)}</div>`;
}

/** Chữ 3×5 cho mẫu demo của Nhịp. */
const FONT: Record<string, string[]> = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'], P: ['##.', '#.#', '##.', '#..', '#..'],
  S: ['.##', '#..', '.#.', '..#', '##.'], O: ['.#.', '#.#', '#.#', '#.#', '.#.'],
};
/** Mẫu demo (không phải commit thật, ghi rõ): chữ AIPSO vẽ bằng ô commit trên nền lác đác, cho buổi trình bày. */
export function heatDemo(weeks = 20): string {
  const word = 'AIPSO';
  const lit = new Set<number>();
  const x0 = Math.max(0, Math.floor((weeks - (word.length * 4 - 1)) / 2));
  [...word].forEach((ch, k) => FONT[ch]!.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') lit.add((x0 + k * 4 + x) * 7 + y + 1); })));
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const n = (i * 37 + 11) % 13;
    const lv = lit.has(i) ? 4 : n < 2 ? 1 : 0;
    return `<i class="h${lv}"></i>`;
  }).join('');
  return `<div class="heat20 demo" role="img" aria-label="Mẫu demo: chữ AIPSO vẽ bằng ô commit">${cells}</div><p class="small muted"><span class="chip warn">Mẫu demo</span> không phải commit thật · bấm lại để xem nhịp thật</p>`;
}

/** Thời gian ngắn kiểu bản vẽ: 2′, 3 giờ, 2 ngày. */
function agoShort(iso: string, now: Date): string {
  const min = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(min)) return '';
  if (min < 60) return `${Math.max(min, 0)}′`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} giờ` : `${Math.round(h / 24)} ngày`;
}

/**
 * Hàng nút tròn chọn repo (M5 bản 4): dự án đang xem trước, rồi các dự án đã dựng khung (đã đẩy lên trước), tối đa 4;
 * "Tất cả dự án →" mở trang đầu.
 */
function repoSwitch(list: ProjectSummary[], current: string): string {
  const shown = list
    .filter((p) => p.name === current || (p.status !== 'missing' && (p.stats?.github || p.steps?.scaffold === 'done')))
    .sort((a, b) => Number(b.name === current) - Number(a.name === current) || Number(!!b.stats?.github) - Number(!!a.stats?.github) || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 4);
  const pills = shown.map((p) => {
    const on = p.name === current;
    const pushed = !!p.stats?.github;
    const label = esc(p.stats?.github?.split('/')[1]?.replace(/-aipso$/, '') ?? p.name);
    return `<button type="button" class="rs${on ? ' on' : ''}${pushed ? ' pushed' : ''}"${on ? ' aria-current="true"' : ` data-action="github" data-id="${esc(p.id)}"`} title="${esc(p.name)}${pushed ? ' · đã đẩy lên GitHub' : ' · chưa đẩy'}">${folderMark(p.name, 18)}${label}${pushed ? '' : ' · chưa đẩy'}</button>`;
  }).join('');
  return `<nav class="rsw" aria-label="Chọn repo">${pills}<button type="button" class="rs more" data-gh-home>Tất cả dự án →</button></nav>`;
}

/** Khóa của một lần quét bí mật: người dùng tắt bảng phát hiện thì chỉ hiện lại khi kết quả quét đổi. */
export const scanKey = (v: GithubView | null): string => (v?.scan && !v.scan.ok ? `${v.project?.name ?? ''}|${v.scan.findings.length}|${v.scan.findings[0] ?? ''}` : '');

export function renderGithub(v: GithubView | null, now: Date, projects: ProjectSummary[] = [], hideScan = false): string {
  if (!v?.project) return '<p class="card muted">Chưa chọn dự án. Mở "Dự án" và chọn một dự án đã dựng khung.</p>';
  if (!v.project.khungDir) return `<section class="gh gh4">${repoSwitch(projects, v.project.name)}<div class="repo4"><span class="lg">${icon('git')}</span><div class="t"><b>${esc(v.project.name)}</b></div></div><p class="note" role="status">Chưa có khung project. Đẩy GitHub dùng được sau bước Dựng khung (bước 3).</p></section>`;
  const r = v.record;
  const title = r ? `${r.owner}/${r.name}` : (v.repoName ?? 'repo-aipso');
  const g = v.git;
  const busy = !!v.busy;
  const nBranches = g?.branches.length ?? 0;
  const nCommits = g?.branches.find((b) => b.current)?.commits ?? g?.commits.length ?? 0;
  // Commit mới so với lần đẩy gần nhất: đếm từ đầu danh sách tới commit đã đẩy (không thấy thì không biết, ghi chung).
  const pushedAt = r && g ? g.commits.findIndex((c) => r.commit.startsWith(c.hash) || c.hash.startsWith(r.commit)) : -1;
  const fresh = r && g ? (pushedAt >= 0 ? pushedAt : null) : null;
  const meta = [
    `<span class="chip lock-c">${icon('lock')}Riêng tư</span>`,
    r ? `<span><i class="dot pos" aria-hidden="true"></i>đã đẩy ${ago(r.pushedAt, now)} trước</span>` : '<span><i class="dot idle" aria-hidden="true"></i>chưa đẩy lên GitHub</span>',
    g ? `<span>${nCommits} commit · ${nBranches} nhánh${g.dirty ? ` · ${g.dirty} file chưa commit` : ''}</span>` : '<span>khung chưa có git</span>',
    v.scan && !v.scan.ok ? (hideScan ? `<button type="button" class="link neg" data-gh-scan="show">quét bí mật: ${v.scan.findings.length} phát hiện</button>` : `<span class="neg">quét bí mật: ${v.scan.findings.length} phát hiện</span>`) : v.scan ? '<span>quét bí mật sạch</span>' : '',
  ].join('');
  const repo = `<div class="repo4"><span class="lg">${icon('git')}</span><div class="t"><b>${esc(title)}</b><div class="m">${meta}</div></div>
<div class="acts"><button type="button" data-gh="refresh"${busy ? ' disabled' : ''}>${icon('refresh')}Đồng bộ</button>
<button type="button" data-gh="open"${r ? '' : ' disabled title="Chưa đẩy lên GitHub"'}>${icon('ext')}Mở trên GitHub</button>
<button type="button" class="cta" data-gh="push"${busy ? ' disabled' : ''}>${icon('upload')}Đẩy lên GitHub</button></div></div>`;
  const notes = [
    v.busy ? `<p class="note" role="status">${esc(v.busy)}…</p>` : '',
    v.error ? `<p class="error" role="alert">${esc(v.error)}</p>` : '',
    v.notice ? `<p class="note ok" role="status">${esc(v.notice)}</p>` : '',
    v.scan && !v.scan.ok && !hideScan ? box('Bí mật cần xử lý trước khi đẩy', 'alert', `<ul>${v.scan.findings.slice(0, 20).map((f) => `<li><code>${esc(f)}</code></li>`).join('')}</ul>`, { cls: 'accent mb scanbox', right: `<button type="button" class="ic sm" data-gh-scan="hide" aria-label="Tắt danh sách bí mật" title="Tắt (bấm số phát hiện ở đầu trang để xem lại)">${icon('x')}</button>` }) : '',
  ].join('');

  // Cột trái: đồ thị nhánh, commit gần đây.
  const views = g ? `<span class="seg2 gview" role="group" aria-label="Cách xem"><button type="button" data-ghview="branch" aria-pressed="true" class="on">Nhánh</button><button type="button" data-ghview="line" aria-pressed="false">Tuyến commit</button><button type="button" data-ghview="heat" aria-pressed="false">Nhịp</button></span>` : '';
  const graph = g
    ? `<div data-gpanel="line" hidden>${commitLine(g)}</div><div data-gpanel="heat" hidden>${commitHeat(g, now)}</div><div data-gpanel="branch">${gitGraph(g, v.checks)}<div class="glegend"><span><i class="dot pos" aria-hidden="true"></i> main</span><span>● commit</span><span>◯ commit làm lại</span>${g.branches.some((b) => b.name.startsWith('mod/')) || v.checks.length ? '<span>mỗi màu một module</span>' : ''}</div></div>`
    : `<div class="bb-pad"><p>Thư mục khung <code>${esc(v.project.khungDir)}</code> chưa có git.</p><button type="button" data-gh="init"${busy ? ' disabled' : ''}>${icon('branch')}Khởi tạo git</button> <span class="small muted">Tạo nhánh main và commit đầu toàn bộ khung. Bấm Đẩy lên GitHub cũng tự khởi tạo.</span></div>`;
  const checkOf = (hash: string) => v.checks.find((c) => c.commit.startsWith(hash) || hash.startsWith(c.commit));
  const commits = g?.commits.length
    ? g.commits.slice(0, 6).map((c) => {
        const k = checkOf(c.hash);
        const chip = k ? `<span class="chip ${k.g4 ? 'pos' : 'neg'}">${k.g4 ? '✓ G4 đạt' : 'G4 trượt'}</span>` : '';
        return `<li>${avatar(commitAgent(c.subject), 24)}<code class="h">${esc(c.hash)}</code><span class="br5">${esc(k?.branch ?? g.branch)}</span><span class="t" title="${esc(c.subject)}">${esc(c.subject)}</span>${chip}<span class="tm">${agoShort(c.at, now)}</span></li>`;
      }).join('')
    : '';
  const left = `${box('Nhánh và lần ghép', 'branch', graph, { body: 'pad', right: views || '<span class="small muted">mỗi module 1 nhánh · Agent tổng ghép theo phụ thuộc</span>' })}
${box('Commit gần đây', 'git', commits ? `<ul class="cmt4">${commits}</ul>` : '<p class="muted small bb-pad">Chưa có commit.</p>', { body: 'flush', right: r && nCommits > 6 ? `<button type="button" class="link" data-gh="open">Xem cả ${nCommits} trên GitHub</button>` : '' })}`;

  // Cột phải: trước khi đẩy, lấy mã, tự động, kho.
  const g4ok = v.checks.filter((c) => c.g4).length;
  const row = (ok: boolean | null, label: string, val: string) => `<li class="${ok === false ? 'bad' : ok ? 'ok' : ''}"><span class="mk" aria-hidden="true">${ok === false ? '!' : ok ? '✓' : '·'}</span><span>${label}</span><span class="small muted">${val}</span></li>`;
  const pushLabel = !r ? 'Đẩy lên GitHub lần đầu' : fresh === null ? 'Đẩy commit mới' : fresh === 0 ? 'Đã đẩy hết, đẩy lại' : `Đẩy ${fresh} commit mới`;
  const prePush = box('Trước khi đẩy', 'shield', `<div class="tower">${px('rocket', 48, 'rk')}<ul class="prepush">${[
    row(v.scan ? v.scan.ok : null, 'Quét bí mật', v.scan ? (v.scan.ok ? 'sạch' : `${v.scan.findings.length} phát hiện`) : 'quét khi bấm đẩy'),
    row(v.checks.length ? g4ok === v.checks.length : null, 'G4 các phần build', v.checks.length ? `${g4ok}/${v.checks.length}` : 'chưa build'),
    row(true, 'Repo riêng tư', 'private'),
    row(true, 'Đăng nhập GitHub của editor', 'không cần PAT'),
  ].join('')}</ul></div><button type="button" class="cta wide" data-gh="push"${busy ? ' disabled' : ''}>${icon('upload')}${pushLabel}</button>`, { body: 'tight' });
  const clone = r ? `gh repo clone ${r.owner}/${r.name}` : 'Chưa có repo';
  const o = v.options;
  const sw = (label: string, key: 'autoPush' | 'pushModuleBranches', on: boolean, hint: string) =>
    `<div class="kvr4"><span title="${esc(hint)}">${esc(label)}</span><button type="button" class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-gh-opt="${key}" aria-label="${esc(label)}"${busy ? ' disabled' : ''}></button></div>`;
  const auto = box('Tự động', 'sliders', `${sw('Đẩy khi build xong', 'autoPush', o.autoPush, 'Build đủ chức năng xong, mọi phần đạt G4 thì tự đẩy')}
<div class="kvr4"><span title="Agent tổng commit, không để Agent tự commit">Commit sau mỗi task</span><span class="switch on locked" role="img" aria-label="Commit sau mỗi task: luôn bật" title="Luôn bật"></span></div>
${sw('Đẩy cả nhánh module', 'pushModuleBranches', o.pushModuleBranches, 'Đẩy thêm các nhánh mod/* còn trên máy')}
<p class="small muted">Luôn bật: quét bí mật trước khi đẩy, repo riêng tư, commit sau mỗi task.</p>`, { body: 'tight', right: '<button type="button" class="link small" data-screen="M12">Cài đặt › GitHub</button>' });
  const mainBranches = (g?.branches ?? []).filter((b) => !b.name.startsWith('mod/')).map((b) => b.name);
  const pick = o.branch && mainBranches.includes(o.branch) ? o.branch : g?.branch;
  const topics = o.topics.length ? o.topics : DEFAULT_TOPICS;
  const kho = `<details class="kho4"${o.repoName || o.topics.length ? ' open' : ''}><summary>Kho: tên repo, nhánh chính, topics</summary><form data-form="gh-config" class="gh-config">
<label class="field2"><span>Tên repo</span><input name="repoName" value="${esc(r ? r.name : (v.repoName ?? ''))}" maxlength="50" spellcheck="false" autocomplete="off" aria-describedby="repo-hint"${r ? ' disabled' : ''}><span id="repo-hint" class="small muted">${r ? 'Đã tạo repo, đổi tên trên GitHub rồi bấm Đồng bộ.' : 'Chữ thường, số, "-", kết thúc bằng -aipso. Chỉ đổi được trước lần đẩy đầu.'}</span></label>
<label class="field2"><span>Nhánh chính</span><select name="branch"${mainBranches.length ? '' : ' disabled'}>${mainBranches.map((b) => `<option value="${esc(b)}"${b === pick ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></label>
<label class="field2"><span>Chủ đề (topics)</span><input name="topics" value="${esc(topics.join(', '))}" spellcheck="false" autocomplete="off" aria-describedby="topics-hint"><span id="topics-hint" class="small muted">Cách nhau bằng dấu phẩy; chữ thường, số, "-".</span></label>
<div class="chips">${topics.map((t) => `<span class="chip blue">${esc(t)}</span>`).join('')}</div>
<button type="button" class="sm" data-gh="config"${busy ? ' disabled' : ''}>${icon('check')}Lưu cấu hình kho</button></form></details>`;
  const right = `${prePush}
${box('Lấy mã về máy', 'down', `<div class="clone"><code>${esc(clone)}</code><button type="button" class="ic sm" data-gh="copyClone"${r ? '' : ' disabled'} aria-label="Chép lệnh clone">${icon('copy')}</button></div>`)}
${auto}
${kho}`;
  return `<section class="gh gh4">
${repoSwitch(projects, v.project.name)}
${repo}
${notes}
<div class="grid-side"><div class="stackv">${left}</div><div class="stackv">${right}</div></div>
</section>`;
}

// Màn M5 (GitHub) theo mockup docs/mockups/extension/M5.png. Chỉ import kiểu để webview không phải gộp zod.
import type { GithubView } from '@aipco/contracts';
import { avatar, icon } from './art.js';
import { esc } from './team-view.js';

function ago(iso: string, now: Date): string {
  const min = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(min)) return '';
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min} phút`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} giờ` : `${Math.round(h / 24)} ngày`;
}

/** Công tắc của mockup; chưa có thì tắt kèm lý do (không giả là đang bật). */
const toggle = (label: string, on: boolean, why: string) =>
  `<div class="kv"><span>${esc(label)}</span><span class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}" aria-disabled="true" title="${esc(why)}"></span></div>`;

export function renderGithub(v: GithubView | null, now: Date): string {
  if (!v?.project) return '<p class="card muted">Chưa chọn dự án. Mở "Dự án" và chọn một dự án đã dựng khung.</p>';
  if (!v.project.khungDir) return `<section class="gh"><div class="hd"><div><h1>${icon('branch')} GitHub</h1><p class="sub">${esc(v.project.name)}</p></div></div><p class="note" role="status">Chưa có khung project. Đẩy GitHub dùng được sau bước Dựng khung (bước 3).</p></section>`;
  const r = v.record;
  const title = r ? `${r.owner}/${r.name}` : (v.repoName ?? 'repo-aipso');
  const g = v.git;
  const sub = [
    r ? `Đã đẩy ${ago(r.pushedAt, now)} trước` : 'Chưa đẩy lên GitHub',
    g ? `nhánh <code>${esc(g.branch)}</code>${g.dirty ? ` · ${g.dirty} file chưa commit` : ''}` : 'thư mục khung chưa có git',
    v.scan ? (v.scan.ok ? 'quét bí mật sạch' : `<span class="neg">quét bí mật: ${v.scan.findings.length} phát hiện</span>`) : null,
    'đăng nhập bằng tài khoản GitHub của VS Code',
  ].filter(Boolean).join(' · ');
  const busy = !!v.busy;
  const acts = `<button type="button" data-gh="refresh"${busy ? ' disabled' : ''}>${icon('refresh')}Đồng bộ</button>
<button type="button" data-gh="open"${r ? '' : ' disabled title="Chưa đẩy lên GitHub"'}>${icon('ext')}Mở trên GitHub</button>
<button type="button" class="cta" data-gh="push"${busy ? ' disabled' : ''}>${icon('cloud')}Đẩy lên GitHub</button>`;
  const tabs = `<nav class="ptabs" aria-label="Dự án"><button type="button" data-screen="M4">Tổng quan</button><button type="button" disabled title="Chưa có: màn Story">Story</button><button type="button" class="on" aria-current="page">GitHub</button><button type="button" disabled title="Chưa có">File</button><button type="button" disabled title="Chưa có">Cấu hình</button></nav>`;
  const notes = [
    v.busy ? `<p class="note" role="status">${esc(v.busy)}…</p>` : '',
    v.error ? `<p class="error" role="alert">${esc(v.error)}</p>` : '',
    v.notice ? `<p class="note ok" role="status">${esc(v.notice)}</p>` : '',
    v.scan && !v.scan.ok ? `<details class="card" open><summary>Bí mật cần xử lý trước khi đẩy</summary><ul>${v.scan.findings.slice(0, 20).map((f) => `<li><code>${esc(f)}</code></li>`).join('')}</ul></details>` : '',
  ].join('');
  const branches = g
    ? `<table class="grid"><thead><tr><th scope="col">Nhánh</th><th scope="col">Worker</th><th scope="col">Kiểm tra</th><th scope="col">Trạng thái</th><th scope="col" class="right">Commit</th></tr></thead><tbody>${g.branches
        .map((b) => `<tr><td><code>${esc(b.name)}</code></td><td class="muted">${b.name === 'main' ? '@lead' : '–'}</td><td><span class="muted" title="Chưa có: kiểm tra theo nhánh ở bước Build">chưa có</span></td><td>${b.current ? 'Nhánh hiện tại' : b.merged ? 'Đã ghép vào main' : 'Chưa ghép'}</td><td class="right">${b.commits}</td></tr>`)
        .join('')}</tbody></table>`
    : `<div class="card"><p>Thư mục khung <code>${esc(v.project.khungDir)}</code> chưa có git.</p><button type="button" data-gh="init"${busy ? ' disabled' : ''}>${icon('branch')}Khởi tạo git</button> <span class="small muted">Tạo nhánh main và commit đầu toàn bộ khung. Bấm Đẩy lên GitHub cũng tự khởi tạo.</span></div>`;
  const commits = g?.commits.length
    ? `<ul class="commits">${g.commits.map((c) => `<li>${avatar('orchestrator', 24)}<code class="hash">${esc(c.hash)}</code><span class="subj">${esc(c.subject)}</span><span class="small muted">${ago(c.at, now)}</span></li>`).join('')}</ul>`
    : '<p class="muted small">Chưa có commit.</p>';
  const clone = r ? `gh repo clone ${r.owner}/${r.name}` : 'Chưa có repo';
  return `<section class="gh">
<div class="hd"><div><h1>${icon('branch')} <code class="repo">${esc(title)}</code> <span class="chip soft optional">Riêng tư</span></h1><p class="sub">${sub}</p></div><div class="acts">${acts}</div></div>
${tabs}
${notes}
<div class="cols"><div>
<div class="team-head"><h2>Nhánh</h2><span class="small muted">Mỗi module một nhánh ở bước Build; Agent tổng ghép theo thứ tự phụ thuộc</span></div>
${branches}
<div class="team-head"><h2>Commit gần đây</h2></div>${commits}
</div><div class="side">
<section class="panel"><h2>Lấy mã về máy</h2><div class="clone"><code>${esc(clone)}</code><button type="button" class="ic sm" data-gh="copyClone"${r ? '' : ' disabled'} aria-label="Chép lệnh clone">${icon('copy')}</button></div></section>
<h2>Cấu hình GitHub</h2>
${toggle('Tự đẩy sau khi build xong', false, 'Chưa có: bước Build đủ chức năng')}
${toggle('Commit sau mỗi task', false, 'Chưa có: bước Build đủ chức năng')}
${toggle('Đẩy cả nhánh module', false, 'Chưa có: nhánh module có ở bước Build')}
${toggle('Repo riêng tư', true, 'Luôn bật: repo AIPSO tạo ra luôn là private')}
<div class="kv"><span>Quét bí mật trước khi đẩy</span><span class="muted">Luôn bật</span></div>
</div></div>
</section>`;
}

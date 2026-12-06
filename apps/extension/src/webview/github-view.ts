// Màn M5 (GitHub) theo mockup docs/mockups/extension/M5.png. Chỉ import kiểu để webview không phải gộp zod.
import type { GithubView } from '@aipco/contracts';
import { avatar, icon } from './art.js';
import { projectTabs } from './project-tabs.js';
import { esc } from './team-view.js';

function ago(iso: string, now: Date): string {
  const min = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (!Number.isFinite(min)) return '';
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min} phút`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} giờ` : `${Math.round(h / 24)} ngày`;
}

/** Công tắc bấm được (lưu input/github-options.json). */
const toggle = (label: string, key: 'autoPush' | 'pushModuleBranches', on: boolean, hint: string, busy: boolean) =>
  `<div class="kv"><span>${esc(label)}<span class="small muted block">${esc(hint)}</span></span><button type="button" class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-gh-opt="${key}" aria-label="${esc(label)}"${busy ? ' disabled' : ''}></button></div>`;
/** Mục luôn bật (không tắt được): hiện rõ, không giả là công tắc bấm được. */
const fixed = (label: string, why: string) =>
  `<div class="kv"><span>${esc(label)}</span><span class="switch on" role="switch" aria-checked="true" aria-disabled="true" title="${esc(why)}"></span></div>`;

/** Avatar commit theo loại việc: khung (Scaffold), build/ghép (Build), còn lại Agent tổng. */
function commitAgent(subject: string): string {
  if (/^chore: khung/.test(subject)) return 'scaffold';
  if (/^(feat|merge|chore\(build\)|chore\(shared\))/.test(subject)) return 'build';
  return 'orchestrator';
}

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
  const tabs = projectTabs('github');
  const notes = [
    v.busy ? `<p class="note" role="status">${esc(v.busy)}…</p>` : '',
    v.error ? `<p class="error" role="alert">${esc(v.error)}</p>` : '',
    v.notice ? `<p class="note ok" role="status">${esc(v.notice)}</p>` : '',
    v.scan && !v.scan.ok ? `<details class="card" open><summary>Bí mật cần xử lý trước khi đẩy</summary><ul>${v.scan.findings.slice(0, 20).map((f) => `<li><code>${esc(f)}</code></li>`).join('')}</ul></details>` : '',
  ].join('');
  const checkOf = (name: string) => v.checks.find((c) => c.branch === name);
  const checkCell = (name: string) => {
    const c = checkOf(name);
    if (c) return `<span class="chip ${c.g4 ? 'ok' : 'missing'}">G4 ${c.g4 ? 'đạt' : 'trượt'}</span>${c.rounds ? ` <span class="small muted">${c.rounds} vòng sửa</span>` : ''}`;
    if (name === g?.branch && v.checks.length) return `<span class="chip ok">G4 sau mỗi lần ghép</span>`;
    return '<span class="muted small">–</span>';
  };
  const worker = (name: string) => (name.startsWith('mod/') ? `${avatar('build', 20)}<span>@build</span>` : `${avatar('orchestrator', 20)}<span>@lead</span>`);
  const gone = g ? v.checks.filter((c) => !g.branches.some((b) => b.name === c.branch)) : [];
  const branches = g
    ? `<div class="table-wrap"><table class="grid"><thead><tr><th scope="col">Nhánh</th><th scope="col">Worker</th><th scope="col">Kiểm tra</th><th scope="col">Trạng thái</th><th scope="col" class="right">Commit</th></tr></thead><tbody>${g.branches
        .map((b) => `<tr><td><code>${esc(b.name)}</code></td><td><span class="who">${worker(b.name)}</span></td><td>${checkCell(b.name)}</td><td>${b.current ? 'Nhánh hiện tại' : b.merged ? 'Đã ghép vào main' : 'Chưa ghép'}</td><td class="right num">${b.commits}</td></tr>`)
        .join('')}${gone
        .map((c) => `<tr class="gone"><td><code>${esc(c.branch)}</code></td><td><span class="who">${worker(c.branch)}</span></td><td>${checkCell(c.branch)}</td><td class="muted">Đã ghép, đã xóa nhánh</td><td class="right"><code class="hash">${esc(c.commit)}</code></td></tr>`)
        .join('')}</tbody></table></div>`
    : `<p>Thư mục khung <code>${esc(v.project.khungDir)}</code> chưa có git.</p><button type="button" data-gh="init"${busy ? ' disabled' : ''}>${icon('branch')}Khởi tạo git</button> <span class="small muted">Tạo nhánh main và commit đầu toàn bộ khung. Bấm Đẩy lên GitHub cũng tự khởi tạo.</span>`;
  const commits = g?.commits.length
    ? `<ul class="commits">${g.commits.map((c) => `<li>${avatar(commitAgent(c.subject), 24)}<code class="hash">${esc(c.hash)}</code><span class="subj">${esc(c.subject)}</span><span class="small muted">${ago(c.at, now)}</span></li>`).join('')}</ul>`
    : '<p class="muted small">Chưa có commit.</p>';
  const clone = r ? `gh repo clone ${r.owner}/${r.name}` : 'Chưa có repo';
  return `<section class="gh">
<div class="hd"><div><h1>${icon('branch')} <code class="repo">${esc(title)}</code> <span class="chip soft optional">Riêng tư</span></h1><p class="sub">${sub}</p></div><div class="acts">${acts}</div></div>
${tabs}
${notes}
<div class="cols"><div class="main-col">
<section class="card"><div class="card-head"><h2>${icon('branch')}Nhánh</h2><span class="small muted">Song song: mỗi module một nhánh mod/&lt;module&gt;, Agent tổng ghép theo thứ tự phụ thuộc, G4 sau mỗi lần ghép</span></div>
${branches}</section>
<section class="card"><div class="card-head"><h2>${icon('git')}Commit gần đây</h2></div>${commits}</section>
</div><div class="side">
<section class="card"><div class="card-head"><h2>${icon('down')}Lấy mã về máy</h2></div><div class="clone"><code>${esc(clone)}</code><button type="button" class="ic sm" data-gh="copyClone"${r ? '' : ' disabled'} aria-label="Chép lệnh clone">${icon('copy')}</button></div></section>
<section class="card"><div class="card-head"><h2>${icon('gear')}Cấu hình GitHub</h2></div>
${toggle('Tự đẩy sau khi build xong', 'autoPush', v.options.autoPush, 'Build đủ chức năng xong, mọi phần đạt G4 thì tự đẩy', busy)}
${toggle('Đẩy cả nhánh module', 'pushModuleBranches', v.options.pushModuleBranches, 'Đẩy thêm các nhánh mod/* còn trên máy', busy)}
${fixed('Commit sau mỗi task', 'Luôn bật: Build Agent commit sau mỗi phần đạt G4')}
${fixed('Repo riêng tư', 'Luôn bật: repo AIPSO tạo ra luôn là private')}
${fixed('Quét bí mật trước khi đẩy', 'Luôn bật: có bí mật thì không đẩy')}
</section>
</div></div>
</section>`;
}

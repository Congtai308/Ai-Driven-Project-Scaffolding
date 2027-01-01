// Màn M4 (Kết quả, UC-08) và khối duyệt thiết kế trên M3. Chỉ import kiểu để webview không phải gộp zod.
import { defaultBuildMode, type ProjectSummary, type ProjectView } from '@aipco/contracts';
import { avatar, icon } from './art.js';
import { box } from './frame.js';
import { px } from './pixel-icons.js';
import { folderMark } from './projects-view.js';
import { testCriteria, verdict, VERDICT_TEXT } from './criteria.js';
import { overviewNext } from './next-step.js';
import { projectTabs, type ProjectTab } from './project-tabs.js';
import { renderChangeBox } from './change-view.js';
import { esc } from './team-view.js';
import { GUIDE_ID } from './m11-view.js';

/** Giống ARCH_LABEL và QUALITY_LABEL trong @aipco/contracts (test kiểm). */
export const ARCH_NAMES: Record<string, string> = {
  'mvc-layered': 'MVC phân lớp',
  'modular-monolith': 'Modular monolith',
  'modular-monolith-scale': 'Modular monolith sẵn sàng mở rộng ngang',
  'split-admin': 'Tách khu khách và khu quản trị',
  'event-driven': 'Hướng sự kiện trong ứng dụng',
  'state-machine': 'Máy trạng thái',
};
/** Giống CRITIC_KIND_LABEL và STRESS_LABEL trong @aipco/contracts (test kiểm). */
export const ISSUE_KIND_NAMES: Record<string, string> = { contradiction: 'Mâu thuẫn', missing: 'Thiếu', infeasible: 'Khó khả thi', unclear: 'Khó hiểu' };
export const STRESS_NAMES: Record<string, string> = { fits: 'Vừa kiến trúc', extend: 'Mở rộng, không sửa lõi', 'core-change': 'Phải sửa phần lõi' };
const SEVERITY_NAMES: Record<string, string> = { critical: 'nghiêm trọng', major: 'quan trọng', minor: 'nhỏ' };

export const CRITERIA_NAMES: Record<string, string> = {
  unambiguous: 'Đơn nghĩa',
  singular: 'Đơn nhất',
  verifiable: 'Kiểm chứng được',
  traceable: 'Truy vết được',
  complete: 'Đầy đủ',
};
const G1 = 85;
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const score = (n: number) => String(n).replace('.', ',');

/** Điểm chất lượng requirement (29148) và mẫu kiến trúc: dùng chung cho M3 (điểm duyệt) và M4. */
export function renderQuality(v: ProjectView, canFix = false): string {
  const r = v.review;
  if (!r) return '';
  // Phản biện tick thêm ghi ở criticReview; dữ liệu cũ để lỗ hổng trong review.issues.
  const issues = v.criticReview?.issues ?? r.issues ?? [];
  const tickets = v.criticReview?.ticketsOpened ?? r.ticketsOpened;
  const rows = Object.keys(CRITERIA_NAMES)
    .map((k) => {
      const n = (r.byCriterion as Record<string, number | undefined>)[k];
      return n === undefined
        ? `<tr><th scope="row">${esc(CRITERIA_NAMES[k] ?? k)}</th><td colspan="2" class="muted">Không áp dụng (không bật Agent Tiêu chí chấp nhận)</td></tr>`
        : `<tr><th scope="row">${esc(CRITERIA_NAMES[k] ?? k)}</th><td><meter min="0" max="100" value="${Math.max(0, Math.min(100, n))}" low="85" optimum="100">${score(n)}</meter></td><td>${score(n)}</td></tr>`;
    })
    .join('');
  return box('Chất lượng requirement', 'target', `<p class="muted small">Điểm do code chấm theo ISO/IEC/IEEE 29148, ngưỡng ${G1}.${v.criticReview || issues.length ? ' Agent Phản biện (AI) chỉ bắt lỗi nặng: mâu thuẫn, thiếu dữ liệu bắt buộc, trái tài liệu.' : ''}</p>
${canFix && v.criticReview?.issues.length ? `<p class="note">Còn ${v.criticReview.issues.length} lỗ hổng chưa sửa trong đặc tả. Nên sửa trước khi thiết kế; đội Agent chỉ viết lại phần bị nêu và phần liên quan. <button type="button" class="cta sm" data-action="critic.fix">Sửa ${v.criticReview.issues.length} lỗ hổng</button></p>` : ''}
<table class="criteria"><tbody>${rows}</tbody></table>
${issues.length ? `<details open><summary>${issues.length} lỗ hổng AI tìm ra${tickets ? `, ${tickets} phiếu đã gửi Agent sở hữu` : ''}</summary><ul>${issues.map((x) => `<li><span class="chip ${x.severity === 'critical' ? 'missing' : ''}">${esc(ISSUE_KIND_NAMES[x.kind] ?? x.kind)} · ${esc(SEVERITY_NAMES[x.severity] ?? x.severity)}</span> <code>${esc(x.target)}</code> ${esc(x.message)}</li>`).join('')}</ul></details>` : ''}
${r.findings.length ? `<details><summary>${r.findings.length} chỗ code chấm ghi nhận (gợi ý, không chặn)</summary><ul>${r.findings.map((f) => `<li>${esc(f.message)}</li>`).join('')}</ul></details>` : ''}`, { cls: 'quality', right: `<span class="chip ${r.score >= G1 ? 'ok' : 'missing'}">${score(r.score)}/100 · G1 ${r.score >= G1 ? 'đạt' : 'chưa đạt'}</span>` });
}

export function renderArchitecture(v: ProjectView): string {
  const a = v.architecture;
  if (!a) return '';
  // Kết luận Phản biện khi thử xếp chức năng lộ trình vào kiến trúc (FR-55).
  const stress = (name: string) => {
    const x = v.archReview?.items.find((i) => i.name === name);
    if (!x) return '';
    const core = x.coreChanges.map((c) => `${c.target}: ${c.change}`).join('; ');
    return ` <span class="chip ${x.verdict === 'core-change' ? 'missing' : 'ok'}">${esc(STRESS_NAMES[x.verdict] ?? x.verdict)}</span>${core ? ` <span class="muted">${esc(core)}</span>` : ''}`;
  };
  const top = [...a.scores].sort((x, y) => y.score - x.score).slice(0, 3);
  const modules = a.modules
    .map((m) => `<tr><th scope="row"><code>${esc(m.id)}</code> ${esc(m.name)}</th><td>${m.requirements.length}</td><td>${m.entities.length}</td><td>${m.dependsOn.length ? m.dependsOn.map((d) => `<code>${esc(d)}</code>`).join(' ') : '–'}</td></tr>`)
    .join('');
  return box(`Kiến trúc: ${esc(ARCH_NAMES[a.pattern] ?? a.pattern)}`, 'layers', `<ul class="scores">${top.map((s) => `<li><b>${esc(ARCH_NAMES[s.pattern] ?? s.pattern)}</b> ${s.score} điểm <span class="muted">${esc(s.reasons.join('; '))}</span></li>`).join('')}</ul>
<div class="scroll"><table><thead><tr><th scope="col">Module</th><th scope="col">Requirement</th><th scope="col">Entity</th><th scope="col">Phụ thuộc</th></tr></thead><tbody>${modules}</tbody></table></div>
${a.roadmap.length ? `<h3>Lộ trình giai đoạn sau (chừa chỗ)</h3><ul>${a.roadmap.map((r) => `<li><b>${esc(r.name)}</b> <span class="muted">${esc(r.plan)}</span>${stress(r.name)}</li>`).join('')}</ul>` : ''}
<p class="muted small">Hợp đồng chung <code>${esc(a.contractHash)}</code></p>`, { cls: 'arch' });
}

/** Khối điểm duyệt thiết kế trên M3 (chế độ "Có điểm duyệt"). */
export function renderDesignReview(v: ProjectView): string {
  return `<section class="approve"><p class="note" role="status">Thiết kế xong. Xem mẫu kiến trúc và các module, rồi duyệt để dựng khung.</p>
${renderArchitecture(v)}
<button type="button" class="primary big" data-action="design.approve">Duyệt thiết kế và dựng khung</button></section>`;
}

/** Thư mục khung = thư mục dự án + thư mục con mang tên dự án (dùng đúng dấu phân cách của đường dẫn). */
export function khungDir(dir: string, outDir: string): string {
  if (outDir === '.') return dir;
  const sep = dir.includes('\\') ? '\\' : '/';
  return `${dir.replace(/[\\/]+$/, '')}${sep}${outDir}`;
}

/** Giống G3_STEP_LABEL trong @aipco/contracts (test kiểm); webview không nạp mã chạy của contracts. */
export const G3_STEP_NAMES: Record<string, string> = { install: 'Cài thư viện', lint: 'Lint', typecheck: 'Kiểm kiểu', build: 'Build', test: 'Unit test', health: 'Health (backend + PostgreSQL)' };

/** Khối "Chạy thử khung (G3)" trên M4: 6 bước, bước lỗi kèm log cuối, các lần Agent sửa khung sửa kèm nguồn file. */
export function renderG3(v: ProjectView): string {
  const g = v.g3;
  if (!g) return '';
  const ok = g.status === 'passed';
  const steps = g.steps
    .map((st) => `<li class="g3-step ${st.ok ? 'ok' : 'bad'}"><span class="chip ${st.ok ? 'ok' : 'missing'}">${st.ok ? 'Đạt' : 'Lỗi'}</span> ${esc(G3_STEP_NAMES[st.id] ?? st.id)} <span class="muted">${(st.ms / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây</span>${st.ok ? '' : `<pre class="log">${esc(st.tail.split('\n').slice(-15).join('\n'))}</pre>`}</li>`)
    .join('');
  const fixes = g.fixes.length
    ? `<details><summary>${g.fixes.length} vòng sửa của Agent sửa khung</summary><ul>${g.fixes
        .map((f) => `<li>Vòng ${f.round}: ${esc(f.summary || 'không có mô tả')}${f.reverted ? ` <span class="chip missing">Đã hoàn tác: ${esc(f.reverted)}</span>` : ''}<ul>${f.files
          .map((x) => `<li><code>${esc(x.path)}</code> · ${x.origin === 'template' ? '[lỗi mẫu AIPSO] mẫu stack pack' : 'sinh từ thiết kế, đã mở phiếu cho Thiết kế module'}</li>`)
          .join('')}</ul></li>`)
        .join('')}</ul></details>`
    : '';
  const design = g.designIssue ? `<p class="note">Lỗi do thiết kế, đã gửi phiếu cho Thiết kế module: ${esc(g.designIssue)}</p>` : '';
  const patches = g.patchesApplied.length ? `<p class="muted">Đã áp lại ${g.patchesApplied.length} bản vá lưu từ lần trước.</p>` : '';
  return box('Chạy thử khung (G3)', 'monitor', `<p class="small muted">${g.rounds} vòng sửa · frontend :3000 · backend :4000/api/health · PostgreSQL :5432</p>
<ul class="g3-steps">${steps}</ul>${patches}${design}${fixes}`, { cls: 'g3', right: `<span class="chip ${ok ? 'ok' : 'missing'}">G3 chạy thật ${ok ? 'đạt' : 'chưa đạt'}</span>` });
}

export function renderResult(v: ProjectView | null, tab: ProjectTab = 'overview', others: ProjectSummary[] = []): string {
  if (!v) return '<p class="muted">Chưa chọn dự án. Mở "Dự án" và bấm việc cần làm tiếp của một dự án.</p>';
  const s = v.scaffold;
  if (!s) {
    return `<div class="hd"><div><h1>${esc(v.name)}</h1><p class="sub">"${esc(v.name)}" chưa có khung project. Đội Agent dựng khung sau khi phân tích và thiết kế xong.</p></div></div><button type="button" data-screen="M3">${icon('users')}Xem Đội Agent</button>`;
  }
  // G3 gồm kiểm tĩnh (Validator) và chạy thật (g3); chưa chạy thật thì chỉ tính kiểm tĩnh.
  const ok = s.validator.errors === 0 && (!v.g3 || v.g3.status === 'passed');
  const parts = v.build?.parts ?? [];
  const built = parts.some((p) => p.part === '_integration');
  const status = built
    ? `<span class="chip ok">${icon('check')}Web đã build xong</span>`
    : `<span class="chip ${ok ? 'ok' : 'missing'}">G3 ${ok ? 'đạt' : 'chưa đạt'}</span>`;
  const sub = `Khung project đã ghi vào <code>${esc(khungDir(v.dir, s.outDir))}</code> · ${num(s.counts.requirements)} requirement · ${num(s.counts.modules)} module · Validator ${s.validator.errors} lỗi, ${s.validator.warnings} cảnh báo${v.g3 ? ` · chạy thật: ${v.g3.status === 'passed' ? 'đạt' : 'chưa đạt'}` : ''}`;
  const toolbar = `<div class="acts">
<button type="button" data-action="result.folder">${icon('folder')}Mở thư mục</button>
<button type="button" data-action="result.prompt">${icon('file')}PROMPT.md</button>
<button type="button" data-action="result.report">${icon('files')}Báo cáo dự án</button></div>`;
  const head = `<div class="hd"><div><h1>${esc(v.name)} ${status}</h1><p class="sub">${sub}</p></div>${toolbar}</div>
${projectTabs(tab)}`;
  if (tab === 'files') return `<div class="result">${head}${renderFiles(v)}</div>`;
  if (tab === 'test') return `<div class="result r3">${head}${renderTests(v)}</div>`;
  if (tab === 'config') return `<div class="result">${head}${renderConfig(v)}</div>`;
  return `<div class="result r3">${head}${overview(v, built, ok, others)}</div>`;
}

/* ===== M4 Tổng quan R3 (duyệt 12/12/2026): quản lý dự án và thông số ===== */
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Dải chuyển dự án ở đầu trang: bấm để mở Tổng quan của dự án khác. */
function switcher(v: ProjectView, others: ProjectSummary[]): string {
  const rest = others.filter((p) => p.dir !== v.dir && p.status !== 'missing').slice(0, 4);
  if (!rest.length) return '';
  return `<nav class="pswitch" aria-label="Chuyển dự án"><span class="pjchip on" aria-current="page">${folderMark(v.name, 18)}${esc(v.name)}</span>${rest.map((p) => { const st = p.status === 'running' ? 'warn' : p.status === 'paused' ? 'neg' : ''; return `<button type="button" class="pjchip${st ? ` st-${st}` : ''}" data-pswitch="${esc(p.id)}" title="Mở Tổng quan của ${esc(p.name)}${p.status === 'running' ? ' (đang chạy)' : p.status === 'paused' ? ' (tạm dừng)' : ''}">${folderMark(p.name, 18)}${esc(p.name)}</button>`; }).join('')}</nav>`;
}

/** M4 (S2-147): khối đưa web cho người khác, kèm link ngay trên màn hình. */
function renderShare(v: ProjectView): string {
  const d = v.deploy ?? { state: 'off' as const };
  const busy = d.state === 'busy';
  const on = d.state === 'on';
  const off = busy ? ' disabled' : '';
  const state = busy ? `<span class="dp-state busy">${esc(d.step ?? 'Đang deploy')}…</span>` : on ? '<span class="dp-state on">Đang chạy</span>' : '<span class="dp-state">Chưa deploy</span>';
  const row = (target: string, label: string, hint: string, url: string | undefined) =>
    url ? `<li class="${target}"><i></i><span class="lb">${label}<small>${hint}</small></span><span class="lk">${esc(url)}</span><button type="button" data-action="build.deployCopy" data-target="${target}">${icon('copy')}Sao chép</button><button type="button" data-action="build.deployOpen" data-target="${target}">${icon('ext')}Mở</button></li>` : '';
  const links = on
    ? `<ul class="dp-links">${row('local', 'Máy này', 'chỉ bạn', d.url)}${row('lan', 'Cùng Wi-Fi', 'người ngồi cạnh', d.lan)}${row('online', 'Online', 'ai có link cũng vào được', d.public)}</ul>`
    : busy ? '<div class="dp-bar"><i></i></div>' : '<p class="dp-empty">Link web sẽ hiện ở đây sau khi deploy xong.</p>';
  const extra = busy
    ? '<button type="button" class="dp-stop" data-action="build.deployCancel">Hủy</button>'
    : `${on || d.canStop ? `<button type="button" class="dp-stop" data-action="build.deployStop" title="Tắt bản deploy và link online, giữ dữ liệu">${icon('stop')}Dừng deploy</button>` : ''}<button type="button" class="dp-soon" disabled title="Đưa lên máy chủ thật: đang phát triển">${icon('cloud')}Deploy lên máy chủ <span>Coming soon</span></button>`;
  return `<section class="dp-card${on ? ' live' : ''}"><header><div><h3>Đưa cho người khác dùng</h3><p>Đóng gói bản thật bằng Docker, dữ liệu mẫu.</p></div>${state}</header><div class="dp-row"><button type="button" class="dp-go" data-action="build.deploy" title="Chạy bản thật ở localhost:8080, không tốn token"${off}>${icon('rocket')}${on ? 'Deploy lại' : 'Deploy'}</button><button type="button" class="dp-online" data-action="build.deployPublic" title="Thêm link tạm để người ở xa vào được, chỉ sống khi máy đang bật"${off}>${icon('globe')}${d.public ? 'Đổi link online' : 'Deploy online'}</button>${extra}</div>${links}</section>`;
}

function overview(v: ProjectView, built: boolean, ok: boolean, others: ProjectSummary[]): string {
  const s = v.scaffold!;
  const parts = v.build?.parts ?? [];
  const passed = parts.filter((p) => p.g4.passed).length;
  // Test nghiệm thu (S2-83): lấy lần chạy cả bộ ở phần tích hợp.
  const at = parts.find((p) => p.part === '_integration')?.g4.acceptance;
  const tokens = sum(parts.map((p) => p.tokensIn - (p.cacheReadTokens ?? 0) + p.tokensOut));
  const rounds = sum(parts.map((p) => p.rounds)) + (v.g3?.rounds ?? 0);
  const tasks = new Set(parts.flatMap((p) => p.tasks)).size;
  const dir = khungDir(v.dir, s.outDir);
  const act = `${built ? `<section class="dp-card"><header><div><h3>Bản đang làm</h3><p>Chạy từ mã nguồn, sửa code thấy ngay. Chỉ máy này.</p></div></header>` : ''}<div class="${built ? 'dp-row' : 'actbar'}">${built ? `<button type="button" class="dp-test" data-action="build.openWebsite">${icon('play')}Chạy thử</button><button type="button" data-action="build.exportSrs" title="Chụp web đã build và ghép vào SRS thành file Word, không tốn token">${icon('file')}Xuất SRS nộp</button><button type="button" data-screen="M5">${icon('upload')}Đẩy GitHub</button>` : ''}
<span class="spacer"></span><code class="path ell" title="${esc(dir)}">${esc(dir)}</code></div>${built ? '</section>' : ''}`;
  const tile = (ic: string, val: string, label: string) => `<div>${px(ic, 30)}<div><div class="v num">${val}</div><div class="k">${label}</div></div></div>`;
  const metrics = box('Thông số dự án', 'chart', `<div class="metrics">${[
    tile('doc', num(s.counts.requirements), 'Requirement'), tile('puzzle', num(s.counts.modules), 'Module'), tile('db', num(s.counts.entities), 'Bảng dữ liệu'),
    tile('bolt', num(s.counts.endpoints), 'API'), tile('monitor', num(s.counts.pages), 'Trang'), tile('folder', num(s.files), 'File khung'),
    tile('budget', parts.length ? num(tokens) : '–', 'Token mới (build)'), tile('list', tasks ? String(tasks) : '–', 'Task đã build'), tile('shield', parts.length ? `${passed}/${parts.length}` : '–', 'Đạt G4'),
    tile('gear', String(rounds), 'Vòng sửa'), tile('test', `${s.validator.errors} · ${s.validator.warnings}`, 'Validator lỗi · cảnh báo'), tile('book', String(s.skills?.length ?? 0), 'Skill thêm'),
  ].join('')}</div>`, { body: 'flush' });
  const gate = (g: string, label: string, state: boolean | null, val: string, sub: string, target: string) =>
    `<div class="gtile"><div class="top"><span class="chip ${state ? 'pos' : state === false ? 'neg' : ''}">${state ? icon('check') : ''}${g} ${state ? 'đạt' : state === false ? 'chưa đạt' : 'chưa'}</span><span class="small muted">${label}</span></div><b>${val}</b><span class="small muted">${sub}</span><a class="go small" href="#${target}">Xem ›</a></div>`;
  const r = v.review;
  const a = v.architecture;
  const g3 = v.g3;
  const gates = box('Bốn cổng', 'shield', `<div class="gtiles">${[
    gate('G1', 'Yêu cầu', r ? r.score >= G1 : null, r ? `${score(r.score)}/100` : '–', `ngưỡng ${G1}`, 'acc-quality'),
    gate('G2', 'Thiết kế', a ? true : null, a ? esc(ARCH_NAMES[a.pattern] ?? a.pattern) : '–', a ? `${a.modules.length} module` : '', 'acc-arch'),
    gate('G3', 'Khung chạy', ok, g3 ? `${g3.steps.filter((x) => x.ok).length}/${g3.steps.length} bước` : `Validator ${s.validator.errors} lỗi`, g3 ? `${g3.rounds} vòng sửa` : 'chưa chạy thật', 'acc-g3'),
    gate('G4', 'Build', parts.length ? parts.every((p) => p.g4.passed) && built : null, parts.length ? `${passed}/${parts.length} phần` : 'chưa build', parts.length ? `${sum(parts.map((p) => p.rounds))} vòng sửa${at ? ` · test ${at.passed}/${at.total}` : ''}` : '', 'acc-parts'),
  ].join('')}</div>`);
  const acc = (id: string, ic: string, title: string, val: string, body: string, open = false) => body ? `<details class="acc" id="${id}"${open ? ' open' : ''}><summary>${px(ic, 26)}<b>${title}</b><span class="small muted">${val}</span></summary><div class="in">${body}</div></details>` : '';
  const issues = s.validator.issues.length ? `<ul>${s.validator.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '';
  const skills = s.skills?.length ? `<ul>${s.skills.map((x) => `<li><code>${esc(x.id)}</code> · ${x.ok ? `đã cài ${x.files} file` : `không cài: ${esc(x.problem ?? '')}`}</li>`).join('')}</ul>` : '';
  const details = box('Chi tiết', 'list', [
    acc('acc-quality', 'shield', 'Chất lượng requirement', r ? `${score(r.score)}/100` : '', renderQuality(v)),
    acc('acc-arch', 'puzzle', 'Kiến trúc', a ? esc(ARCH_NAMES[a.pattern] ?? a.pattern) : '', renderArchitecture(v)),
    acc('acc-g3', 'test', 'Chạy thử khung (G3)', g3 ? `${g3.steps.filter((x) => x.ok).length}/${g3.steps.length} · ${g3.rounds} vòng sửa` : '', renderG3(v), !!g3 && g3.status !== 'passed'),
    acc('acc-mod', 'list', 'Module', a ? a.modules.map((m) => esc(m.id)).join(' · ') : '', renderModules(v)),
    acc('acc-val', 'doc', 'Ghi chú của Validator', String(s.validator.issues.length), issues, s.validator.errors > 0),
    acc('acc-skill', 'book', 'Skill thêm từ skills.sh', String(s.skills?.length ?? 0), skills),
  ].join('') || '<p class="muted">Chưa có chi tiết.</p>', { body: 'flush acc-list' });
  // Một cột rộng (S2-148). Build xong thì không còn ô "Build đủ chức năng".
  const done = parts.some((p) => p.part === '_integration' && p.g4.passed);
  const docs = renderDocs(v);
  const run = box('Cách chạy', 'gear', `<div class="kv small"><span>Kiểu chạy</span><b>${v.options?.runMode === 'review' ? 'Có điểm duyệt' : 'Agent tự quyết'}</b></div><div class="kv small"><span>Số worker</span><b>${v.options?.workers ?? 3}</b></div><div class="kv small"><span>Xong khung thì build luôn</span><b>${v.options?.buildAfterScaffold ? 'Bật' : 'Tắt'}</b></div>`, { body: 'tight', right: '<button type="button" class="link small" data-ptab="config">Sửa</button>' });
  const rest = others.filter((p) => p.dir !== v.dir).length ? box('Dự án khác', 'folder', others.filter((p) => p.dir !== v.dir).slice(0, 5).map((p) => `<button type="button" class="kv small orow2" data-pswitch="${esc(p.id)}"><span class="ell">${esc(p.name)}</span><span class="chip soft ${p.status === 'done' ? 'pos' : p.status === 'running' ? 'warn' : ''}">${p.status === 'done' ? 'Xong khung' : p.status === 'running' ? 'Đang chạy' : p.status === 'paused' ? 'Tạm dừng' : p.status === 'new' ? 'Chưa chạy' : '–'}</span></button>`).join(''), { body: 'tight' }) : '';
  const deploy = built ? renderShare(v) : '';
  const built2 = parts.length ? `<div id="acc-parts">${renderParts(v)}</div>` : '';
  const pair = (...cells: string[]) => `<div class="m4-pair">${cells.filter(Boolean).map((c) => `<div>${c}</div>`).join('')}</div>`;
  return `${switcher(v, others)}${overviewNext(v)}${act}${deploy}<div class="m4-one">${done ? '' : renderBuild(v)}<div class="m4-steps">${renderUi(v)}${renderAdvice(v)}${renderChangeBox(v, !!v.busy)}</div>${metrics}${gates}${pair(built2, details)}${pair(docs, run + rest)}${built ? renderHandover() : ''}</div>`;
}

/** Ba file HTML giao cho người dùng (S2-150). */
function renderHandover(): string {
  const item = (kind: string, title: string, what: string) => `<div class="hv-item"><b>${title}</b><span class="small muted">${what}</span><button type="button" data-action="handover.make" data-kind="${kind}">${icon('file')}Tạo và mở</button></div>`;
  return box('Tài liệu bàn giao', 'book', `<div class="hv-list">${item('guide', 'Hướng dẫn sử dụng', 'Từng bước theo vai trò, kèm ảnh giao diện đã duyệt.')}${item('deploy', 'Hướng dẫn deploy', 'Máy chủ, biến môi trường, cơ sở dữ liệu, tên miền, chi phí, xử lý lỗi.')}${item('report', 'Báo cáo kiểm thử', 'Tiêu chí, căn cứ, ngưỡng và kết quả.')}</div>`);
}

/** Tab Kiểm thử: tiêu chí, dựa vào đâu, ngưỡng, kết quả. */
export function renderTests(v: ProjectView): string {
  const list = testCriteria(v);
  const end = verdict(list);
  const ready = !v.busy && !!v.build?.parts.some((p) => p.part === '_integration' && p.g4.passed);
  const chip = (p: boolean | null) => `<span class="chip ${p ? 'pos' : p === false ? 'neg' : ''}">${p ? 'Đạt' : p === false ? 'Không đạt' : 'Chưa chạy'}</span>`;
  const rows = list.map((c) => `<li class="tc-row"><div><b>${esc(c.name)}</b><span class="small muted">Dựa vào: ${esc(c.basis)}</span></div><div class="small">Ngưỡng: ${esc(c.threshold)}</div><div class="num">${esc(c.result)}</div>${chip(c.pass)}</li>`).join('');
  return box(`Kết luận: ${VERDICT_TEXT[end]}`, 'shield', `<ul class="tc-list">${rows}</ul><p class="small muted">Mọi phép đo bằng code, AI không tự chấm. Chạy kiểm thử không tốn token.${v.testRun ? ` Lần chạy gần nhất: ${new Date(v.testRun.at).toLocaleString('vi-VN')}.` : ''}</p>
<div class="actions"><button type="button" class="cta" data-action="handover.test"${ready ? '' : ' disabled'}>${icon('play')}Chạy kiểm thử</button><button type="button" data-action="handover.make" data-kind="report"${ready ? '' : ' disabled title="Build xong mới xuất được"'}>${icon('file')}Xuất báo cáo</button></div>`);
}

/** Tab File: tài liệu chính trong thư mục khung, mỗi file một nút mở trong editor. */
function renderFiles(v: ProjectView): string {
  const files = v.files ?? [];
  const what: Record<string, string> = {
    'PROMPT.md': 'Prompt một lần cho Coding Agent',
    'CLAUDE.md': 'Quy tắc tổng, stack, bảng mặc định',
    'PROCESS.md': 'Quy trình mỗi task',
    'DECISIONS.md': 'Giả định Agent tự quyết',
    'HISTORY.md': 'Lịch sử build',
    'PROMPT-DAY-DU.md': 'Một file đủ để nhờ AI dựng lại dự án này',
    'BAO-CAO-KHUNG.md': 'Trỏ sang báo cáo dự án (khung cũ: báo cáo khung)',
    'docs/BAO-CAO-DU-AN.md': 'Báo cáo dự án: đầu vào, phân tích, khung, build, test, chi phí, truy vết',
    'README.md': 'Cài đặt và chạy',
    'docs/TASKS.md': 'Danh sách task theo module',
    'docs/HDSD.md': 'Hướng dẫn sử dụng web',
  };
  const rows = files
    .map((f) => `<li><button type="button" class="file" data-file="${esc(f)}">${icon('file')}<span><b>${esc(f)}</b>${what[f] ? `<span class="small muted block">${esc(what[f]!)}</span>` : ''}</span></button></li>`)
    .join('');
  return `<section class="card"><div class="card-head"><h2>${icon('files')}Tài liệu trong khung</h2><span class="small muted">Bấm để mở trong editor</span></div>${rows ? `<ul class="file-list">${rows}</ul>` : '<p class="muted">Chưa có tài liệu nào.</p>'}</section>`;
}

/** Tab Cấu hình: cách chạy của dự án (input/run-options.json); lưu áp dụng cho lần chạy sau. */
function renderConfig(v: ProjectView): string {
  const o = v.options ?? { runMode: 'auto' as const, workers: 3, buildAfterScaffold: false };
  const radio = (value: string, label: string, hint: string) =>
    `<label class="opt"><input type="radio" name="runMode" value="${value}"${o.runMode === value ? ' checked' : ''}><span><b>${label}</b><span class="small muted block">${hint}</span></span></label>`;
  return `<section class="card config"><div class="card-head"><h2>${icon('gear')}Cách chạy</h2><span class="small muted">Áp dụng cho lần chạy sau</span></div>
<form data-form="options">
<fieldset class="runmode"><legend>Kiểu chạy</legend>${radio('auto', 'Agent tự quyết', 'Làm lại đến khi đạt, phiếu còn lại sau 2 vòng được ghi nhận')}${radio('review', 'Có điểm duyệt', 'Dừng chờ bạn duyệt chức năng, thiết kế, giao diện')}</fieldset>
<label class="field"><span><b>Số worker</b><span class="small muted block">Số việc chạy cùng lúc; build song song dùng số này</span></span><input type="number" name="workers" min="1" max="6" value="${o.workers}"></label>
<label class="field check"><input type="checkbox" name="buildAfterScaffold"${o.buildAfterScaffold ? ' checked' : ''}><span><b>Xong khung thì build luôn</b><span class="small muted block">Không cần bấm "Build đủ chức năng"</span></span></label>
<label class="field check"><input type="checkbox" name="compareUi"${o.compareUi !== false ? ' checked' : ''}><span><b>So web với mockup sau build</b><span class="small muted block">Chụp web, so với giao diện đã duyệt, lệch nhiều thì Build sửa một vòng (thêm khoảng 1 lượt AI mỗi trang)</span></span></label>
<label class="field check"><input type="checkbox" name="acceptance"${o.acceptance !== false ? ' checked' : ''}><span><b>Chạy test nghiệm thu khi build</b><span class="small muted block">Tắt thì không sinh và không chạy test nghiệm thu: build nhanh hơn nhưng không ai kiểm web có đúng SRS. Web vẫn phải build và khởi động được.</span></span></label>
<fieldset class="runmode"><legend>Bộ test (khi chạy test nghiệm thu)</legend><p class="small muted">Test API cơ bản và phi chức năng luôn có. Bật thêm chỉ sinh phần mới, tắt thì bỏ test phần đó. Dự án đã build chỉ chạy các test mới.</p>${([['security', 'Bảo mật'], ['edge', 'Tình huống ngoại lệ'], ['ui', 'Giao diện']] as const).map(([id, label]) => `<label class="field check"><input type="checkbox" name="test.${id}"${(o.testLevels ?? ['edge', 'ui', 'security']).includes(id) ? ' checked' : ''}><span><b>${label}</b></span></label>`).join('')}</fieldset>
<button type="button" class="primary" data-action="options.save">${icon('check')}Lưu cấu hình</button>
</form></section>`;
}


/** Thẻ "Module": module của kiến trúc theo thứ tự, số requirement và bảng. */
function renderModules(v: ProjectView): string {
  const a = v.architecture;
  if (!a?.modules.length) return '';
  const rows = a.modules
    .map((m) => `<div class="mod"><code class="b">mod/${esc(m.id)}</code><span class="small muted ell">${m.requirements.length} requirement · ${esc(m.entities.join(', ') || 'không có bảng')}</span></div>`)
    .join('');
  return box('Module', 'layers', `${rows}<p class="small muted">Nền tảng T01–T03 làm trước, Tích hợp + HDSD làm sau cùng.</p>`, { body: 'tight', right: '<span class="small muted">theo thứ tự phụ thuộc</span>' });
}

/** Thẻ "Tài liệu khung": vài file chính, bấm mở; đủ danh sách ở tab File. */
function renderDocs(v: ProjectView): string {
  const files = (v.files ?? []).filter((f) => ['docs/BAO-CAO-DU-AN.md', 'PROMPT-DAY-DU.md', 'PROMPT.md', 'docs/TASKS.md', 'BAO-CAO-KHUNG.md', 'README.md', 'DECISIONS.md', 'docs/HDSD.md'].includes(f)).slice(0, 6);
  if (!files.length) return '';
  return box('Tài liệu khung', 'files', `<ul class="file-list compact">${files.map((f) => `<li><button type="button" class="file" data-file="${esc(f)}">${icon('file')}<code>${esc(f)}</code></button></li>`).join('')}</ul>`, { body: 'tight', right: '<button type="button" class="link small" data-ptab="files">Tab File</button>' });
}


const PART_NAME: Record<string, string> = { _foundation: 'Nền tảng', _integration: 'Tích hợp' };
const range = (ts: string[]) => (ts.length > 1 ? `${ts[0]}–${ts.at(-1)}` : (ts[0] ?? ''));

/** Bảng kết quả build từng phần (G4, vòng sửa, commit, token) và dựng lại khung. */
export function renderParts(v: ProjectView): string {
  const parts = v.build?.parts ?? [];
  if (!parts.length) return '';
  const rows = parts
    .map(
      (p) =>
        `<tr><th scope="row">${esc(PART_NAME[p.part] ?? `Module ${p.part}`)}</th><td>${esc(range(p.tasks))}</td><td><span class="chip ${p.g4.passed ? 'ok' : 'missing'}">G4 ${p.g4.passed ? 'đạt' : 'trượt'}</span>${p.g4.acceptance ? ` <span class="small muted" title="Test nghiệm thu đạt">test ${p.g4.acceptance.passed}/${p.g4.acceptance.total}</span>` : ''}</td><td class="num">${p.rounds}</td><td><code>${esc(p.commit.slice(0, 7))}</code>${p.branch ? ` <span class="muted">${esc(p.branch)}</span>` : ''}</td><td class="num" title="${esc(`Tổng ${num(p.tokensIn + p.tokensOut)} token, trong đó ${num(p.cacheReadTokens ?? 0)} đọc lại từ cache`)}">${num(p.tokensIn - (p.cacheReadTokens ?? 0) + p.tokensOut)}${p.freshSessions ? ` <span class="small muted">${p.freshSessions} phiên mới</span>` : ''}</td></tr>`,
    )
    .join('');
  const passed = parts.filter((p) => p.g4.passed).length;
  const total = sum(parts.map((p) => p.tokensIn - (p.cacheReadTokens ?? 0) + p.tokensOut));
  return box('Build từng phần', 'branch', `<details class="parts-all"${passed < parts.length ? ' open' : ''}><summary>${parts.length} phần · ${passed} đạt G4 · ${num(total)} token mới</summary><div class="table-wrap"><table class="mt"><thead><tr><th scope="col">Phần</th><th scope="col">Task</th><th scope="col">G4</th><th scope="col">Vòng sửa</th><th scope="col">Commit</th><th scope="col">Token mới</th></tr></thead><tbody>${rows}</tbody></table></div></details>
<details class="bb-pad"><summary>Dựng lại khung</summary><p class="muted">Đổi đề hoặc thiết kế: dựng lại khung, rồi build lại. Code cũ vẫn còn trong git.</p><button type="button" class="danger" data-action="build.rescaffold">Dựng lại khung (ghi đè code đã build)</button></details>`, { cls: 'parts mb', body: 'flush', right: '<span class="small muted">G4 + commit mỗi phần</span>' });
}

/** Khối "Build đủ chức năng" trên M4 (UC-19): chọn Lần lượt/Song song rồi bấm build; viền cam như mockup. */
/** Nút build: đội Agent đang chạy (dự án này hoặc dự án khác) thì tắt và ghi lý do, không cho bấm chồng. */
function buildButton(v: ProjectView, started: boolean): string {
  const label = started ? 'Build tiếp' : 'Build đủ chức năng';
  if (v.busy) {
    const why = v.busy.here ? 'Đội Agent đang chạy dự án này, chờ xong hoặc tạm dừng ở màn Đội Agent' : `Đội Agent đang chạy dự án ${v.busy.name}, chờ xong hoặc tạm dừng dự án đó`;
    return `<button type="button" class="big" data-action="build.start" disabled title="${esc(why)}">${icon('play')}${v.busy.here ? 'Đang chạy…' : label}</button>`;
  }
  return `<button type="button" class="cta big" data-action="build.start">${icon('play')}${label}</button>`;
}

/** Hướng nâng cấp và điểm cần chú ý, do Agent tư vấn độc lập đưa ra khi người dùng bấm (S2-121). */
export function renderAdvice(v: ProjectView): string {
  const a = v.advice;
  // Hai cột tách màu, mỗi gợi ý một thẻ hiện sẵn giải thích (S2-148).
  const use2 = (i: { title: string; detail: string; request?: string }) => (v.done4 ? `<button type="button" class="adv-add" data-advice="${esc(i.request || `${i.title}: ${i.detail}`)}" data-title="${esc(i.title)}">+ Đưa vào yêu cầu</button>` : '');
  const list = (cls: string, title: string, items: NonNullable<ProjectView['advice']>['upgrades']) => (items.length ? `<div class="adv-col ${cls}"><h4>${title}<span>${items.length} mục</span></h4><ol>${items.map((i, n) => `<li><b class="no">${cls === 'up' ? n + 1 : '!'}</b><div><h5>${esc(i.title)}</h5><p>${esc(i.detail)}</p>${use2(i)}</div></li>`).join('')}</ol></div>` : '');
  const body = a ? `<div class="adv-cols">${list('up', 'Hướng nâng cấp', a.upgrades)}${list('watch', 'Cần chú ý cải thiện', a.watch)}</div><p class="small muted">Lần hỏi này dùng khoảng ${num(a.tokens)} token.</p>` : '<p class="muted">Một Agent đứng ngoài đội đọc danh sách chức năng và gợi ý ngắn. Tốn một lời gọi AI.</p>';
  const doc = a ? `<button type="button" data-action="result.adviceDoc">${icon('file')}Mở bản chữ</button>` : '';
  return box('Gợi ý nâng cấp', 'rocket', `${body}<div class="acts"><button type="button" data-action="result.advice">${icon('play')}${a ? 'Hỏi lại' : 'Xin gợi ý'}</button>${doc}</div>`);
}

export function renderBuild(v: ProjectView): string {
  if (v.g3?.status !== 'passed') {
    return box('Build đủ chức năng', 'rocket', '<p class="muted">Khung cần qua G3 chạy thật trước khi build đủ chức năng.</p>');
  }
  const b = v.build ?? { request: null, parts: [], workers: 3 };
  // Đã có phần Tích hợp đạt G4 là build xong: không hiện "Build tiếp" (bấm cũng không còn phần nào để làm).
  if (b.parts.some((p) => p.part === '_integration' && p.g4.passed)) {
    return box('Build đủ chức năng', 'rocket', `<p><span class="chip ok">Đã build xong</span> ${b.parts.length} phần đạt G4.</p>
<p class="small muted">Đổi đề hoặc thiết kế thì dựng lại khung ở mục "Build từng phần" rồi build lại.</p>`, { cls: 'build-card2', right: avatar('build', 24) });
  }
  const mode = b.request?.mode ?? defaultBuildMode(v.scaffold?.counts.modules ?? 0);
  const radio = (value: string, label: string, hint: string) =>
    `<label class="opt"><input type="radio" name="buildMode" value="${value}"${mode === value ? ' checked' : ''}><span><b>${label}</b><span class="muted small">${hint}</span></span></label>`;
  return box('Build đủ chức năng', 'rocket', `<fieldset class="build-mode"><legend>Cách build</legend>${radio('sequential', 'Lần lượt', 'Một module mỗi lúc trên nhánh chính')}${radio('parallel', `Song song (${b.workers} worker)`, 'Mỗi module một git worktree, ghép lần lượt')}</fieldset>
${buildButton(v, b.parts.length > 0)}
<p class="small muted">Nền tảng → từng module (BE + FE, G4 + commit; trượt thì hoàn tác) → tích hợp và hướng dẫn sử dụng.</p>`, { cls: 'accent build-card2', right: avatar('build', 24) });
}

/** Khối giao diện trên M4: ảnh trang đầu của hướng đã chọn, trạng thái duyệt, mở M11. */
export function renderUi(v: ProjectView): string {
  const ui = v.ui;
  if (!ui?.chosen) return '';
  const all = ui.pages.filter((p) => p.direction === ui.chosen);
  // Trang web thật trước; chỉ có bộ nhận diện thì hiện nó.
  const pages = all.some((p) => p.id !== GUIDE_ID) ? all.filter((p) => p.id !== GUIDE_ID) : all;
  const shot = (p: (typeof all)[number]) => {
    const path = p.check.shots.find((x) => x.w === 1440)?.path;
    return { path, src: path ? v.uiShots?.[path] : undefined };
  };
  const first = pages[0] ? shot(pages[0]) : undefined;
  const name = ui.directions.find((d) => d.id === ui.chosen)?.name ?? ui.chosen;
  const thumbs = pages.map((p, n) => {
    const { path, src } = shot(p);
    if (!path) return '';
    return `<button type="button" class="pv-thumb${n ? '' : ' on'}" data-uishot${src ? '' : ` data-need-shot="${esc(path)}"`}>${src ? `<img src="${esc(src)}" alt="">` : '<i></i>'}<span>${esc(p.name || p.id)}</span></button>`;
  }).join('');
  return box(`${v.uiApproved ? 'Giao diện đã duyệt' : 'Giao diện chờ duyệt'}: ${esc(name)}`, 'eye', `${first?.src ? `<div class="pv-main"><img src="${esc(first.src)}" alt="Trang ${esc(pages[0]!.id)} ở 1440 px"></div>` : ''}
<div class="pv-thumbs">${thumbs}</div><p class="muted small">${all.length} trang mockup.</p>`, { cls: 'ui-block', right: '<button type="button" class="link small" data-screen="M11">Xem bản lớn</button>' });
}

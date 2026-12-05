// Màn M4 (Kết quả, UC-08) và khối duyệt thiết kế trên M3. Chỉ import kiểu để webview không phải gộp zod.
import type { ProjectView } from '@aipco/contracts';
import { esc } from './team-view.js';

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
export function renderQuality(v: ProjectView): string {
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
  return `<section class="card quality"><h2>Chất lượng requirement <span class="chip ${r.score >= G1 ? 'ok' : 'missing'}">${score(r.score)}/100 · G1 ${r.score >= G1 ? 'đạt' : 'chưa đạt'}</span></h2>
<p class="muted">Điểm do code chấm theo ISO/IEC/IEEE 29148, ngưỡng ${G1}.${v.criticReview || issues.length ? ' Agent Phản biện (AI) chỉ bắt lỗi nặng: mâu thuẫn, thiếu dữ liệu bắt buộc, trái tài liệu.' : ''}</p>
<table class="criteria"><tbody>${rows}</tbody></table>
${issues.length ? `<details open><summary>${issues.length} lỗ hổng AI tìm ra${tickets ? `, ${tickets} phiếu đã gửi Agent sở hữu` : ''}</summary><ul>${issues.slice(0, 30).map((x) => `<li><span class="chip ${x.severity === 'critical' ? 'missing' : ''}">${esc(ISSUE_KIND_NAMES[x.kind] ?? x.kind)} · ${esc(SEVERITY_NAMES[x.severity] ?? x.severity)}</span> <code>${esc(x.target)}</code> ${esc(x.message)}</li>`).join('')}</ul></details>` : ''}
${r.findings.length ? `<details><summary>${r.findings.length} chỗ code chấm ghi nhận</summary><ul>${r.findings.slice(0, 30).map((f) => `<li>${esc(f.message)}</li>`).join('')}</ul></details>` : ''}</section>`;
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
  return `<section class="card arch"><h2>Kiến trúc: ${esc(ARCH_NAMES[a.pattern] ?? a.pattern)}</h2>
<ul class="scores">${top.map((s) => `<li><b>${esc(ARCH_NAMES[s.pattern] ?? s.pattern)}</b> ${s.score} điểm <span class="muted">${esc(s.reasons.join('; '))}</span></li>`).join('')}</ul>
<div class="scroll"><table><thead><tr><th scope="col">Module</th><th scope="col">Requirement</th><th scope="col">Entity</th><th scope="col">Phụ thuộc</th></tr></thead><tbody>${modules}</tbody></table></div>
${a.roadmap.length ? `<h3>Lộ trình giai đoạn sau (chừa chỗ)</h3><ul>${a.roadmap.map((r) => `<li><b>${esc(r.name)}</b> <span class="muted">${esc(r.plan)}</span>${stress(r.name)}</li>`).join('')}</ul>` : ''}
<p class="muted">Hợp đồng chung <code>${esc(a.contractHash)}</code></p></section>`;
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

export function renderResult(v: ProjectView | null): string {
  if (!v) return '<p class="muted">Chưa chọn dự án. Mở "Dự án" và bấm việc cần làm tiếp của một dự án.</p>';
  const s = v.scaffold;
  if (!s) {
    return `<p class="muted">"${esc(v.name)}" chưa có khung project. Đội Agent dựng khung sau khi phân tích và thiết kế xong.</p><button type="button" data-screen="M3">Xem Đội Agent</button>`;
  }
  const ok = s.validator.errors === 0;
  const tiles = [
    ['Requirement', s.counts.requirements],
    ['Module', s.counts.modules],
    ['Bảng dữ liệu', s.counts.entities],
    ['API', s.counts.endpoints],
    ['Trang', s.counts.pages],
    ['File khung', s.files],
  ]
    .map(([k, n]) => `<div class="tile"><b>${num(n as number)}</b><span class="muted">${k}</span></div>`)
    .join('');
  const issues = s.validator.issues.length ? `<details${ok ? '' : ' open'}><summary>${s.validator.issues.length} ghi chú của Validator</summary><ul>${s.validator.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></details>` : '';
  return `<div class="result">
<p class="lead"><b>${esc(v.name)}</b> · khung project đã ghi vào <code>${esc(khungDir(v.dir, s.outDir))}</code></p>
<p><span class="chip ${ok ? 'ok' : 'missing'}">G3 ${ok ? 'đạt' : 'chưa đạt'}: Validator ${s.validator.errors} lỗi, ${s.validator.warnings} cảnh báo</span></p>
<div class="tiles">${tiles}</div>
${issues}
<div class="actions"><button type="button" class="primary" data-action="result.report">Mở báo cáo khung</button><button type="button" data-action="result.prompt">Mở PROMPT.md</button><button type="button" data-action="result.folder">Mở thư mục khung</button></div>
<p class="muted">Bước tiếp theo: build đủ chức năng bằng Claude Code trong thư mục khung, câu lệnh "Đọc PROMPT.md và thực hiện". Nút "Build đủ chức năng" tự động có ở bản sau.</p>
${renderUi(v)}
${renderQuality(v)}
${renderArchitecture(v)}
</div>`;
}

/** Khối giao diện trên M4: ảnh trang đầu của hướng đã chọn, trạng thái duyệt, mở M11. */
export function renderUi(v: ProjectView): string {
  const ui = v.ui;
  if (!ui?.chosen) return '';
  const first = ui.pages.find((p) => p.direction === ui.chosen);
  const path = first?.check.shots.find((x) => x.w === 1440)?.path;
  const src = path ? v.uiShots?.[path] : undefined;
  const name = ui.directions.find((d) => d.id === ui.chosen)?.name ?? ui.chosen;
  return `<section class="card ui-block"><h2>${v.uiApproved ? 'Giao diện đã duyệt' : 'Giao diện chờ duyệt'}: ${esc(name)}</h2>
${src ? `<img src="${esc(src)}" alt="Trang ${esc(first!.id)} ở 1440 px">` : ''}
<p class="muted">${ui.pages.filter((p) => p.direction === ui.chosen).length} trang mockup.</p><button type="button" data-screen="M11">Xem ở Duyệt giao diện</button></section>`;
}

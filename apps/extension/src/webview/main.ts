// Giao diện webview bản khung: khung bên điều hướng, tiêu đề màn, Kiểm tra môi trường (M9), Đội Agent (M3).
// Giao diện đầy đủ từng màn theo mockup sẽ thay file này.
import { nextBar } from './next-step.js';
import { addAdvice, dropAdvice } from './advice-pick.js';
import type { AiStatus, GithubView, KnowledgeSystem, NewProjectState, ToWebview, ProjectSummary, ProjectView, TeamSnapshot, UsageReport, DashboardView, StoryView, SidebarState, SettingsView } from '@aipco/contracts';
import './style.css';
import { setMediaBase } from './art.js';
import { renderEnv } from './env-view.js';
import { emptyDraft, renderNewProject, SAMPLE, wishList, type NewProjectDraft } from './new-project-view.js';
import { EMPTY_SEARCH, renderSkillPicker, toggleWish, type SkillSearch } from './skill-art.js';
import { px } from './pixel-icons.js';
import { ORBIT, renderProjects, type ProjectFilter, type ProjectsLayout, type ProjectsSort, type ProjectsViewState } from './projects-view.js';
import { renderDashboard } from './dashboard-view.js';
import { renderSidebar } from './sidebar-view.js';
import type { ProjectTab } from './project-tabs.js';
import { renderStory, type StoryFilter } from './story-view.js';
import { renderUsage, type UsagePlan, type UsageRange } from './usage-view.js';
import { renderTeam } from './team-view.js';
import { featureRows, fpUi, renderFpBody } from './feature-progress.js';
import { AGENT_DECIDES, MULTI_SEP, allQuestions, m2Draft, questionOrder, m2Features, renderM2, type M2Draft } from './m2-view.js';
import { renderResult, type GateId } from './result-view.js';
import { renderM11, type M11Confirm } from './m11-view.js';
import { renderKnowledge, type KbViewState } from './knowledge-view.js';
import { type GhFilter, renderGithub, renderGithubHome, scanKey } from './github-view.js';
import { renderSettings, type SettingsTab } from './settings-view.js';

type EnvCheck = { id: string; label: string; required: string; found: string | null; status: 'ok' | 'missing' | 'warn' | 'optional'; installable: boolean; hint: string | null };
type EnvReport = { checkedAt: string; checks: EnvCheck[] };
type Incoming =
  | { type: 'state'; screen: string; env: EnvReport | null; filter?: ProjectFilter }
  | { type: 'env.report'; report: EnvReport }
  | { type: 'error'; message: string }
  | { type: 'run.snapshot'; snapshot: TeamSnapshot }
  | { type: 'ai.status'; status: AiStatus }
  | { type: 'projects.list'; projects: ProjectSummary[] }
  | { type: 'm1.state'; state: NewProjectState }
  | { type: 'skills.results'; query: string; results: SkillSearch['results']; error: string | null }
  | { type: 'usage.report'; report: UsageReport; ai: Pick<AiStatus, 'mode' | 'apiKeySet'>; plan?: UsagePlan | null }
  | { type: 'dashboard.state'; view: DashboardView }
  | { type: 'story.state'; view: StoryView | null }
  | { type: 'sidebar.state'; state: SidebarState }
  | { type: 'project.view'; view: ProjectView | null }
  | { type: 'ui.confirmBusiness'; text: string; term: string }
  | { type: 'ui.shots'; shots: Record<string, string> }
  | { type: string };

declare function acquireVsCodeApi(): { postMessage(msg: unknown): void };
const vscode = acquireVsCodeApi();
const app = document.getElementById('app')!;
setMediaBase(document.body.dataset.media ?? null);

const TITLE: Record<string, string> = {
  M0: 'Dự án', M1: 'Dự án mới', M2: 'Chức năng & hỏi lại', M3: 'Đội Agent', M4: 'Kết quả', M5: 'GitHub', M6: 'Story',
  M7: 'Usage & hạn mức', M8: 'Dashboard', M9: 'Kiểm tra môi trường', M10: 'Bộ tri thức', M11: 'Duyệt giao diện', M12: 'Cài đặt',
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
const go = (screen: string, filter?: string) => vscode.postMessage({ type: 'navigate', screen, ...(filter ? { filter } : {}) });

let sideState: SidebarState | null = null;
function sidebar(): void {
  app.innerHTML = renderSidebar(sideState, document.body.dataset.mark ?? null);
  applySizes(app);
}
// Khung bên: bấm mục menu, dự án gần đây, Cài đặt, Trợ giúp (gắn một lần, nội dung vẽ lại khi có dữ liệu mới).
if (document.body.dataset.screen === 'sidebar') {
  app.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const g = t.closest<HTMLButtonElement>('button[data-go]');
    if (g) return go(g.dataset.go!, g.dataset.filter);
    const st = t.closest<HTMLButtonElement>('button[data-stop]');
    if (st) return post({ type: 'projects.action', id: st.dataset.stop, action: 'stop' });
    const r = t.closest<HTMLButtonElement>('button[data-project]');
    if (r) return post({ type: 'projects.action', id: r.dataset.project, action: r.dataset.done === 'true' ? 'build' : 'review', screen: 'M3' });
    const c = t.closest<HTMLButtonElement>('button[data-cmd]');
    if (c) post({ type: 'sidebar.command', cmd: c.dataset.cmd });
  });
}

let env: EnvReport | null = null;
let team: TeamSnapshot | null = null;
/** Token cộng dồn của lần chạy theo thời gian (tối đa 31 mốc) để vẽ đồ thị ở dock M3; đổi lần chạy thì làm lại. */
let tokMarks: number[] = [];
let tokRun: string | null = null;
/** Lỗi người dùng đã bấm Dừng để cất đi; lỗi khác thì hiện lại. */
let closedError: string | null = null;
const tokSeries = () => tokMarks.slice(1).map((v, i) => Math.max(0, v - tokMarks[i]!));
let ai: AiStatus | null = null;
let projects: ProjectSummary[] | null = null;
const projView: ProjectsViewState = { filter: 'all', query: '', layout: 'orbit' };
let m1: NewProjectState | null = null;
let draft: NewProjectDraft | null = null;
let usage: { report: UsageReport; ai: Pick<AiStatus, 'mode' | 'apiKeySet'>; plan: UsagePlan | null } | null = null;
let dash: DashboardView | null = null;
let story: { view: StoryView | null } | null = null;
let storyFilter: StoryFilter = 'all';
let storyQuery = '';
/** M10: bộ tri thức và bản đang sửa (chỉ trong webview cho tới khi bấm Lưu). */
let kb: KbViewState | null = null;
/** M5: dữ liệu GitHub của dự án đang làm (extension gửi). */
let gh: GithubView | null = null;
let range: UsageRange = 14;
/** M12: Settings hiện tại (extension gửi) và tab đang mở. */
let settings: SettingsView | null = null;
let sTab: SettingsTab = 'ai';
let view: ProjectView | null = null;
/** Tab đang mở của M4 (Tổng quan, File, Cấu hình). */
let m4Tab: ProjectTab = 'overview';
let m2d: M2Draft | null = null;
/** Câu đang hỏi ở khối "Spec hỏi bạn" (M2 hỏi từng câu). */
let m2Q = 0;
const post = (m: unknown) => vscode.postMessage(m);
/** CSP của webview chặn style viết trong thẻ: HTML ghi số đo vào data-h/data-w, gán kích thước bằng JS (CSSOM được phép). */
function applySizes(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[data-h]').forEach((e) => { e.style.height = `${Number(e.dataset.h) || 0}%`; });
  root.querySelectorAll<HTMLElement>('[data-w]').forEach((e) => { e.style.width = `${Number(e.dataset.w) || 0}%`; });
  root.querySelectorAll<HTMLElement>('[data-l]').forEach((e) => { e.style.left = `${Number(e.dataset.l) || 0}%`; });
  root.querySelectorAll<HTMLElement>('[data-p]').forEach((e) => { e.style.setProperty('--p', String(Number(e.dataset.p) || 0)); });
}
const loading = (text: string) => el('p', { class: 'muted' }, text);

/* Quỹ đạo M0 tự quay (vòng trong nhanh hơn) và kéo chuột để xoay. Góc giữ qua các lần vẽ lại;
   chuột đặt lên hành tinh thì dừng cho dễ bấm; giảm chuyển động thì chỉ quay khi kéo. */
const ORB_SPEED = [1.7, 1.2, 0.85, 0.6];
const orb = { t: 0, drag: 0, raf: 0, moved: false, off: () => {} };
function startOrbit(root: HTMLElement): void {
  cancelAnimationFrame(orb.raf);
  orb.off();
  const svg = root.querySelector<SVGSVGElement>('svg.orbit');
  if (!svg) return;
  const planets = Array.from(svg.querySelectorAll<SVGGElement>('g.planet')).map((g) => ({ g, a: Number(g.dataset.a) || 0, ri: Number(g.dataset.ri) || 0 }));
  const link = svg.querySelector<SVGLineElement>('.pl-link');
  const place = () => {
    for (const p of planets) {
      const ang = p.a + orb.t * ORB_SPEED[p.ri]! + orb.drag;
      const x = ORBIT.C + ORBIT.R[p.ri]! * Math.cos(ang);
      const y = ORBIT.C + ORBIT.R[p.ri]! * Math.sin(ang);
      p.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      if (link && p.g.classList.contains('sel')) { link.setAttribute('x2', x.toFixed(1)); link.setAttribute('y2', y.toFixed(1)); }
    }
  };
  place();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let hover = false;
  let drag: { a0: number; d0: number; x: number; y: number } | null = null;
  const angleAt = (e: PointerEvent) => {
    const m = svg.getScreenCTM();
    if (!m) return 0;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return Math.atan2(pt.y - ORBIT.C, pt.x - ORBIT.C);
  };
  svg.addEventListener('pointerover', (e) => { hover = !!(e.target as Element).closest('g.planet'); });
  svg.addEventListener('pointerleave', () => { hover = false; });
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { a0: angleAt(e), d0: orb.drag, x: e.clientX, y: e.clientY };
    orb.moved = false;
  });
  const move = (e: PointerEvent) => {
    if (!drag) return;
    if (!orb.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    orb.moved = true;
    svg.classList.add('dragging');
    orb.drag = drag.d0 + angleAt(e) - drag.a0;
    place();
  };
  const up = () => { drag = null; svg.classList.remove('dragging'); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  orb.off = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); orb.off = () => {}; };
  // Kéo xong thì không tính là bấm chọn hành tinh.
  svg.addEventListener('click', (e) => { if (orb.moved) { e.stopPropagation(); orb.moved = false; } }, true);
  let last = performance.now();
  const tick = (now: number) => {
    if (!svg.isConnected) { orb.off(); return; }
    const dt = Math.min(64, now - last);
    last = now;
    if (!still && !hover && !drag) { orb.t += dt * 0.00009; place(); }
    orb.raf = requestAnimationFrame(tick);
  };
  orb.raf = requestAnimationFrame(tick);
}

/* M0 Tất cả dự án */
function projectsView(): HTMLElement {
  const box = el('section', { class: 'm0-box' });
  if (!projects) return loading('Đang đọc danh sách dự án…');
  box.innerHTML = renderProjects(projects, projView, new Date());
  applySizes(box);
  startOrbit(box);
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const f = t.closest<HTMLButtonElement>('button[data-filter]');
    if (f) {
      projView.filter = f.dataset.filter as ProjectFilter;
      screen('M0');
      return;
    }
    const ps = t.closest<HTMLElement>('[data-pselect]');
    if (ps) {
      projView.selected = ps.dataset.pselect;
      screen('M0');
      return;
    }
    const l = t.closest<HTMLButtonElement>('button[data-layout]');
    if (l) {
      projView.layout = l.dataset.layout as ProjectsLayout;
      screen('M0');
      return;
    }
    const b = t.closest<HTMLButtonElement>('button[data-action]');
    if (!b) return;
    if (b.dataset.action === 'new') go('M1');
    else post({ type: 'projects.action', id: b.dataset.id, action: b.dataset.action, ...(b.dataset.review ? { screen: b.dataset.review } : {}) });
  });
  // Hành tinh trên quỹ đạo là <g role="button">: Enter, Space chọn như bấm chuột.
  box.addEventListener('keydown', (e) => {
    const g = (e.target as Element).closest?.('g[data-pselect]');
    if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    projView.selected = (g as SVGElement).dataset.pselect;
    screen('M0');
    app.querySelector<SVGElement>(`g[data-pselect="${CSS.escape(projView.selected ?? '')}"]`)?.focus();
  });
  box.addEventListener('change', (e) => {
    const sel = e.target as HTMLSelectElement;
    if (!sel.matches('[data-psort]')) return;
    projView.sort = sel.value as ProjectsSort;
    screen('M0');
  });
  box.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement;
    if (!i.matches('[data-search]')) return;
    projView.query = i.value;
    const pos = i.selectionStart ?? i.value.length;
    screen('M0');
    const again = app.querySelector<HTMLInputElement>('[data-search]');
    again?.focus();
    again?.setSelectionRange(pos, pos);
  });
  return box;
}

/* M1 Dự án mới: giữ bản nháp trong webview, extension kiểm lại khi tạo */
function readDraft(form: HTMLFormElement): NewProjectDraft {
  const f = new FormData(form);
  const v = (k: string) => String(f.get(k) ?? '');
  const models = { ...(draft?.models ?? m1!.models) };
  for (const k of Object.keys(models)) models[k as keyof typeof models] = v(`model.${k}`) || models[k as keyof typeof models];
  return {
    name: v('name'), description: v('description'), sourceKind: v('sourceKind') === 'docs' ? 'docs' : 'knowledge', system: v('system'),
    webStyle: v('webStyle'), webPalette: v('webPalette') === 'custom' ? `${v('webC1')},${v('webC2')}` : v('webPalette'),
    uiStyle: (v('uiStyle') || 'am-cung') as NewProjectDraft['uiStyle'], autoUi: f.has('autoUi'), ui3d: f.has('ui3d'), uiPagesAll: f.has('uiPagesAll'), runMode: v('runMode') === 'review' ? 'review' : 'auto', askLevel: v('askLevel') === 'advanced' ? 'advanced' : 'basic',
    budgetTokens: v('budgetTokens'), budgetMinutes: v('budgetMinutes'), workers: v('workers') || '3', buildAfterScaffold: f.has('buildAfterScaffold'), compareUi: f.has('compareUi'),
    testEdge: f.has('testEdge'), testUi: f.has('testUi'), testSecurity: f.has('testSecurity'),
    // Ô skill không là ô form: giữ trong bản nháp, thêm/bỏ qua các thẻ (xem skillEvents).
    skillWishes: draft?.skillWishes ?? '',
    agents: { accept: f.has('agent.accept'), critic: f.has('agent.critic'), ux: f.has('agent.ux'), test: f.has('agent.test') },
    preset: (v('preset') || 'balanced') as NewProjectDraft['preset'], models,
  };
}
/**
 * Ô skill ở M1: bấm thẻ vẽ sẵn để thêm/bỏ, × để bỏ, gõ rồi Enter hoặc dấu phẩy để thêm, Backspace ở ô trống bỏ thẻ cuối.
 * Chỉ vẽ lại khối skill (không vẽ lại cả màn hình) nên giao diện không nhảy, con trỏ vẫn ở ô nhập.
 */
/** Ô tìm skill ở M1: chữ đang gõ và kết quả skills.sh (giữ khi vẽ lại khối skill). */
let skillSearch: SkillSearch = EMPTY_SEARCH;
let skillTimer: ReturnType<typeof setTimeout> | undefined;
/** Vẽ lại riêng khối skill của M1 (không vẽ lại cả màn hình); giữ con trỏ ở ô nhập nếu cần. */
function redrawSkills(focus: boolean): void {
  const pick = document.querySelector('[data-skill-pick]');
  if (!pick || !draft) return;
  pick.outerHTML = renderSkillPicker(wishList(draft), '', skillSearch);
  if (focus) {
    const input = document.querySelector<HTMLInputElement>('[data-skill-input]');
    input?.focus();
    input?.setSelectionRange(input.value.length, input.value.length);
  }
}
/** Kết quả tìm từ extension: chỉ nhận khi đúng chữ đang gõ (bỏ kết quả của lần gõ cũ). */
function onSkillResults(m: { query: string; results: SkillSearch['results']; error: string | null }): void {
  if (m.query.trim() !== skillSearch.query.trim()) return;
  skillSearch = { ...skillSearch, loading: false, results: m.results, error: m.error };
  redrawSkills(document.activeElement?.matches('[data-skill-input]') ?? false);
}

/**
 * Ô skill ở M1: gõ để lọc thẻ vẽ sẵn và tìm trên skills.sh (dừng gõ 450 ms mới tìm), bấm kết quả hoặc thẻ để thêm/bỏ,
 * × để bỏ, Enter hoặc dấu phẩy để thêm đúng chữ đang gõ, Backspace ở ô trống bỏ thẻ cuối.
 * Chỉ vẽ lại khối skill nên giao diện không nhảy, con trỏ vẫn ở ô nhập.
 */
function skillEvents(box: HTMLElement, form: HTMLFormElement): void {
  const set = (list: string[], focus: boolean, clearQuery = false) => {
    draft = { ...readDraft(form), skillWishes: list.join('\n') };
    if (clearQuery) skillSearch = EMPTY_SEARCH;
    redrawSkills(focus);
    // Bảng tóm tắt bên phải (khối skill vẽ lại riêng nên cập nhật dòng này tại chỗ).
    const sum = form.querySelector<HTMLElement>('[data-sum-skills] .v');
    if (sum) sum.textContent = list.length ? list.join(' · ') : 'Chưa chọn';
  };
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (!draft) return;
    const add = t.closest<HTMLElement>('[data-skill-add]');
    if (add) return set(toggleWish(wishList(draft), add.dataset.skillAdd ?? ''), true, !!add.closest('.sk-results'));
    const del = t.closest<HTMLElement>('[data-skill-del]');
    if (del) return set(toggleWish(wishList(draft), del.dataset.skillDel ?? '', false), true);
    if (t.closest('.sk-box')) box.querySelector<HTMLInputElement>('[data-skill-input]')?.focus();
  });
  box.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (!draft || !t.matches('[data-skill-input]')) return;
    const q = t.value;
    const searchable = q.trim().length >= 2;
    skillSearch = { query: q, loading: searchable, results: null, error: null };
    redrawSkills(true);
    clearTimeout(skillTimer);
    if (searchable) skillTimer = setTimeout(() => post({ type: 'skills.search', query: q.trim().slice(0, 80) }), 450);
  });
  box.addEventListener('keydown', (e) => {
    const t = e.target as HTMLInputElement;
    if (!draft || !t.matches('[data-skill-input]')) return;
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (t.value.trim()) set(toggleWish(wishList(draft), t.value, true), true, true);
    } else if (e.key === 'Escape' && t.value) {
      set(wishList(draft), true, true);
    } else if (e.key === 'Backspace' && !t.value) {
      const list = wishList(draft);
      if (list.length) set(list.slice(0, -1), true);
    }
  });
}

/** Loại hệ thống chọn từ M10 "Dùng cho dự án mới": điền sẵn vào M1 lần mở tới. */
let pendingSystem: string | null = null;
function newProjectView(): HTMLElement {
  if (!m1) return loading('Đang chuẩn bị form…');
  draft ??= emptyDraft(m1);
  if (pendingSystem) {
    draft = { ...draft, sourceKind: 'knowledge', system: pendingSystem };
    pendingSystem = null;
  }
  const box = el('section', { class: 'm1-box' });
  box.innerHTML = renderNewProject(m1, draft);
  const form = box.querySelector<HTMLFormElement>('form')!;
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    draft = readDraft(form);
    if (t.name === 'preset') draft.models = { ...m1!.presets[draft.preset] };
    // Chọn thẻ (gói model, cách chạy, mức hỏi, phong cách): đổi tại chỗ, không vẽ lại cả màn để khung không nhảy
    // và ảnh rồng không tải lại. Model nào không có trong danh sách chọn thì mới vẽ lại.
    if (t.type === 'radio' && t.name !== 'sourceKind') {
      form.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${t.name}"]`).forEach((r) => r.closest('label')?.classList.toggle('on', r.checked));
      if (t.name !== 'preset') return;
      let missing = false;
      for (const [a, m] of Object.entries(draft.models)) {
        const sel = form.querySelector<HTMLSelectElement>(`select[name="model.${a}"]`);
        if (!sel) continue;
        if (Array.from(sel.options).some((o) => o.value === m)) sel.value = m;
        else missing = true;
      }
      if (missing) screen('M1');
      return;
    }
    if (t.type === 'radio') screen('M1');
    // Công tắc Agent: vẽ lại để thẻ mờ/sáng và chữ Đang bật/tắt đúng; giữ focus ở công tắc vừa bấm.
    if (t.getAttribute('role') === 'switch') {
      screen('M1');
      document.querySelector<HTMLInputElement>(`input[name="${t.name}"]`)?.focus();
    }
  });
  skillEvents(box, form);
  // Ctrl+Enter (Cmd+Enter trên mac) ở bất kỳ ô nào = bấm "Đề xuất chức năng".
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      form.querySelector<HTMLButtonElement>('button[data-action="m1.create"]')?.click();
    }
  });
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const s = t.closest<HTMLButtonElement>('button[data-screen]');
    if (s) return go(s.dataset.screen!);
    const b = t.closest<HTMLButtonElement>('button[data-action]');
    if (!b) return;
    draft = readDraft(form);
    const a = b.dataset.action!;
    if (a === 'm1.sample') {
      draft = { ...draft, ...SAMPLE };
      screen('M1');
    } else if (a === 'm1.workers') {
      // Nút −/+ cạnh số worker: đổi tại chỗ trong khoảng 1–6, không vẽ lại cả màn.
      const input = form.querySelector<HTMLInputElement>('input[name="workers"]')!;
      const n = Math.min(6, Math.max(1, (Number(input.value) || 3) + Number(b.dataset.step ?? 0)));
      input.value = String(n);
      draft = { ...draft, workers: String(n) };
      form.querySelectorAll<HTMLButtonElement>('button[data-action="m1.workers"]').forEach((x) => { x.disabled = Number(x.dataset.step) < 0 ? n <= 1 : n >= 6; });
    } else if (a === 'm1.pickMockup' || a === 'm1.clearMockup') {
      post({ type: a });
    } else if (a === 'm1.writeSrs') {
      post({ type: 'm1.writeSrs', name: draft.name, description: draft.description });
    } else if (a === 'm1.create') {
      // Chữ đang gõ dở trong ô skill (chưa Enter) cũng tính là một ý.
      const pending = box.querySelector<HTMLInputElement>('[data-skill-input]')?.value ?? '';
      if (pending.trim()) draft = { ...draft, skillWishes: toggleWish(wishList(draft), pending, true).join('\n') };
      post({ type: 'm1.create', draft });
    }
    else post({ type: a });
  });
  return box;
}

/* M6 Story */
function storyView(): HTMLElement {
  if (!story) return loading('Đang dựng dòng thời gian…');
  const box = el('section', { class: 'm6-box' });
  box.innerHTML = renderStory(story.view, storyFilter, storyQuery);
  applySizes(box);
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const f = t.closest<HTMLButtonElement>('button[data-filter]');
    if (f) {
      storyFilter = f.dataset.filter as StoryFilter;
      screen('M6');
      return;
    }
    const s = t.closest<HTMLButtonElement>('button[data-screen]');
    if (s) return go(s.dataset.screen!);
    if (t.closest('button[data-action="story.export"]')) return post({ type: 'story.export' });
    // "+n xem tất cả" / "Thu gọn": bật tắt mọi giả định tại chỗ (không vẽ lại màn).
    const more = t.closest<HTMLButtonElement>('button[data-action="story.decisions"]');
    if (more) {
      const all = !!more.closest('.dchips')?.classList.toggle('all');
      more.textContent = all ? 'Thu gọn' : (more.dataset.more ?? 'Xem tất cả');
      more.setAttribute('aria-expanded', String(all));
      return;
    }
    // Phát lại: làm nổi lần lượt từng khoảnh khắc của 4 chương; giảm chuyển động thì chỉ cuộn tới chương đầu.
    if (t.closest('button[data-action="story.replay"]')) {
      const items = Array.from(box.querySelectorAll<HTMLElement>('.chp .mo'));
      box.querySelector('.ch4')?.scrollIntoView({ block: 'nearest' });
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      items.forEach((m) => m.classList.remove('lit'));
      // Đầu phát chạy dọc thanh tua cùng nhịp với các khoảnh khắc.
      const pl = box.querySelector<HTMLElement>('.player');
      if (pl) {
        pl.style.setProperty('--dur', `${Math.max(2, items.length * 1.2)}s`);
        pl.classList.remove('playing');
        void pl.offsetWidth;
        pl.classList.add('playing');
        setTimeout(() => pl.classList.remove('playing'), items.length * 1200 + 800);
      }
      items.forEach((m, i) => setTimeout(() => { items.forEach((x) => x.classList.remove('lit')); m.classList.add('lit'); }, i * 1200));
      setTimeout(() => items.forEach((x) => x.classList.remove('lit')), items.length * 1200 + 800);
    }
  });
  // Gõ tìm: vẽ lại danh sách, giữ con trỏ trong ô.
  box.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement;
    if (!i.matches('[data-story-search]')) return;
    storyQuery = i.value;
    const pos = i.selectionStart ?? i.value.length;
    screen('M6');
    const again = app.querySelector<HTMLInputElement>('[data-story-search]');
    again?.focus();
    again?.setSelectionRange(pos, pos);
  });
  return box;
}

/* M8 Dashboard */
function dashView(): HTMLElement {
  if (!dash) return loading('Đang tổng hợp số liệu…');
  const box = el('section', { class: 'm8-box' });
  box.innerHTML = renderDashboard(dash);
  applySizes(box);
  box.querySelector<HTMLSelectElement>('select[data-dash="project"]')?.addEventListener('change', (e) => {
    const v = (e.target as HTMLSelectElement).value;
    post({ type: 'dashboard.select', id: v || null });
  });
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const s = t.closest<HTMLButtonElement>('button[data-screen]');
    if (s) return go(s.dataset.screen!);
    // Việc cần xử lý: duyệt mở Đội Agent (dòng báo có nút tới đúng màn), chạy tiếp, build mở Tổng quan.
    const p = t.closest<HTMLButtonElement>('button[data-project]');
    if (p) post({ type: 'projects.action', id: p.dataset.project, action: p.dataset.act, ...(p.dataset.act === 'review' ? { screen: 'M3' } : {}) });
  });
  return box;
}

/* M7 Usage & hạn mức */
function usageView(): HTMLElement {
  if (!usage) return loading('Đang tổng hợp số liệu…');
  const box = el('section', { class: 'm7-box' });
  box.innerHTML = renderUsage(usage.report, range, usage.ai, usage.plan ?? null);
  applySizes(box);
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const sc = t.closest<HTMLButtonElement>('button[data-screen]');
    if (sc) return go(sc.dataset.screen!);
    const r = t.closest<HTMLButtonElement>('button[data-range]');
    if (r) {
      range = Number(r.dataset.range) as UsageRange;
      screen('M7');
      return;
    }
    const b = t.closest<HTMLButtonElement>('button[data-action]');
    if (!b) return;
    if (b.dataset.action === 'limits.save') saveLimits(box);
    else post({ type: b.dataset.action });
  });
  return box;
}

/** Form hạn mức (M7, M12): đọc form[data-form="limits"] rồi gửi limits.save. */
function saveLimits(root: HTMLElement): void {
  const form = root.querySelector<HTMLFormElement>('form[data-form="limits"]');
  if (!form) return;
  const f = new FormData(form);
  const n = (k: string) => Math.max(0, Number(f.get(k) ?? 0) || 0);
  post({ type: 'limits.save', limits: { monthlyTokens: Math.floor(n('monthlyTokens')), monthlyUsd: n('monthlyUsd'), warnPercent: Math.min(100, Math.floor(n('warnPercent'))), onLimit: f.get('onLimit') === 'warn' ? 'warn' : 'pause', perRunTokens: Math.floor(n('perRunTokens')) } });
}

/* M12 Cài đặt: đổi là gửi settings.set ngay (extension ghi Settings rồi gửi lại settings.state). */
function settingsView(): HTMLElement {
  const box = el('section', { class: 'm12-box' });
  const lines = env?.checks.map((c) => ({ label: c.label, status: c.status })) ?? null;
  box.innerHTML = renderSettings(ai, settings, sTab, lines);
  const set = (patch: Record<string, unknown>) => post({ type: 'settings.set', patch });
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    // Chip nhảy và "Việc hay làm" (Đổi gói, Sửa hạn mức): cuộn tới nhóm, không vẽ lại.
    const j = t.closest<HTMLButtonElement>('button[data-sjump]');
    if (j) {
      box.querySelectorAll<HTMLButtonElement>('.jump12 button').forEach((x) => x.classList.toggle('on', x.dataset.sjump === j.dataset.sjump));
      box.querySelector<HTMLElement>(`#s-${j.dataset.sjump}`)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    const tab = t.closest<HTMLButtonElement>('button[data-stab]');
    if (tab) {
      sTab = tab.dataset.stab as SettingsTab;
      return screen('M12');
    }
    const s = t.closest<HTMLButtonElement>('button[data-screen]');
    if (s) return go(s.dataset.screen!);
    const b = t.closest<HTMLButtonElement>('button');
    if (!b || b.disabled) return;
    // Nút nằm trong label của radio (vd. Đặt key): không để bấm nút chọn luôn radio.
    if (b.closest('label')) e.preventDefault();
    if (b.dataset.setAct === 'openJson') post({ type: 'settings.openJson' });
    else if (b.dataset.set === 'models.reset') set({ key: 'models.reset' });
    else if (b.dataset.resetAgent) set({ key: 'model', agent: b.dataset.resetAgent, value: null });
    else if (b.dataset.step === 'workers' && settings) set({ key: 'workers', value: Math.min(6, Math.max(1, settings.workers + Number(b.dataset.d))) });
    else if (b.dataset.setBool) set({ key: b.dataset.setBool, value: b.getAttribute('aria-checked') !== 'true' });
    else if (b.dataset.action === 'limits.save') saveLimits(box);
    else if (b.dataset.action) post({ type: b.dataset.action });
  });
  // Ô tìm: ẩn nhóm không khớp (theo tiêu đề, nhãn, từ khóa của nhóm), bỏ dấu khi so.
  box.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement;
    if (!i.matches('[data-sfind]')) return;
    const fold = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();
    const q = fold(i.value.trim());
    let shown = 0;
    box.querySelectorAll<HTMLElement>('.sgroup').forEach((g) => {
      const hit = !q || fold(`${g.dataset.sg ?? ''} ${g.textContent ?? ''}`).includes(q);
      g.hidden = !hit;
      if (hit) shown++;
    });
    const none = box.querySelector<HTMLElement>('[data-snone]');
    if (none) none.hidden = shown > 0;
  });
  box.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement | HTMLSelectElement;
    if (t.matches('select.model')) set({ key: 'model', agent: t.dataset.agent, value: t.value });
    else if (t.matches('input[type="radio"][name="ai.mode"], input[type="radio"][name="models.preset"]')) set({ key: t.name, value: t.value });
    else if (t.matches('input[data-set-num]')) {
      const i = t as HTMLInputElement;
      const v = Math.floor(Number(i.value));
      // Ngoài khoảng thì không gửi (extension cũng kiểm lại); báo ngay trên ô.
      const ok = Number.isFinite(v) && v >= Number(i.min) && v <= Number(i.max);
      i.setAttribute('aria-invalid', String(!ok));
      if (ok) set({ key: i.dataset.setNum, value: v });
    }
  });
  return box;
}

/* M9 Kiểm tra môi trường + AI và model */
function envView(): HTMLElement {
  const box = el('section', { class: 'm9-box' });
  box.innerHTML = renderEnv(env as Parameters<typeof renderEnv>[0], ai);
  applySizes(box);
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const s = t.closest<HTMLButtonElement>('button[data-screen]');
    if (s) return go(s.dataset.screen!);
    const b = t.closest<HTMLButtonElement>('button[data-action]');
    if (b && !b.disabled) post({ type: b.dataset.action });
  });
  return box;
}

function teamView(): HTMLElement {
  const box = el('section', { class: 'team-box' });
  // Chạy thử bằng Agent giả thì không vẽ dữ liệu dự án thật.
  const draw = () => {
    box.innerHTML = team ? renderTeam(team, view, tokSeries()) : '<p class="muted">Đang tải…</p>';
    const bar = box.querySelector<HTMLElement>('.ex-bar');
    if (bar && bar.dataset.key === closedError) bar.hidden = true;
    applySizes(box);
  };
  draw();
  // Tiến độ chức năng (S2-86): gập/mở khung giữ qua các lần vẽ lại; lọc module, mở thẻ vẽ lại tại chỗ; gõ tìm chỉ vẽ lại ba cột.
  box.addEventListener('toggle', (e) => {
    const d = e.target as HTMLDetailsElement;
    if (d.matches('[data-fp-box]')) fpUi.box = d.open;
  }, true);
  box.addEventListener('input', (e) => {
    const q = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-fp-q]');
    if (!q || !team) return;
    fpUi.q = q.value;
    const body = box.querySelector<HTMLElement>('[data-fp-body]');
    if (body) { body.innerHTML = renderFpBody(featureRows(team, view)); applySizes(body); }
  });
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const fo = t.closest<HTMLButtonElement>('button[data-fp-open]');
    if (fo) {
      const id = fo.dataset.fpOpen!;
      if (fpUi.open.has(id)) fpUi.open.delete(id); else fpUi.open.add(id);
      return draw();
    }
    const more = t.closest<HTMLButtonElement>('button[data-fp-more]');
    if (more) {
      const col = more.dataset.fpMore!;
      if (fpUi.more.has(col)) fpUi.more.delete(col); else fpUi.more.add(col);
      return draw();
    }
    const fm = t.closest<HTMLButtonElement>('button[data-fp-mod]');
    if (fm) { fpUi.mod = fm.dataset.fpMod!; return draw(); }
    const s = t.closest<HTMLButtonElement>('button[data-screen]');
    if (s) return go(s.dataset.screen!);
    const b = t.closest<HTMLButtonElement>('button[data-action]');
    if (!b || b.disabled) return;
    if (b.dataset.action === 'result.prompt') post({ type: 'result.open', target: 'prompt' });
    else if (b.dataset.action === 'result.folder') post({ type: 'result.open', target: 'folder' });
    else if (b.dataset.action === 'design.choosePattern') post({ type: 'design.choosePattern', pattern: b.dataset.pattern });
    else if (b.dataset.action?.startsWith('change.')) return;
    else if (b.dataset.action === 'error.close') {
      const bar = b.closest<HTMLElement>('.ex-bar')!;
      closedError = bar.dataset.key ?? null;
      bar.hidden = true;
    }
    else if (b.dataset.action === 'critic.fix') post({ type: 'critic.fix', ...(b.dataset.index ? { index: Number(b.dataset.index) } : {}) });
    else vscode.postMessage({ type: b.dataset.action });
    // Bấm một lần là đủ: tắt nút tới khi trạng thái mới về (vẽ lại), tránh gửi Chạy tiếp/Tạm dừng hai lần.
    if (b.dataset.action === 'run.pause' || b.dataset.action === 'run.stop' || b.dataset.action === 'run.resume' || b.dataset.action === 'design.approve' || b.dataset.action === 'critic.fix' || b.dataset.action === 'design.choosePattern') {
      b.disabled = true;
      if (b.dataset.action === 'run.pause' || b.dataset.action === 'run.stop') b.textContent = 'Đang dừng…';
    }
  });
  return box;
}

/** Yêu cầu bổ sung (S2-75) ở mọi màn: gửi nội dung ô nhập gần nhất, duyệt, hủy theo mã CR. Bấm một lần là tắt nút. */
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action^="change."]');
  if (!b || b.disabled) return;
  if (b.dataset.action === 'change.submit') {
    const text = b.closest('section, .box, form, div')?.querySelector<HTMLTextAreaElement>('textarea[data-change="text"]')?.value.trim() ?? '';
    if (!text) return;
    post({ type: 'change.submit', text });
  } else post({ type: b.dataset.action, id: b.dataset.id });
  b.disabled = true;
});

/** M3: phím Space (khi không gõ trong ô nhập) = Tạm dừng lúc đội Agent đang chạy (bản vẽ v4: dock ghi "Space tạm dừng"). */
document.addEventListener('keydown', (e) => {
  if (e.key !== ' ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.body.dataset.screen !== 'M3' || team?.status !== 'running' || team.stopping || (view?.busy && !view.busy.here)) return;
  const t = e.target as HTMLElement;
  if (t.closest('input, textarea, select, button, [contenteditable="true"], summary, a')) return;
  e.preventDefault();
  post({ type: 'run.pause' });
});

/* M2 Chức năng & hỏi lại */
/** Bộ lọc module của bảng chức năng M2 (chỉ trong webview). */
let m2Mod = 'all';
function m2View(): HTMLElement {
  const box = el('section', { class: 'm2-box' });
  box.innerHTML = renderM2(view, m2d, m2Mod, m2Q);
  box.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (!m2d) return;
    if (t.dataset.skill) m2d.skills = t.checked ? [...new Set([...m2d.skills, t.dataset.skill])] : m2d.skills.filter((x) => x !== t.dataset.skill);
    else if (t.dataset.keep) m2d.removed = t.checked ? m2d.removed.filter((x) => x !== t.dataset.keep) : [...m2d.removed, t.dataset.keep];
    else if (t.dataset.qm) {
      // Chọn nhiều: nối các ô đã tick theo thứ tự lựa chọn.
      const picked = Array.from(box.querySelectorAll<HTMLInputElement>(`input[data-qm="${t.dataset.qm}"]:checked`)).map((x) => x.value);
      m2d.answers[t.dataset.qm] = picked.join(MULTI_SEP);
    } else if (t.dataset.q) {
      // Ô "Ý khác" để trống thì quay về đáp án đề xuất.
      const q = allQuestions(view!).find((x) => x.id === t.dataset.q);
      m2d.answers[t.dataset.q] = t.value.trim() || (t.matches('[data-other]') ? (q?.suggested ?? '') : AGENT_DECIDES);
    } else if (t.matches('[data-lock]')) m2d.locked = t.checked;
    else if (t.matches('[data-added]')) m2d.added = t.value;
    if (t.dataset.q || t.dataset.qm) m2d.usedAll = false;
    screen('M2');
  });
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const s = t.closest<HTMLButtonElement>('button[data-screen]');
    if (s) return go(s.dataset.screen!);
    const qn = t.closest<HTMLButtonElement>('button[data-qnav]');
    if (qn && !qn.disabled) {
      m2Q = Number(qn.dataset.qnav) || 0;
      screen('M2');
      app.querySelector<HTMLElement>('.m2-ask')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    const qa = t.closest<HTMLButtonElement>('button[data-qaspect]');
    if (qa && view) {
      const k = questionOrder(view).findIndex((q) => q.aspect === qa.dataset.qaspect);
      if (k >= 0) { m2Q = k; screen('M2'); }
      return;
    }
    const mf = t.closest<HTMLButtonElement>('button[data-mfilter]');
    if (mf) {
      m2Mod = mf.dataset.mfilter ?? 'all';
      box.querySelectorAll<HTMLButtonElement>('button[data-mfilter]').forEach((x) => { x.classList.toggle('on', x === mf); x.setAttribute('aria-pressed', String(x === mf)); });
      box.querySelectorAll<HTMLElement>('[data-module]').forEach((r) => { r.hidden = m2Mod !== 'all' && r.dataset.module !== m2Mod; });
      return;
    }
    const b = t.closest<HTMLButtonElement>('button[data-action]');
    if (!b || b.disabled || !m2d || !view?.proposal) return;
    const added = box.querySelector<HTMLTextAreaElement>('[data-added]');
    if (added) m2d.added = added.value;
    if (b.dataset.action === 'm2.all' || b.dataset.action === 'm2.none') {
      m2d.removed = b.dataset.action === 'm2.all' ? [] : view.proposal.data.features.map((f) => f.id);
      screen('M2');
    } else if (b.dataset.action === 'm2.suggest') {
      for (const q of allQuestions(view)) m2d.answers[q.id] = q.suggested;
      m2d.usedAll = true;
      screen('M2');
    } else if (b.dataset.action === 'm2.confirm') post({ type: 'm2.confirm', features: m2Features(view, m2d), answers: m2d.answers, stackLocked: true, ...(view.skillCandidates ? { skills: m2d.skills } : {}) });
  });
  if (box.querySelector('[data-action="m2.confirm"]')) box.insertAdjacentHTML('afterbegin', nextBar('Đội Agent đang chờ bạn: chọn chức năng rồi xác nhận.', 'Tới nút xác nhận', 'data-goto="[data-action=\'m2.confirm\']"'));
  return box;
}

/* M11 Duyệt giao diện */
let m11Tab: string | null = null;
/** Hướng đang xem thử (chỉ trong webview, không chạy Agent). */
let m11Preview: string | null = null;
/** Yêu cầu vừa gửi giống đổi nghiệp vụ: chờ người dùng chọn mở phiếu hay chỉ sửa giao diện. */
let m11Confirm: M11Confirm | null = null;
/** Ảnh mockup đã xin thêm (S2-80): view chỉ mang ảnh trang đầu mỗi hướng; xóa khi bộ trang đổi (vẽ lại). */
let m11Shots: Record<string, string> = {};
let m11ShotsKey = '';
const m11Asked = new Set<string>();
/** View kèm ảnh mockup đã xin thêm (M11 và M4); bộ trang đổi thì xin lại. */
function shotView(): typeof view {
  const key = JSON.stringify(view?.ui?.pages.map((p) => [p.id, p.direction, p.rounds, p.notes.length, p.score ?? null]) ?? []);
  if (key !== m11ShotsKey) {
    m11ShotsKey = key;
    m11Shots = {};
    m11Asked.clear();
  }
  return view ? { ...view, uiShots: { ...m11Shots, ...view.uiShots } } : view;
}
function askShots(box: HTMLElement): void {
  const need = Array.from(box.querySelectorAll<HTMLElement>('[data-need-shot]')).map((n) => n.dataset.needShot!).filter((p) => !m11Asked.has(p));
  if (need.length) {
    need.forEach((p) => m11Asked.add(p));
    post({ type: 'ui.shots', paths: need.slice(0, 8) });
  }
}
function m11View(): HTMLElement {
  const box = el('section', { class: 'm11-box' });
  box.innerHTML = renderM11(shotView(), m11Tab, m11Preview, m11Confirm);
  // Nút duyệt nằm cuối trang dài: thanh Bước tiếp theo đưa tới nó (S2-150).
  if (box.querySelector('[data-action="ui.approve"]')) box.insertAdjacentHTML('afterbegin', nextBar('Đội Agent đang chờ bạn duyệt giao diện.', 'Tới nút duyệt', 'data-goto="[data-action=\'ui.approve\']"'));
  askShots(box);
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const tab = t.closest<HTMLButtonElement>('button[data-tab]');
    if (tab) {
      m11Tab = tab.dataset.tab!;
      return screen('M11');
    }
    const pv = t.closest<HTMLButtonElement>('button[data-preview]');
    if (pv) {
      m11Preview = pv.dataset.preview!;
      m11Tab = null;
      return screen('M11');
    }
    const b = t.closest<HTMLButtonElement>('button[data-action]');
    if (b?.dataset.action === 'ui.choose') {
      // Hiện lựa chọn ngay (không chờ extension ghi file và gửi lại view), rồi mới gửi đi.
      const direction = b.dataset.direction!;
      if (view) view = { ...view, uiChoice: direction };
      m11Preview = direction;
      m11Tab = null;
      screen('M11');
      post({ type: 'ui.choose', direction });
    }
    else if (b?.dataset.action === 'ui.request.business' || b?.dataset.action === 'ui.request.ui') {
      const scope = b.dataset.action === 'ui.request.business' ? ('business' as const) : ('ui' as const);
      const text = m11Confirm?.text ?? '';
      m11Confirm = null;
      screen('M11');
      if (text) {
        post({ type: 'ui.request', text, scope });
        const msg = scope === 'business'
          ? `Đã mở phiếu cho Spec và Mô hình nghiệp vụ: "${text.slice(0, 80)}". Đội Agent làm lại từ phân tích; xong thì duyệt lại thiết kế và giao diện.`
          : `Đã gửi "${text.slice(0, 80)}". Agent UX/UI đang sửa giao diện, xong màn này tự cập nhật.`;
        app.querySelector('.m11-request')?.after(el('p', { class: 'note', role: 'status' }, msg));
      }
    } else if (b?.dataset.action === 'ui.request.cancel') {
      m11Confirm = null;
      screen('M11');
    }
    else if (b?.dataset.action === 'ui.approve') post({ type: 'ui.approve' });
    else if (b?.dataset.action === 'ui.colors.reset') post({ type: 'ui.colors', colors: {} });
    else if (b?.dataset.action === 'ui.addPage' && b.dataset.route && !b.disabled) {
      post({ type: 'ui.addPage', route: b.dataset.route });
      b.disabled = true;
      b.textContent = 'Đang vẽ…';
    }
    else if (b?.dataset.action === 'ui.openBrowser') post({ type: 'ui.openBrowser' });
  });
  box.addEventListener('submit', (e) => {
    e.preventDefault();
    const sent = e.target as HTMLFormElement;
    if (sent.dataset.form === 'ui.colors') {
      post({ type: 'ui.colors', colors: Object.fromEntries(Array.from(sent.querySelectorAll<HTMLInputElement>('input[name^="srs-"]'), (i) => [i.name.slice(4), i.value])) });
      return;
    }
    const text = (new FormData(e.target as HTMLFormElement).get('ui-request') ?? '').toString().trim();
    if (text.length < 3) return;
    const f0 = e.target as HTMLFormElement;
    if (f0.dataset.form === 'change.submit') {
      post({ type: 'change.submit', text: `Trang "${f0.dataset.page ?? ''}": ${text}` });
      f0.reset();
      f0.after(el('p', { class: 'note', role: 'status' }, `Đã gửi yêu cầu bổ sung "${text.slice(0, 80)}". Đội Agent chỉ sửa khối liên quan rồi build lại phần đó.`));
      return;
    }
    post({ type: 'ui.request', text });
    // Báo ngay là đã nhận (Agent UX/UI sửa từ bản gốc + mọi yêu cầu; xong thì màn tự cập nhật).
    const form = e.target as HTMLFormElement;
    form.reset();
    form.after(el('p', { class: 'note', role: 'status' }, `Đã gửi "${text.slice(0, 80)}". Agent UX/UI đang sửa giao diện, xong màn này tự cập nhật.`));
  });
  return box;
}

/* M5 GitHub */
/** M5: trang đầu (mọi dự án và repo) khi chưa chọn dự án hoặc người dùng bấm "Tất cả dự án". */
let ghHome = false;
/** Kết quả quét bí mật mà người dùng đã tắt bảng (khóa scanKey). */
let scanHidden: string | null = null;
let ghFilter: GhFilter = 'all';
function ghView(): HTMLElement {
  const box = el('section', { class: 'gh-box' });
  if (gh && !gh.project) ghHome = true;
  if (ghHome) {
    if (!projects) return loading('Đang đọc danh sách dự án…');
    box.innerHTML = renderGithubHome(projects, ghFilter, new Date());
    box.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const f = t.closest<HTMLButtonElement>('button[data-ghf]');
      if (f) {
        ghFilter = f.dataset.ghf as GhFilter;
        screen('M5');
        return;
      }
      const s = t.closest<HTMLButtonElement>('button[data-screen]');
      if (s) return go(s.dataset.screen!);
      const p = t.closest<HTMLButtonElement>('button[data-action="github"]');
      if (p?.dataset.id) {
        ghHome = false;
        gh = null;
        post({ type: 'projects.action', id: p.dataset.id, action: 'github' });
      }
    });
    return box;
  }
  if (!gh) return loading('Đang đọc git của khung…');
  box.innerHTML = renderGithub(gh, new Date(), projects ?? [], !!scanHidden && scanHidden === scanKey(gh));
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    // Tắt / mở lại bảng bí mật phát hiện được (nhớ theo kết quả quét, quét ra kết quả khác thì hiện lại).
    const sc = t.closest<HTMLButtonElement>('button[data-gh-scan]');
    if (sc) {
      scanHidden = sc.dataset.ghScan === 'hide' ? scanKey(gh) : null;
      screen('M5');
      return;
    }
    // Cách xem đồ thị (Nhánh / Tuyến commit / Nhịp): đổi ngay trong webview, không gửi đi.
    const gv = t.closest<HTMLButtonElement>('button[data-ghview]');
    if (gv) {
      box.querySelectorAll<HTMLButtonElement>('button[data-ghview]').forEach((x) => { x.classList.toggle('on', x === gv); x.setAttribute('aria-pressed', String(x === gv)); });
      box.querySelectorAll<HTMLElement>('[data-gpanel]').forEach((x) => { x.hidden = x.dataset.gpanel !== gv.dataset.ghview; });
      return;
    }
    // Nhịp: bật, tắt mẫu demo (chữ AIPSO), dữ liệu thật vẫn giữ nguyên.
    const hd = t.closest<HTMLButtonElement>('button[data-heatdemo]');
    if (hd) {
      const on = hd.getAttribute('aria-pressed') !== 'true';
      hd.setAttribute('aria-pressed', String(on));
      hd.classList.toggle('on', on);
      hd.lastChild!.textContent = on ? 'Xem nhịp thật' : 'Xem mẫu demo';
      box.querySelectorAll<HTMLElement>('[data-heat]').forEach((x) => { x.hidden = (x.dataset.heat === 'demo') !== on; });
      return;
    }
    if (t.closest('button[data-gh-home]')) {
      ghHome = true;
      screen('M5');
      return;
    }
    // Nút tròn chọn repo: mở M5 của dự án khác.
    const p = t.closest<HTMLButtonElement>('button[data-action="github"]');
    if (p?.dataset.id) {
      gh = null;
      post({ type: 'projects.action', id: p.dataset.id, action: 'github' });
      return;
    }
    const s = t.closest<HTMLButtonElement>('button[data-screen]');
    if (s) return go(s.dataset.screen!);
    const o = t.closest<HTMLButtonElement>('button[data-gh-opt]');
    if (o && !o.disabled) {
      post({ type: 'gh.option', key: o.dataset.ghOpt, value: o.getAttribute('aria-checked') !== 'true' });
      return;
    }
    const b = t.closest<HTMLButtonElement>('button[data-gh]');
    if (!b || b.disabled) return;
    if (b.dataset.gh === 'config') {
      const f = new FormData(box.querySelector<HTMLFormElement>('form[data-form="gh-config"]')!);
      const repoName = f.get('repoName');
      post({
        type: 'gh.config',
        repoName: typeof repoName === 'string' && repoName.trim() ? repoName.trim() : null,
        topics: String(f.get('topics') ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 20),
        branch: (f.get('branch') as string | null) || null,
      });
    } else post({ type: `gh.${b.dataset.gh}` });
  });
  return box;
}

/* M10 Bộ tri thức */
function kbDraft(): KnowledgeSystem | null {
  if (!kb?.selected) return null;
  const mine = kb.mine.find((k) => k.id === kb!.selected);
  if (!mine) return null;
  if (!kb.draft || kb.draft.id !== mine.id) kb.draft = structuredClone(mine);
  return kb.draft;
}
function kbChanged(): void {
  kb!.dirty = true;
  kb!.error = null;
}
function kbView(): HTMLElement {
  const box = el('section', { class: 'kb-box' });
  if (!kb) return loading('Đang đọc bộ tri thức…');
  box.innerHTML = renderKnowledge(kb);
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const sel = t.closest<HTMLButtonElement>('button[data-select]');
    if (sel) {
      kb = { ...kb!, selected: sel.dataset.select!, draft: null, dirty: false, error: null };
      return screen('M10');
    }
    const a = t.closest<HTMLButtonElement>('button[data-kb]');
    if (a && !a.disabled) {
      const act = a.dataset.kb!;
      if (act === 'use') {
        const k = [...kb!.builtIn, ...kb!.mine].find((x) => x.id === kb!.selected);
        if (k) pendingSystem = k.name;
        return go('M1');
      }
      if (act === 'copy' || act === 'remove') post({ type: `kb.${act}`, id: kb!.selected });
      else if (act === 'save') post({ type: 'kb.save', id: kb!.selected, system: kbDraft() });
      else post({ type: `kb.${act}` });
      return;
    }
    const d = kbDraft();
    if (!d) return;
    const del = t.closest<HTMLButtonElement>('button[data-del]');
    if (del) {
      (d[del.dataset.del as 'features' | 'roles' | 'nfr'] as unknown[]).splice(Number(del.dataset.i), 1);
      kbChanged();
      return screen('M10');
    }
    const row = t.closest<HTMLButtonElement>('button[data-add-row]');
    if (row) {
      if (row.dataset.addRow === 'roles') d.roles.push({ name: '', does: '' });
      else d.nfr.push({ label: '', value: '' });
      kbChanged();
      screen('M10');
    }
  });
  box.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = kbDraft();
    const text = String(new FormData(e.target as HTMLFormElement).get('value') ?? '').trim();
    if (!d || text.length < 2) return;
    if (!d.features.some((f) => f.toLowerCase() === text.toLowerCase())) d.features.push(text);
    kbChanged();
    screen('M10');
    app.querySelector<HTMLInputElement>('form[data-add] input')?.focus();
  });
  // Gõ vào ô: cập nhật bản nháp, không vẽ lại (giữ con trỏ), chỉ bật nút Lưu.
  box.addEventListener('input', (e) => {
    const i = e.target as HTMLInputElement;
    const path = i.dataset.field;
    const d = kbDraft();
    if (!path || !d) return;
    const [k, idx, f] = path.split('.');
    if (k === 'name') d.name = i.value;
    else ((d[k as 'roles' | 'nfr'] as unknown as Record<string, string>[])[Number(idx)]!)[f!] = i.value;
    kbChanged();
    const save = app.querySelector<HTMLButtonElement>('button[data-kb="save"]');
    if (save) { save.disabled = false; save.removeAttribute('title'); }
  });
  return box;
}

/** Chữ đang gõ ở ô Yêu cầu bổ sung, theo dự án: M4 vẽ lại liên tục khi đang deploy, không được làm mất. */
const changeDrafts = new Map<string, string>();
/** Đánh dấu gợi ý đã đưa xuống và hiện nhãn gỡ được phía trên ô nhập. */
function syncAdvice(box: HTMLElement): void {
  const ta = box.querySelector<HTMLTextAreaElement>('textarea[data-change="text"]');
  box.querySelector('.adv-chips')?.remove();
  if (!ta) return;
  const chips = el('div', { class: 'adv-chips' });
  for (const b of Array.from(box.querySelectorAll<HTMLButtonElement>('button[data-advice]'))) {
    const picked = ta.value.includes(b.dataset.advice!);
    b.textContent = picked ? '✓ Đã đưa xuống' : '+ Đưa vào yêu cầu';
    b.closest('li')?.classList.toggle('picked', picked);
    if (!picked) continue;
    const chip = el('button', { type: 'button', title: 'Bỏ khỏi yêu cầu' });
    chip.textContent = `Từ gợi ý: ${b.dataset.title} ✕`;
    chip.dataset.unadvice = b.dataset.advice!;
    chips.append(chip);
  }
  if (chips.childElementCount) (ta.closest('label') ?? ta).before(chips);
}

/** Thanh Bước tiếp theo và nút tài liệu bàn giao, dùng ở nhiều màn (S2-150). */
document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const go = t.closest<HTMLButtonElement>('button[data-goto]');
  if (go) {
    const to = document.querySelector<HTMLElement>(go.dataset.goto!);
    to?.scrollIntoView({ block: 'center' });
    to?.focus();
    return;
  }
  const b = t.closest<HTMLButtonElement>('button[data-action^="handover."]');
  if (!b || b.disabled) return;
  if (b.dataset.action === 'handover.test') {
    b.disabled = true;
    post({ type: 'handover.test' });
  } else post({ type: b.dataset.action === 'handover.open' ? 'handover.open' : 'handover.make', kind: b.dataset.kind });
});

// Khung gập (S2-159): nhớ lựa chọn khi người dùng bấm, giữ qua các lần vẽ lại.
document.addEventListener('click', (e) => {
  const d = (e.target as HTMLElement).closest('summary')?.parentElement;
  if (d instanceof HTMLDetailsElement && d.dataset.fold) fpUi.fold[d.dataset.fold] = !d.open;
}, true);

/* M4 Kết quả */
const openGates = new Map<string, GateId | null>();
function resultView(): HTMLElement {
  const box = el('section', { class: 'm4-box' });
  box.innerHTML = renderResult(shotView(), m4Tab, projects ?? [], openGates.get(view?.dir ?? ''));
  askShots(box);
  const draft = box.querySelector<HTMLTextAreaElement>('textarea[data-change="text"]');
  if (draft) draft.value = changeDrafts.get(view?.dir ?? '') ?? '';
  syncAdvice(box);
  box.addEventListener('input', (e) => {
    const ta = (e.target as HTMLElement).closest<HTMLTextAreaElement>('textarea[data-change="text"]');
    if (!ta) return;
    changeDrafts.set(view?.dir ?? '', ta.value);
    syncAdvice(box);
  });
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const s = t.closest<HTMLButtonElement>('button[data-screen]');
    if (s) return go(s.dataset.screen!);
    // Ảnh thu nhỏ đổi ảnh lớn.
    const th = t.closest<HTMLButtonElement>('button[data-uishot]');
    if (th) {
      const src = th.querySelector('img')?.src;
      const main = box.querySelector<HTMLImageElement>('.pv-main img');
      if (!src || !main) return;
      main.src = src;
      for (const x of Array.from(box.querySelectorAll('.pv-thumb'))) x.classList.toggle('on', x === th);
      return;
    }
    const drop = t.closest<HTMLButtonElement>('button[data-unadvice]');
    const textArea = box.querySelector<HTMLTextAreaElement>('textarea[data-change="text"]');
    if (drop && textArea) {
      textArea.value = dropAdvice(textArea.value, drop.dataset.unadvice!);
      return void textArea.dispatchEvent(new Event('input', { bubbles: true }));
    }
    // Dải chuyển dự án: mở Tổng quan của dự án đó.
    const sw = t.closest<HTMLButtonElement>('button[data-pswitch]');
    if (sw) return post({ type: 'projects.action', id: sw.dataset.pswitch, action: 'build' });
    // "Xem ›" ở ô cổng: hiện chi tiết cổng đó, bấm lại thì đóng; nhớ theo dự án qua các lần vẽ lại.
    const gv = t.closest<HTMLButtonElement>('button[data-gate]');
    if (gv) {
      const id = gv.getAttribute('aria-expanded') === 'true' ? null : (gv.dataset.gate as GateId);
      openGates.set(view?.dir ?? '', id);
      for (const x of Array.from(box.querySelectorAll('button[data-gate]'))) x.setAttribute('aria-expanded', String((x as HTMLElement).dataset.gate === id));
      for (const p of Array.from(box.querySelectorAll<HTMLElement>('.gpanel'))) p.hidden = p.id !== `gate-${id}`;
      if (id) box.querySelector(`#gate-${id}`)?.scrollIntoView({ block: 'nearest' });
      return;
    }
    const b = t.closest<HTMLButtonElement>('button[data-action]');
    if (b?.dataset.action === 'result.prompt') post({ type: 'result.open', target: 'prompt' });
    else if (b?.dataset.action === 'result.folder') post({ type: 'result.open', target: 'folder' });
    else if (b?.dataset.action === 'result.report') post({ type: 'result.open', target: 'report' });
    else if (b?.dataset.advice) {
      const ta = box.querySelector<HTMLTextAreaElement>('textarea[data-change="text"]');
      if (!ta) return;
      ta.value = addAdvice(ta.value, b.dataset.advice);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (b?.dataset.action === 'result.adviceDoc') post({ type: 'result.open', target: 'advice' });
    else if (b?.dataset.action === 'result.advice') {
      (b as HTMLButtonElement).disabled = true;
      post({ type: 'result.advice' });
    }
    else if (b?.dataset.action === 'build.start') {
      if (b.disabled) return;
      const mode = box.querySelector<HTMLInputElement>('input[name="buildMode"]:checked')?.value === 'parallel' ? 'parallel' : 'sequential';
      post({ type: 'build.start', mode });
      b.disabled = true;
    } else if (b?.dataset.action === 'build.rescaffold') post({ type: 'build.rescaffold' });
    else if (b?.dataset.action === 'build.openWebsite') post({ type: 'build.openWebsite' });
    else if (b?.dataset.action === 'build.exportSrs') post({ type: 'build.exportSrs' });
    else if (b?.dataset.action === 'build.deploy') post({ type: 'build.deploy' });
    else if (b?.dataset.action === 'build.deployPublic') post({ type: 'build.deployPublic' });
    else if (b?.dataset.action === 'build.deployStop') post({ type: 'build.deployStop' });
    else if (b?.dataset.action === 'build.deployCancel') post({ type: 'build.deployCancel' });
    else if (b?.dataset.action === 'build.deployVps') post({ type: 'build.deployVps' });
    else if (b?.dataset.action === 'vps.open') post({ type: 'vps.open', target: b.dataset.target as 'folder' | 'env' | 'script' });
    else if (b?.dataset.action === 'build.deployOpen' || b?.dataset.action === 'build.deployCopy') post({ type: b.dataset.action, target: b.dataset.target as 'local' | 'lan' | 'online' });
    else if (b?.dataset.action === 'options.save') {
      const f = new FormData(box.querySelector<HTMLFormElement>('form[data-form="options"]')!);
      post({ type: 'project.options', runMode: f.get('runMode') === 'review' ? 'review' : 'auto', workers: Math.min(6, Math.max(1, Number(f.get('workers')) || 3)), buildAfterScaffold: f.has('buildAfterScaffold'), compareUi: f.has('compareUi'), acceptance: f.has('acceptance'), testLevels: (['edge', 'ui', 'security'] as const).filter((l) => f.has(`test.${l}`)) });
    }
    const fb = t.closest<HTMLButtonElement>('button[data-file]');
    if (fb) post({ type: 'file.open', path: fb.dataset.file });
  });
  return box;
}

/** Đồng hồ trực tiếp ở M3: mọi [data-since] hiện thời gian đã chạy (m:ss hoặc h:mm:ss), cập nhật mỗi giây. */
function tickClocks(): void {
  const now = Date.now();
  for (const n of Array.from(document.querySelectorAll<HTMLElement>('[data-since]'))) {
    const sec = Math.max(0, Math.floor((now - Date.parse(n.dataset.since ?? '')) / 1000));
    if (!Number.isFinite(sec)) continue;
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const ss = String(sec % 60).padStart(2, '0');
    n.textContent = h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
  }
}
setInterval(tickClocks, 1000);

/** Icon pixel art lớn trước tiêu đề từng màn (giao diện R3). M1 có tiêu đề riêng. */
const TITLE_PX: Record<string, string> = { M0: 'folder', M2: 'questions', M3: 'team', M4: 'rocket', M5: 'git', M6: 'film', M7: 'budget', M8: 'chart', M9: 'monitor', M10: 'book', M11: 'webstyle', M12: 'gear' };
/** Gắn icon và bọc chữ tiêu đề (chữ chuyển màu lửa) cho h1 đầu tiên của màn; chip trong h1 giữ nguyên. */
export function decorateTitle(root: HTMLElement, id: string): void {
  const h = root.querySelector('h1');
  const name = TITLE_PX[id];
  if (!h || !name || h.querySelector('.px')) return;
  if (h.parentElement?.tagName === 'HEADER') h.parentElement.classList.add('hd');
  const text = Array.from(h.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());
  if (text.length) {
    const span = document.createElement('span');
    span.className = 'ht';
    span.textContent = text.map((n) => n.textContent).join('').trim();
    text[0]!.replaceWith(span);
    text.slice(1).forEach((n) => n.remove());
  }
  h.insertAdjacentHTML('afterbegin', px(name, 36));
}

function screen(id: string): void {
  screenBody(id);
  decorateTitle(app, id);
}

function screenBody(id: string): void {
  document.body.dataset.screen = id;
  const head = el('header', {}, el('h1', {}, TITLE[id] ?? id));
  if (id === 'M9') {
    app.replaceChildren(envView());
    return;
  }
  if (id === 'M3') {
    app.replaceChildren(teamView());
    tickClocks();
    return;
  }
  if (id === 'M0') {
    app.replaceChildren(projectsView());
    return;
  }
  if (id === 'M1') {
    app.replaceChildren(newProjectView());
    return;
  }
  if (id === 'M2') {
    app.replaceChildren(head, m2View());
    return;
  }
  if (id === 'M4') {
    app.replaceChildren(resultView());
    return;
  }
  if (id === 'M11') {
    app.replaceChildren(head, m11View());
    return;
  }
  if (id === 'M5') {
    app.replaceChildren(ghView());
    return;
  }
  if (id === 'M10') {
    app.replaceChildren(kbView());
    return;
  }
  if (id === 'M6') {
    app.replaceChildren(storyView());
    return;
  }
  if (id === 'M8') {
    app.replaceChildren(dashView());
    return;
  }
  if (id === 'M12') {
    app.replaceChildren(settingsView());
    return;
  }
  if (id === 'M7') {
    app.replaceChildren(usageView());
    return;
  }
  app.replaceChildren(head, el('div', { class: 'card' }, el('b', {}, 'Đang làm'), el('p', { class: 'muted' }, 'Màn hình này đang được xây dựng theo mockup đã duyệt.')));
}

window.addEventListener('message', (e: MessageEvent<Incoming>) => {
  const m = e.data;
  if (!m || typeof m !== 'object') return;
  if (m.type === 'state' && 'screen' in m) {
    env = m.env ?? env;
    // "Cần bạn" ở thanh bên: mở M0 với bộ lọc gửi kèm.
    if (m.filter && m.screen === 'M0') projView.filter = m.filter;
    if (document.body.dataset.screen !== 'sidebar') screen(m.screen);
  } else if (m.type === 'env.report' && 'report' in m) {
    env = m.report;
    if (document.body.dataset.screen === 'M9') screen('M9');
    else if (document.body.dataset.screen === 'M12' && sTab === 'env') screen('M12');
  } else if (m.type === 'run.snapshot' && 'snapshot' in m) {
    team = m.snapshot;
    if (team.runId !== tokRun) { tokRun = team.runId; tokMarks = []; }
    const tot = team.tokensIn + team.tokensOut;
    if (tokMarks[tokMarks.length - 1] !== tot) tokMarks = [...tokMarks, tot].slice(-31);
    if (document.body.dataset.screen === 'M3') screen('M3');
  } else if (m.type === 'ai.status' && 'status' in m) {
    ai = m.status;
    const cur = document.body.dataset.screen;
    if (cur === 'M9' || cur === 'M12') screen(cur);
  } else if (m.type === 'settings.state' && 'view' in m) {
    settings = (m as unknown as Extract<ToWebview, { type: 'settings.state' }>).view;
    if (document.body.dataset.screen === 'M12') screen('M12');
  } else if (m.type === 'projects.list' && 'projects' in m) {
    projects = m.projects;
    if (document.body.dataset.screen === 'M0') screen('M0');
    else if (document.body.dataset.screen === 'M5' && ghHome) screen('M5');
  } else if (m.type === 'skills.results' && 'results' in m) {
    onSkillResults(m);
  } else if (m.type === 'm1.state' && 'state' in m) {
    // AI vừa viết xong SRS: chuyển sang đầu vào "Tài liệu", giữ những gì đã gõ.
    const fresh = m.state as NewProjectState;
    if (fresh.srsFile && fresh.srsFile !== m1?.srsFile && draft) draft = { ...draft, sourceKind: 'docs' };
    // Tài liệu vừa chọn (hoặc AI vừa viết) có bảng màu: chọn sẵn "Theo SRS" (S2-134), người dùng vẫn đổi được.
    const newDocs = JSON.stringify(fresh.docs) !== JSON.stringify(m1?.docs ?? []);
    if (newDocs && draft) {
      if (fresh.srsColors?.length) draft = { ...draft, sourceKind: 'docs', webStyle: 'srs' };
      else if (draft.webStyle === 'srs') draft = { ...draft, webStyle: 'san' };
    }
    m1 = m.state;
    if (document.body.dataset.screen === 'M1') screen('M1');
  } else if (m.type === 'gh.state' && 'view' in m) {
    gh = (m as unknown as Extract<ToWebview, { type: 'gh.state' }>).view;
    if (document.body.dataset.screen === 'M5') screen('M5');
  } else if (m.type === 'kb.state' && 'builtIn' in m) {
    const k = m as unknown as Extract<ToWebview, { type: 'kb.state' }>;
    // Lỗi kiểm cấu trúc: giữ bản đang sửa để người dùng sửa tiếp; lưu được thì bỏ bản nháp.
    const selected = k.select ?? kb?.selected ?? k.builtIn[0]?.id ?? null;
    const keep = k.error && kb?.draft && kb.draft.id === selected;
    kb = { builtIn: k.builtIn, mine: k.mine, selected, draft: keep ? kb!.draft : null, dirty: keep ? kb!.dirty : false, error: k.error };
    if (document.body.dataset.screen === 'M10') screen('M10');
  } else if (m.type === 'sidebar.state' && 'state' in m) {
    sideState = m.state as SidebarState;
    if (document.body.dataset.screen === 'sidebar') sidebar();
  } else if (m.type === 'story.state' && 'view' in m) {
    story = { view: m.view };
    if (document.body.dataset.screen === 'M6') screen('M6');
  } else if (m.type === 'dashboard.state' && 'view' in m) {
    dash = m.view;
    if (document.body.dataset.screen === 'M8') screen('M8');
  } else if (m.type === 'usage.report' && 'report' in m) {
    usage = { report: m.report, ai: m.ai, plan: m.plan ?? null };
    if (document.body.dataset.screen === 'M7') screen('M7');
  } else if (m.type === 'project.view' && 'view' in m) {
    // Đổi màu giao diện: ảnh các tab đã tải theo màu cũ, bỏ để xin lại.
    if (JSON.stringify(view?.uiSrsColors?.current) !== JSON.stringify(m.view?.uiSrsColors?.current)) m11Shots = {};
    view = m.view;
    if (view?.proposal && m2d?.hash !== view.proposal.hash) m2d = m2Draft(view);
    else if (!view?.proposal) m2d = null;
    const cur = document.body.dataset.screen;
    if (cur === 'M2' || cur === 'M3' || cur === 'M4' || cur === 'M11') screen(cur);
  } else if (m.type === 'ui.shots' && 'shots' in m) {
    m11Shots = { ...m11Shots, ...m.shots };
    // M4 cũng hiện ảnh từng trang (S2-149): chỉ vẽ lại M11 thì ảnh thu nhỏ ở Tổng quan mãi trống.
    const at = document.body.dataset.screen;
    if (at === 'M4' || at === 'M11') screen(at);
  } else if (m.type === 'ui.confirmBusiness' && 'term' in m) {
    // Extension thấy yêu cầu ở M11 giống đổi nghiệp vụ: chưa ghi gì, hỏi lại người dùng.
    m11Confirm = { text: m.text, term: m.term };
    if (document.body.dataset.screen === 'M11') screen('M11');
  } else if (m.type === 'error' && 'message' in m) {
    const note = el('div', { class: 'error', role: 'alert' }, m.message);
    app.prepend(note);
    setTimeout(() => note.remove(), 6000);
  }
});

if (document.body.dataset.screen === 'sidebar') sidebar();
else screen(document.body.dataset.screen ?? 'M0');
vscode.postMessage({ type: 'ready' });

/* Thanh tab dự án (M4, M5, M6): Story → M6, GitHub → M5, còn lại là tab của M4. */
app.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-ptab]');
  if (!t) return;
  const tab = t.dataset.ptab as ProjectTab;
  if (tab === 'story') go('M6');
  else if (tab === 'github') go('M5');
  else {
    m4Tab = tab;
    if (document.body.dataset.screen === 'M4') screen('M4');
    else go('M4');
  }
});

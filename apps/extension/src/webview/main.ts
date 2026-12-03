// Giao diện webview bản khung: khung bên điều hướng, tiêu đề màn, Kiểm tra môi trường (M9), Đội Agent (M3).
// Giao diện đầy đủ từng màn theo mockup sẽ thay file này.
import type { AiStatus, TeamSnapshot } from '@aipco/contracts';
import './style.css';
import { renderAi } from './ai-view.js';
import { renderTeam } from './team-view.js';

type EnvCheck = { id: string; label: string; required: string; found: string | null; status: 'ok' | 'missing' | 'warn' | 'optional'; installable: boolean; hint: string | null };
type EnvReport = { checkedAt: string; checks: EnvCheck[] };
type Incoming =
  | { type: 'state'; screen: string; env: EnvReport | null }
  | { type: 'env.report'; report: EnvReport }
  | { type: 'error'; message: string }
  | { type: 'run.snapshot'; snapshot: TeamSnapshot }
  | { type: 'ai.status'; status: AiStatus }
  | { type: string };

declare function acquireVsCodeApi(): { postMessage(msg: unknown): void };
const vscode = acquireVsCodeApi();
const app = document.getElementById('app')!;

const TITLE: Record<string, string> = {
  M0: 'Dự án', M1: 'Dự án mới', M2: 'Chức năng & hỏi lại', M3: 'Đội Agent', M4: 'Kết quả', M5: 'GitHub', M6: 'Story',
  M7: 'Usage & hạn mức', M8: 'Dashboard', M9: 'Kiểm tra môi trường', M10: 'Bộ tri thức', M11: 'Duyệt giao diện',
};
const STATUS: Record<EnvCheck['status'], string> = { ok: 'Đạt', missing: 'Thiếu', warn: 'Cần xử lý', optional: 'Không bắt buộc' };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
const go = (screen: string) => vscode.postMessage({ type: 'navigate', screen });

function sidebar(): void {
  const btn = (screen: string, text: string, cls = 'nav') => {
    const b = el('button', { class: cls, type: 'button' }, text);
    b.addEventListener('click', () => go(screen));
    return b;
  };
  app.replaceChildren(
    el('div', { class: 'brand', 'aria-label': 'AIPSO' }, el('b', { class: 'a' }, 'AI'), el('b', { class: 'p' }, 'P'), el('b', { class: 's' }, 'SO')),
    btn('M1', '+ Dự án mới', 'primary'),
    el('nav', { 'aria-label': 'Màn hình' },
      btn('M8', 'Tổng quan'), btn('M0', 'Dự án'), btn('M3', 'Đội Agent'), btn('M6', 'Story'), btn('M5', 'GitHub'), btn('M7', 'Usage & hạn mức')),
    el('nav', { class: 'bottom', 'aria-label': 'Công cụ' }, btn('M9', 'Kiểm tra môi trường'), btn('M10', 'Bộ tri thức')),
  );
}

function envTable(report: EnvReport): HTMLElement {
  const recheck = el('button', { class: 'primary', type: 'button' }, 'Kiểm tra lại');
  recheck.addEventListener('click', () => vscode.postMessage({ type: 'env.recheck' }));
  const rows = report.checks.map((c) =>
    el('tr', {},
      el('th', { scope: 'row' }, c.label),
      el('td', {}, c.required),
      el('td', {}, c.found ?? '–'),
      el('td', {}, el('span', { class: `chip ${c.status}` }, STATUS[c.status])),
      el('td', { class: 'hint' }, c.hint ?? '')));
  return el('section', {},
    el('table', {}, el('thead', {}, el('tr', {}, ...['Thành phần', 'Cần', 'Trên máy', 'Kết quả', 'Cách xử lý'].map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, ...rows)),
    el('p', { class: 'muted' }, `Kiểm lúc ${new Date(report.checkedAt).toLocaleString('vi-VN')}`),
    recheck);
}

let env: EnvReport | null = null;
let team: TeamSnapshot | null = null;
let ai: AiStatus | null = null;

function aiView(): HTMLElement {
  const box = el('div', { class: 'ai-box' });
  box.innerHTML = renderAi(ai);
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
    if (b && !b.disabled) vscode.postMessage({ type: b.dataset.action });
  });
  return box;
}

function teamView(): HTMLElement {
  const box = el('section', { class: 'team-box' });
  box.innerHTML = team ? renderTeam(team) : '<p class="muted">Đang tải…</p>';
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
    if (b) vscode.postMessage({ type: b.dataset.action });
  });
  return box;
}

function screen(id: string): void {
  document.body.dataset.screen = id;
  const head = el('header', {}, el('h1', {}, TITLE[id] ?? id));
  if (id === 'M9') {
    app.replaceChildren(head, env ? envTable(env) : el('p', { class: 'muted' }, 'Đang kiểm tra môi trường…'), aiView());
    return;
  }
  if (id === 'M3') {
    app.replaceChildren(head, teamView());
    return;
  }
  app.replaceChildren(head, el('div', { class: 'card' }, el('b', {}, 'Đang làm'), el('p', { class: 'muted' }, 'Màn hình này đang được xây dựng theo mockup đã duyệt.')));
}

window.addEventListener('message', (e: MessageEvent<Incoming>) => {
  const m = e.data;
  if (!m || typeof m !== 'object') return;
  if (m.type === 'state' && 'screen' in m) {
    env = m.env ?? env;
    if (document.body.dataset.screen !== 'sidebar') screen(m.screen);
  } else if (m.type === 'env.report' && 'report' in m) {
    env = m.report;
    if (document.body.dataset.screen === 'M9') screen('M9');
  } else if (m.type === 'run.snapshot' && 'snapshot' in m) {
    team = m.snapshot;
    if (document.body.dataset.screen === 'M3') screen('M3');
  } else if (m.type === 'ai.status' && 'status' in m) {
    ai = m.status;
    if (document.body.dataset.screen === 'M9') screen('M9');
  } else if (m.type === 'error' && 'message' in m) {
    const note = el('div', { class: 'error', role: 'alert' }, m.message);
    app.prepend(note);
    setTimeout(() => note.remove(), 6000);
  }
});

if (document.body.dataset.screen === 'sidebar') sidebar();
else screen(document.body.dataset.screen ?? 'M0');
vscode.postMessage({ type: 'ready' });

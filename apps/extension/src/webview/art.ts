// Biểu tượng và avatar Agent theo mockup đã duyệt (docs/mockups/extension/mockup.html).
// SVG nội tuyến, không dùng thuộc tính style (CSP của webview); kích thước và vị trí đặt bằng class trong style.css.

const P: Record<string, string> = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  folder: '<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  term: '<path d="M5 8l4 4-4 4M12 17h7"/>',
  rocket: '<path d="M9.5 14.5l-3-3c1.2-4.5 5.3-8.5 12.5-8.5 0 7.2-4 11.3-8.5 12.5z"/><path d="M6.5 11.5L4 11l3-3.5h3.5M12.5 17.5L13 20l3.5-3v-3.5M7 17c-1.5 1.5-2 4-2 4s2.5-.5 4-2"/><circle cx="15" cy="9" r="1.6"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9a4.5 4.5 0 0 1 .5 9.5"/><path d="M12 12.5V20M9 15l3-3 3 3"/>',
  down: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>',
  file: '<path d="M6.5 3h8l4 4v14h-12z"/><path d="M14.5 3v4h4M9.5 13h5M9.5 16.5h5"/>',
  more: '<circle cx="6" cy="12" r=".8"/><circle cx="12" cy="12" r=".8"/><circle cx="18" cy="12" r=".8"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="1.5"/><path d="M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  ext: '<path d="M14 4h6v6M20 4l-8.5 8.5M18 14v5.5a.5.5 0 0 1-.5.5h-13a.5.5 0 0 1-.5-.5v-13a.5.5 0 0 1 .5-.5H10"/>',
  branch: '<circle cx="6" cy="5.5" r="2"/><circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="7.5" r="2"/><path d="M6 7.5v9M18 9.5c0 4.5-6 4-12 7"/>',
  chart: '<path d="M4 4v16h16M8 16v-5M12 16V8M16 16v-8"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.6a3.2 3.2 0 0 1 0 6.2M18 14.8c2 .6 3 2.4 3 5.2"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  gauge: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/>',
  cpu: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/><path d="M9.5 3v3.5M14.5 3v3.5M9.5 17.5V21M14.5 17.5V21M3 9.5h3.5M3 14.5h3.5M17.5 9.5H21M17.5 14.5H21"/>',
  shield: '<path d="M12 3l7 3v6c0 4.2-3 7.4-7 9-4-1.6-7-4.8-7-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.2 2.4c-.6.2-.8.7-.8 1.4M12 16.5h.01"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  files: '<path d="M8 3.5h7l4 4V17H8z"/><path d="M5 7v13.5h10"/>',
  git: '<circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 8v8M8 6.5c5 0 8 1.5 8 3.5"/>',
  run: '<path d="M7 5v14l11-7z"/>',
  db: '<ellipse cx="12" cy="6" rx="7" ry="2.5"/><path d="M5 6v12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V6M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/>',
  chat: '<path d="M4.5 18.5l1.2-3.6A7.5 7.5 0 1 1 9 18.2z"/>',
  loop: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  box: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  chev: '<path d="M7 10l5 5 5-5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2 2M14 9l2 2"/>',
  zap: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5h4"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  coin: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v10c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  monitor: '<rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M9 20.5h6M12 16.5v4"/>',
  upload: '<path d="M12 20V9M7.5 13.5L12 9l4.5 4.5M5 4h14"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/>',
};

export type IconName = keyof typeof P;

/** Biểu tượng nét (stroke = màu chữ hiện tại). */
export const icon = (name: string, cls = '') => `<svg class="i${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${P[name] ?? ''}</svg>`;

/**
 * Agent có ảnh avatar (media/agents/<id>.png): 9 ảnh bộ agent-avatars-9 + 4 ảnh vẽ cùng phong cách (orchestrator, extract, fix, build).
 * Agent lạ dùng hình vẽ SVG.
 */
export const PHOTO_AGENTS: ReadonlySet<string> = new Set(['orchestrator', 'extract', 'spec', 'domain', 'accept', 'critic', 'arch', 'design', 'ux', 'scaffold', 'fix', 'build', 'validator']);
let mediaBase: string | null = null;
/** main.ts gọi một lần với data-media của trang (URI webview của thư mục media/); null = chỉ dùng SVG (test, xem trước). */
export function setMediaBase(base: string | null): void {
  mediaBase = base ? base.replace(/\/+$/, '') : null;
}
/** URI webview của một file trong media/ (vd. 'dragons/haiku.webp'); null khi trang không có data-media (test, xem trước). */
export function mediaUrl(path: string): string | null {
  return mediaBase ? `${mediaBase}/${path}`.replace(/"/g, '%22') : null;
}

/** [màu áo, màu nền, tóc] theo mockup. */
const AV: Record<string, [string, string, string]> = {
  orchestrator: ['#1b6c80', '#dcecef', 'M21 26c0-8 5-12 11-12s11 4 11 12c-3-3-6-5-11-5s-8 2-11 5z'],
  spec: ['#2f70bb', '#e2ecf8', 'M21 27c-1-9 5-14 11-14 7 0 12 5 11 14-2-5-6-7-11-7-6 0-9 2-11 7z'],
  design: ['#b4235a', '#f8e3ea', 'M21 30c0-6 2-9 5-10h12c3 1 5 4 5 10-1-3-3-5-5-5H26c-2 0-4 2-5 5z'],
  scaffold: ['#a86f0c', '#f6ecd6', 'M21 30c0-3 1-5 2-6h18c1 1 2 3 2 6-2-2-4-3-11-3s-9 1-11 3z'],
  build: ['#1e7b4f', '#dff1e7', 'M22 27c0-7 4-11 10-11s10 4 10 11c-3-3-6-4-10-4s-7 1-10 4z'],
  validator: ['#4b4e52', '#ebedee', 'M21 27c0-8 5-13 11-13s11 5 11 13c-2-4-6-6-11-6s-9 2-11 6z'],
  extract: ['#0e7c86', '#dcf0f1', 'M21 28c0-8 4-13 11-13s11 5 11 13c-3-4-6-5-11-5s-8 1-11 5z'],
  domain: ['#7a4b2a', '#f1e6dc', 'M21 26c0-7 5-12 11-12s11 5 11 12c-2-2-5-4-11-4s-9 2-11 4z'],
  accept: ['#5b7d1e', '#e8f0d9', 'M22 28c0-8 4-12 10-12s10 4 10 12c-2-4-5-5-10-5s-8 1-10 5z'],
  critic: ['#b42318', '#f8e1df', 'M21 27c0-9 5-13 11-13s11 4 11 13c-3-5-6-6-11-6s-8 1-11 6z'],
  arch: ['#5a3ea8', '#ebe5f7', 'M21 27c0-8 5-13 11-13s11 5 11 13c-3-4-6-5-11-5s-8 1-11 5z'],
  ux: ['#c2366e', '#fae3ec', 'M20 30c0-10 5-16 12-16s12 6 12 16c-1-5-4-9-12-9s-11 4-12 9z'],
  fix: ['#9a4a0a', '#fbe9dc', 'M22 27c0-7 4-11 10-11s10 4 10 11c-3-3-6-4-10-4s-7 1-10 4z'],
};

const ACC: Record<string, (hue: string) => string> = {
  orchestrator: () => '<path d="M20 28a12 12 0 0 1 24 0" fill="none" stroke="#131416" stroke-width="2.6" stroke-linecap="round"/><rect x="17.5" y="26" width="5" height="8" rx="2" fill="#131416"/><rect x="41.5" y="26" width="5" height="8" rx="2" fill="#131416"/><path d="M20 33c0 5 4 7 8 7" fill="none" stroke="#131416" stroke-width="1.8" stroke-linecap="round"/>',
  spec: () => '<circle cx="27.5" cy="29" r="3.6" fill="none" stroke="#131416" stroke-width="1.8"/><circle cx="36.5" cy="29" r="3.6" fill="none" stroke="#131416" stroke-width="1.8"/><path d="M31.1 29h1.8" stroke="#131416" stroke-width="1.8"/>',
  design: (hue) => `<path d="M20 24c0-8 6-12 12-12s12 4 12 12z" fill="${hue}"/><rect x="19" y="22" width="26" height="4" rx="2" fill="#131416" opacity=".85"/><circle cx="32" cy="11.5" r="2.5" fill="${hue}"/>`,
  scaffold: () => '<path d="M19 25a13 11 0 0 1 26 0z" fill="#e0a526"/><rect x="16" y="24" width="32" height="3.4" rx="1.7" fill="#c48a12"/><rect x="30.5" y="14" width="3" height="10" rx="1" fill="#c48a12"/>',
  build: (hue) => `<path d="M19 33c-1-12 5-19 13-19s14 7 13 19c-2-6-6-9-13-9s-11 3-13 9z" fill="${hue}"/><rect x="22" y="47" width="20" height="12" rx="1.5" fill="#131416"/><rect x="24" y="49" width="16" height="8" fill="#2a3a33"/><path d="M26 52h6M26 54.5h9" stroke="#7fd3a8" stroke-width="1.2"/>`,
  extract: () => '<rect x="23" y="45" width="18" height="13" rx="1.5" fill="#fff" stroke="#131416" stroke-width="1.6"/><path d="M26 49h12M26 52.5h9M26 55.5h11" stroke="#131416" stroke-width="1.2"/>',
  domain: () => '<rect x="22" y="45" width="20" height="12" fill="#fff" stroke="#131416" stroke-width="1.5"/><path d="M22 49h20M22 53h20M29 45v12M35 45v12" stroke="#131416" stroke-width="1"/>',
  accept: () => '<rect x="24" y="44" width="16" height="15" rx="1.5" fill="#fff" stroke="#131416" stroke-width="1.6"/><path d="M27 49l2 2 3-3M27 54.5l2 2 3-3" fill="none" stroke="#5b7d1e" stroke-width="1.7"/><path d="M34 50h3M34 55.5h3" stroke="#131416" stroke-width="1.2"/>',
  critic: () => '<path d="M41 10h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8l-4 4v-4h-2a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3z" fill="#fff" stroke="#131416" stroke-width="1.6"/><path d="M48 13v6M48 21.6v.4" stroke="#b42318" stroke-width="2.3" stroke-linecap="round"/>',
  fix: () => '<path d="M37 44l9 9" stroke="#131416" stroke-width="3" stroke-linecap="round"/><circle cx="35" cy="42" r="4.5" fill="none" stroke="#131416" stroke-width="2.4"/><path d="M33 37.5l2.5 4" stroke="#fff" stroke-width="2"/>',
  arch: () => '<rect x="21" y="45" width="22" height="13" rx="1" fill="#fff" stroke="#131416" stroke-width="1.5"/><path d="M24 55h6v-4h5v-3h5" fill="none" stroke="#5a3ea8" stroke-width="1.6"/><path d="M21 45l4-3h18" fill="none" stroke="#131416" stroke-width="1.2"/>',
  ux: () => '<circle cx="32" cy="51" r="7.5" fill="#fff" stroke="#131416" stroke-width="1.5"/><circle cx="29" cy="48.5" r="1.6" fill="#e65c0a"/><circle cx="34.5" cy="48" r="1.6" fill="#2f70bb"/><circle cx="36" cy="52.5" r="1.6" fill="#1e7b4f"/><circle cx="30" cy="54" r="1.9" fill="#fff" stroke="#131416" stroke-width="1"/>',
  validator: () => '<circle cx="42" cy="40" r="6" fill="#fff" stroke="#131416" stroke-width="2"/><path d="M46.3 44.3l5 5" stroke="#131416" stroke-width="2.6" stroke-linecap="round"/>',
};

export type AvatarState = 'work' | 'done' | 'off' | '';

/** Avatar Agent; state: work (vòng đang làm + ba chấm), done (dấu tích), off (mờ, không chạy). size theo px, chỉ 20/24/28/44. */
export function avatar(agent: string, size: 20 | 24 | 28 | 44 = 44, state: AvatarState = ''): string {
  if (mediaBase && PHOTO_AGENTS.has(agent)) {
    const badge = state === 'done'
      ? '<span class="av-badge done"><svg width="8" height="8" viewBox="0 0 12 12"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg></span>'
      : state === 'work' ? '<span class="av-badge work"><i></i><i></i><i></i></span>' : '';
    const src = `${mediaBase}/agents/${agent}.png`.replace(/"/g, '%22');
    return `<span class="av av-${size} photo${state ? ` ${state}` : ''}" aria-hidden="true"><img src="${src}" alt="" width="${size}" height="${size}">${badge}</span>`;
  }
  const [hue, tint, hair] = AV[agent] ?? AV.validator!;
  const acc = ACC[agent]?.(hue) ?? '';
  const ring = state === 'work' ? `<circle cx="32" cy="32" r="30.5" fill="none" stroke="${hue}" stroke-width="2.6" stroke-dasharray="48 144" stroke-linecap="round" transform="rotate(-40 32 32)"/>` : '';
  const badge =
    state === 'done'
      ? '<span class="av-badge done"><svg width="8" height="8" viewBox="0 0 12 12"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg></span>'
      : state === 'work'
        ? '<span class="av-badge work"><i></i><i></i><i></i></span>'
        : '';
  return `<span class="av av-${size}${state === 'off' ? ' off' : ''}" aria-hidden="true"><svg width="${size}" height="${size}" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="${tint}"/><path d="M14 60c1-11 8-17 18-17s17 6 18 17" fill="${hue}"/><path d="M27 43l5 6 5-6" fill="none" stroke="#fff" stroke-width="2" opacity=".9"/><circle cx="32" cy="28" r="11" fill="#f1d2b6"/><path d="${hair}" fill="#2a2522"/>${acc}${ring}</svg>${badge}</span>`;
}

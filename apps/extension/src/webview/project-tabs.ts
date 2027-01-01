// Thanh tab của một dự án (mockup M4, M5, M6): Tổng quan · Story · GitHub · File · Cấu hình.
export type ProjectTab = 'overview' | 'test' | 'story' | 'github' | 'files' | 'config';

const TABS: [ProjectTab, string][] = [
  ['overview', 'Tổng quan'],
  ['test', 'Kiểm thử'],
  ['story', 'Story'],
  ['github', 'GitHub'],
  ['files', 'File'],
  ['config', 'Cấu hình'],
];

/** Nút tab mang data-ptab; main.ts chuyển màn (Story → M6, GitHub → M5, còn lại là các tab của M4). */
export function projectTabs(active: ProjectTab): string {
  return `<nav class="ptabs" aria-label="Dự án">${TABS.map(([id, label]) => `<button type="button" data-ptab="${id}"${id === active ? ' class="on" aria-current="page"' : ''}>${label}</button>`).join('')}</nav>`;
}

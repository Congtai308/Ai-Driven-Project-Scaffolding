// Thanh tab của một dự án (mockup M4, M5, M6): Tổng quan · Story · GitHub · File · Cấu hình. Kiểm thử là nút riêng bên phải.
import { icon } from './art.js';

export type ProjectTab = 'overview' | 'test' | 'story' | 'github' | 'files' | 'config';

const TABS: [ProjectTab, string, string][] = [
  ['overview', 'Tổng quan', 'gauge'],
  ['story', 'Story', 'chat'],
  ['github', 'GitHub', 'branch'],
  ['files', 'File', 'files'],
  ['config', 'Cấu hình', 'gear'],
];
const TEST = { pass: 'Đạt', fail: 'Không đạt', missing: 'Chưa đủ' } as const;

/** Nút tab mang data-ptab; main.ts chuyển màn (Story → M6, GitHub → M5, còn lại là các tab của M4). */
export function projectTabs(active: ProjectTab, test: keyof typeof TEST): string {
  const on = (id: ProjectTab) => (id === active ? ' on" aria-current="page' : '');
  return `<div class="ptop"><nav class="ptabs" aria-label="Dự án">${TABS.map(([id, label, ic]) => `<button type="button" data-ptab="${id}"${id === active ? ' class="on" aria-current="page"' : ''}>${icon(ic)}${label}</button>`).join('')}</nav>
<button type="button" class="ptest ${test}${on('test')}" data-ptab="test">${icon('shield')}Kiểm thử · ${TEST[test]}</button></div>`;
}

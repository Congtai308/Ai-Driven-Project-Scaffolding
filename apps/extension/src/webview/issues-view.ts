/** "Lỗi AI tìm ra" (S2-151): lỗi gì, ảnh hưởng gì, cách sửa; gom theo chức năng. */
import type { CriticIssue, ProjectView } from '@aipco/contracts';
import { icon } from './art.js';
import { esc } from './team-view.js';

/** Khi Agent không viết lời thường (dữ liệu cũ): câu chung theo loại lỗi. */
const PLAIN: Record<string, [string, string]> = {
  contradiction: ['Hai chỗ trong yêu cầu nói ngược nhau.', 'Web có thể chạy sai ở chức năng này.'],
  missing: ['Yêu cầu còn thiếu một chi tiết cần thiết.', 'Agent phải tự đoán, web có thể làm khác ý bạn.'],
  infeasible: ['Có yêu cầu khó làm được với khung web này.', 'Chức năng có thể không làm được đầy đủ.'],
  unclear: ['Có câu hiểu được nhiều cách.', 'Web có thể làm khác ý bạn.'],
};
const SEVERITY: Record<string, string> = { critical: 'Nghiêm trọng', major: 'Quan trọng', minor: 'Nhỏ' };

export function renderIssues(v: ProjectView, issues: CriticIssue[], canFix: boolean): string {
  const fixed = v.fixedIssues ?? [];
  if (!issues.length && !fixed.length) return '';
  const titles = new Map((v.reqs ?? []).map((r) => [r.id, r.title]));
  const groupOf = (x: { target: string; message: string }) => titles.get((/R\d+/.exec(x.target) ?? /R\d+/.exec(x.message))?.[0] ?? '') ?? 'Chung';
  const raw = (text: string) => `<details><summary>Lời gốc của AI</summary><p>${text}</p></details>`;
  const rows = [
    ...issues.map((x, i) => {
      const [what, impact] = PLAIN[x.kind] ?? PLAIN.unclear!;
      return {
        group: groupOf(x),
        cls: '',
        what: `<p class="is-what">${esc(x.title || what)}</p><span class="chip ${x.severity === 'critical' ? 'neg' : 'warn'}">${SEVERITY[x.severity]}</span>${raw(`<code>${esc(x.target)}</code> ${esc(x.message)}${x.suggestion ? ` Cách sửa: ${esc(x.suggestion)}` : ''}`)}`,
        impact: esc(x.impact || impact),
        act: canFix ? `<button type="button" class="cta" data-action="critic.fix" data-index="${i}">Sửa lỗi này</button>` : '<span class="small muted">Gửi ở ô Yêu cầu bổ sung</span>',
      };
    }),
    ...fixed.map((x) => ({ group: groupOf(x), cls: ' done', what: `<p class="is-what">${esc(x.message)}</p>`, impact: '', act: `<span class="chip pos">${icon('check')}Đã sửa</span>` })),
  ];
  const groups = [...new Set(rows.map((r) => r.group))];
  const total = issues.length + fixed.length;
  let n = 0;
  const body = groups.map((g) => {
    const mine = rows.filter((r) => r.group === g);
    const left = mine.filter((r) => !r.cls).length;
    return `<div class="is-group">${esc(g)} <span class="small muted">${left ? `${left} lỗi` : 'đã sửa hết'}</span></div>${mine.map((r) => `<div class="is-row${r.cls}"><b class="is-no">${++n}</b><div>${r.what}</div><div class="is-impact">${r.impact}</div><div class="is-act">${r.act}</div></div>`).join('')}`;
  }).join('');
  return `<div class="is-head"><div><b>${issues.length ? `Còn ${issues.length} lỗi cần sửa trước khi làm web` : 'Đã sửa hết lỗi'}</b><progress max="${total}" value="${fixed.length}"></progress><span class="small muted">Đã sửa ${fixed.length}/${total}</span></div>${canFix && issues.length ? `<button type="button" class="cta" data-action="critic.fix">${icon('play')}Sửa tất cả</button>` : ''}</div>
<div class="is-table"><div class="is-row is-th"><span></span><span class="h-what">Lỗi gì</span><span class="h-impact">Ảnh hưởng gì</span><span class="h-fix">Cách sửa</span></div>${body}</div>`;
}

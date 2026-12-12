import type { DashboardView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderDashboard } from './dashboard-view.js';

const empty: DashboardView = { projects: [], selected: null, kpi: { tasksDone: 0, tasksTotal: 0, g4Passed: 0, g4Total: 0, minutes: null, tokens: 0, usd: null, retries: 0, interventions: 0 }, byAgent: [], runs: [], perProject: [], issues: [], runStats: { done: 0, paused: 0, failed: 0, running: 0, byReason: {} }, health: null, money: null };
const days = Array.from({ length: 31 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, tokens: i === 30 ? 900_000 : i % 5 ? 0 : 120_000 }));
const full: DashboardView = {
  projects: [{ id: 'a', name: 'Cà Phê <Mộc>' }, { id: 'b', name: 'Thư viện' }],
  selected: 'a',
  kpi: { tasksDone: 6, tasksTotal: 6, g4Passed: 4, g4Total: 4, minutes: 16.4, tokens: 4_200_000, usd: null, retries: 1, interventions: 0 },
  byAgent: [{ agent: 'build', tokens: 4_000_000 }, { agent: 'design', tokens: 65_000 }],
  runs: [{ project: 'Cà Phê <Mộc>', runId: '20261206-064532-4c78', startedAt: '2026-12-06T06:45:32.000Z', status: 'done', minutes: 16.4, tokens: 4_118_785, pauseReason: null }],
  perProject: [{ id: 'a', name: 'Cà Phê <Mộc>', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'done' }, runs: 2, tokens: 4_200_000, minutes: 16.4, tasksDone: 6, tasksTotal: 6, g4Passed: 4, g4Total: 4, lastRunAt: '2026-12-06T06:45:32.000Z', lastStatus: 'done' }],
  issues: [
    { tone: 'neg', title: 'Thiếu 1 thành phần môi trường', detail: 'Docker', projectId: null, project: null, action: 'env' },
    { tone: 'blue', title: 'Chờ bạn duyệt', detail: 'x', projectId: 'b', project: 'Thư <viện>', action: 'review' },
  ],
  runStats: { done: 1, paused: 1, failed: 0, running: 0, byReason: { review: 1 } },
  health: { envOk: false, envMissing: ['Docker'], quotaPercent: 36, quotaLevel: 'ok' },
  money: { label: '12/2026', tokens: 2_400_000, tokensIn: 1_900_000, tokensOut: 500_000, calls: 74, cacheHits: 26, usd: 4.2, days, byModel: [{ model: 'claude-sonnet-5-5', tokens: 2_000_000, usd: 3.1 }, { model: 'claude-haiku-5-5', tokens: 400_000, usd: null }], limitPercent: 48, limitTokens: 5_000_000 },
};

describe('renderDashboard (M8 bento)', () => {
  it('chưa có dự án nào chạy: lời nhắc tạo dự án, không có ô số giả', () => {
    const html = renderDashboard(empty);
    expect(html).toContain('Chưa có số liệu');
    expect(html).toContain('data-screen="M1"');
    expect(html).not.toMatch(/\d+%/);
  });

  it('ô chi phí: tiền, token tháng, 31 cột ngày (hôm nay tô đậm), hạn mức, tiền theo model; không style inline', () => {
    const html = renderDashboard(full);
    expect(html).toContain('Chi phí và token tháng 12/2026');
    expect(html).toContain('$4,20');
    expect(html).toContain('2,4 tr token');
    expect(html).toContain('cache trúng 35%');
    const bars = html.slice(html.indexOf('class="days8"'));
    expect(bars.match(/<i class="[t]?" data-h="/g)).toHaveLength(31);
    expect(bars).toContain('<i class="t" data-h="100"');
    expect(html).toContain('data-w="48"');
    expect(html).toContain('còn 2,6 tr');
    expect(html).toContain('<td class="num usd">$3,10</td>');
    expect(html).toContain('<td class="num usd">—</td>');
    expect(html).not.toContain('style=');
  });

  it('gói Claude, chưa đặt hạn mức: tiền hiện —, có nút Đặt hạn mức', () => {
    const html = renderDashboard({ ...full, money: { ...full.money!, usd: null, limitPercent: null } });
    expect(html).toContain('Gói Claude · không tính tiền');
    expect(html).not.toContain('class="usd"');
    expect(html).toContain('Đặt hạn mức');
  });

  it('dải chỉ số tổng; ba vòng; dự án (thư mục, 4 bước, số liệu, bấm để mở), token theo Agent, các lần chạy; chọn dự án; thoát HTML', () => {
    const html = renderDashboard(full);
    expect(html.match(/<span class="ring8 big /g)).toHaveLength(3);
    expect(html).toContain('6 / 6');
    expect(html).toContain('4 / 4 phần build');
    expect(html).toContain('1 / 2 · 1 vòng tự sửa');
    expect(html).toMatch(/<button type="button" class="prow8" data-project="a" data-act="build"/);
    expect(html).toContain('<svg class="fmark"');
    expect(html).not.toContain('class="pmini"');
    expect(html).toContain('6/6 task · 4,2 tr token · G4 4/4 · 2 lần chạy');
    // Dải chỉ số tổng: lần chạy, chi phí, cần bạn.
    expect(html).toContain('<section class="box mb kpi8">');
    expect(html).toContain('1 xong · 1 tạm dừng · 0 lỗi');
    expect(html).toContain('<dd class="v num">$4,20</dd>');
    expect(html).toContain('class="seg48"');
    expect(html).toContain('Thiết kế module');
    expect(html).toMatch(/<i class="c0" data-w="98"/);
    expect(html).toMatch(/<option value="a" selected>Cà Phê &lt;Mộc&gt;<\/option>/);
    expect(html).not.toContain('<Mộc>');
    expect(html).toContain('Hạn mức 36%');
  });

  it('cần bạn: nặng trước, nút tới chỗ sửa; không có việc thì báo ổn', () => {
    const html = renderDashboard(full);
    expect(html.indexOf('Thiếu 1 thành phần')).toBeLessThan(html.indexOf('Chờ bạn duyệt'));
    expect(html).toContain('data-screen="M9"');
    expect(html).toContain('data-project="b" data-act="review"');
    expect(html).toContain('Thư &lt;viện&gt;');
    expect(renderDashboard({ ...full, issues: [] })).toContain('Không có việc nào cần bạn.');
  });

  it('đang chạy: viền sáng, mở Đội Agent; không chạy: đang nghỉ, mở dự án gần nhất', () => {
    const live = renderDashboard({ ...full, perProject: full.perProject.map((p) => ({ ...p, lastStatus: 'running' as const })) });
    expect(live).toContain('<div class="tl8 b-live on">');
    expect(live).toContain('data-screen="M3"');
    const idle = renderDashboard(full);
    expect(idle).toContain('Đang nghỉ');
    expect(idle).toMatch(/class="cta" data-project="a" data-act="build">Mở dự án/);
  });
});

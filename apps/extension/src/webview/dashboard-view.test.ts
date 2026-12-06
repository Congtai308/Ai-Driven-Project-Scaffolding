import type { DashboardView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderDashboard } from './dashboard-view.js';

const empty: DashboardView = { projects: [], selected: null, kpi: { tasksDone: 0, tasksTotal: 0, g4Passed: 0, g4Total: 0, minutes: null, tokens: 0, usd: null, retries: 0, interventions: 0 }, byAgent: [], runs: [] };
const full: DashboardView = {
  projects: [{ id: 'a', name: 'Cà Phê <Mộc>' }, { id: 'b', name: 'Thư viện' }],
  selected: 'a',
  kpi: { tasksDone: 6, tasksTotal: 6, g4Passed: 4, g4Total: 4, minutes: 16.4, tokens: 4_200_000, usd: null, retries: 1, interventions: 0 },
  byAgent: [{ agent: 'build', tokens: 4_000_000 }, { agent: 'design', tokens: 65_000 }],
  runs: [{ project: 'Cà Phê <Mộc>', runId: '20261206-064532-4c78', startedAt: '2026-12-06T06:45:32.000Z', status: 'done', minutes: 16.4, tokens: 4_118_785, pauseReason: null }],
};

describe('renderDashboard (M8)', () => {
  it('chưa có dự án nào chạy: lời nhắc tạo dự án, không có ô số giả', () => {
    const html = renderDashboard(empty);
    expect(html).toContain('Chưa có số liệu');
    expect(html).toContain('data-screen="M1"');
    expect(html).not.toMatch(/\d+%/);
  });

  it('ô chỉ số, token theo Agent, bảng các lần chạy; chọn dự án; thoát HTML; không style inline', () => {
    const html = renderDashboard(full);
    expect(html).toContain('6 / 6');
    expect(html).toContain('100%');
    expect(html).toContain('4 / 4');
    expect(html).toContain('16 phút');
    expect(html).toContain('4,2 tr');
    expect(html).toContain('Gói Claude');
    expect(html).toContain('Build');
    expect(html).toContain('Thiết kế module');
    expect(html).toMatch(/<option value="a" selected>Cà Phê &lt;Mộc&gt;<\/option>/);
    expect(html).toContain('<option value="">Tất cả dự án</option>');
    expect(html).toContain('Cà Phê &lt;Mộc&gt;');
    expect(html).toContain('Xong');
    expect(html).not.toContain('<Mộc>');
    expect(html).not.toContain('style=');
  });
});

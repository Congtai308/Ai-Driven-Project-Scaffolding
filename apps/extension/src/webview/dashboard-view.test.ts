import type { DashboardView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderDashboard } from './dashboard-view.js';

const empty: DashboardView = { projects: [], selected: null, kpi: { tasksDone: 0, tasksTotal: 0, g4Passed: 0, g4Total: 0, minutes: null, tokens: 0, usd: null, valueUsd: 0, freshTokens: 0, retries: 0, interventions: 0 }, byAgent: [], runs: [], perProject: [], issues: [], runStats: { done: 0, paused: 0, failed: 0, running: 0, byReason: {} }, health: null, money: null, quality: { g1Avg: null, g3FirstPass: 0, g3Total: 0 }, rhythm: [], vndPerUsd: 26_000, plan: null };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// 31 ngày, hôm nay là 12/12/2026.
const days = Array.from({ length: 31 }, (_, i) => ({ date: iso(new Date(2026, 10, 12 + i)), tokens: i === 30 ? 900_000 : i % 5 ? 0 : 120_000 }));
const full: DashboardView = {
  projects: [{ id: 'a', name: 'Cà Phê <Mộc>' }, { id: 'b', name: 'Thư viện' }],
  selected: 'a',
  kpi: { tasksDone: 6, tasksTotal: 6, g4Passed: 4, g4Total: 4, minutes: 16.4, tokens: 4_200_000, usd: null, valueUsd: 47.5, freshTokens: 7_000_000, retries: 1, interventions: 0 },
  byAgent: [{ agent: 'build', tokens: 4_000_000 }, { agent: 'design', tokens: 65_000 }],
  runs: [{ project: 'Cà Phê <Mộc>', runId: '20261206-064532-4c78', startedAt: '2026-12-06T06:45:32.000Z', status: 'done', minutes: 16.4, tokens: 4_118_785, pauseReason: null }],
  perProject: [{ id: 'a', name: 'Cà Phê <Mộc>', steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'done' }, runs: 2, tokens: 4_200_000, valueUsd: 1.5, freshTokens: 6_100_000, minutes: 16.4, tasksDone: 6, tasksTotal: 6, g4Passed: 4, g4Total: 4, lastRunAt: '2026-12-06T06:45:32.000Z', lastStatus: 'done', spark: [0, 0, 0, 0, 0, 0, 0, 4_118_785, 0, 0, 0, 0, 0, 81_215] }],
  issues: [
    { tone: 'neg', title: 'Thiếu 1 thành phần môi trường', detail: 'Docker', projectId: null, project: null, action: 'env' },
    { tone: 'blue', title: 'Chờ bạn duyệt', detail: 'x', projectId: 'b', project: 'Thư <viện>', action: 'review' },
  ],
  runStats: { done: 1, paused: 1, failed: 0, running: 0, byReason: { review: 1 } },
  health: { envOk: false, envMissing: ['Docker'], quotaPercent: 36, quotaLevel: 'ok' },
  money: { label: '12/2026', tokens: 2_400_000, tokensIn: 1_900_000, tokensOut: 500_000, calls: 74, cacheHits: 26, usd: 4.2, valueUsd: 12.5, days, byModel: [{ model: 'claude-sonnet-5-5', tokens: 2_000_000, usd: 3.1 }, { model: 'claude-haiku-5-5', tokens: 400_000, usd: null }], limitPercent: 48, limitTokens: 5_000_000 },
  quality: { g1Avg: 94.4, g3FirstPass: 1, g3Total: 1 },
  vndPerUsd: 26_000,
  plan: null,
  rhythm: [Array(14).fill(0), [...Array(13).fill(0), 900_000], [0, 0, 0, 0, 0, 0, 0, 4_118_785, 0, 0, 0, 0, 0, 0]],
};

describe('renderDashboard (M8 Bento 2.0)', () => {
  it('quy đổi token ra tiền theo giá API (cả gói Claude): dải chỉ số, ô tháng, từng dự án; VNĐ theo tỉ giá Settings', () => {
    const html = renderDashboard(full);
    // 47,5 USD × 26.000 = 1.235.000 đ (tổng mọi lần chạy, gồm phiên Build).
    expect(html).toContain('Quy đổi tiền');
    expect(html).toContain('1.235.000 đ');
    expect(html).toContain('$47,50 theo giá API');
    // Tháng này 12,5 USD = 325.000 đ; dự án 1,5 USD = 39.000 đ.
    expect(html).toContain('≈ 325.000 đ');
    expect(html).toContain('≈ 39.000 đ');
    // Đổi tỉ giá thì số VNĐ đổi theo.
    expect(renderDashboard({ ...full, vndPerUsd: 25_000 })).toContain('1.187.500 đ');
  });


  it('chưa có dự án nào chạy: lời nhắc tạo dự án, không có ô số giả', () => {
    const html = renderDashboard(empty);
    expect(html).toContain('Chưa có số liệu');
    expect(html).toContain('data-screen="M1"');
    expect(html).not.toMatch(/\d+%/);
  });

  it('ô chi phí: tiền, token tháng, đường theo ngày + dự báo cuối tháng, ngày hết hạn mức; không style inline', () => {
    const html = renderDashboard(full);
    expect(html).toContain('Chi phí và token tháng 12/2026');
    expect(html).toContain('$4,20');
    expect(html).toContain('2,4 tr token');
    expect(html).toContain('dự báo cuối tháng $10,85 · 6,2 tr token · cache trúng 35%');
    expect(html).toMatch(/<svg class="area8"[^>]*><path class="ar" d="M0 110 L/);
    expect(html).toContain('<path class="fc"');
    expect(html).toContain('data-w="48"');
    expect(html).toContain('48% · hết ~25/12');
    expect(html).not.toContain('style=');
  });

  it('gói Claude, chưa đặt hạn mức: chip Gói Claude, có nút Đặt hạn mức', () => {
    const html = renderDashboard({ ...full, money: { ...full.money!, usd: null, limitPercent: null } });
    expect(html).toContain('Gói Claude · không tính tiền');
    expect(html).not.toContain('class="usd"');
    expect(html).toContain('Đặt hạn mức');
  });

  it('dải chỉ số; chất lượng (G1, G3 lần đầu, G4); dự án (thư mục, đường 14 ngày, 4 bước, số liệu); nhịp chạy; thoát HTML', () => {
    const html = renderDashboard(full);
    expect(html).toContain('<section class="box mb kpi8">');
    expect(html).toContain('1 xong · 1 tạm dừng · 0 lỗi');
    expect(html).toContain("thực trả $4,20");
    expect(html.match(/<div class="q8"><span class="ring8/g)).toHaveLength(3);
    expect(html).toContain('<b>94</b></span><span class="small">G1 trung bình');
    expect(html).toContain('<b>1/1</b></span><span class="small">G3 đạt lần đầu');
    expect(html).toContain('<b>100%</b></span><span class="small">Đạt G4');
    expect(html).toContain('1 vòng Agent tự sửa · 0 lần dừng chờ bạn');
    expect(html).toMatch(/<button type="button" class="prow8" data-project="a" data-act="build"/);
    expect(html).toContain('<svg class="fmark"');
    expect(html).toContain('<svg class="spark8"');
    expect(html).toContain('6/6 task · 4,2 tr token · ≈ 39.000 đ · G4 4/4 · 2 lần chạy');
    expect(html).toContain('class="seg48"');
    const hm = html.slice(html.indexOf('class="hm8"'));
    expect(hm.match(/<i class="[abc]?"/g)!.length).toBe(42);
    expect(html).toContain('Chạy nhiều nhất buổi tối.');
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

  it('mở dự án đang dở vào thẳng Đội Agent (M3), dự án xong vào Tổng quan (M4); có lần chạy thì không ghi "Chưa chạy lần nào"', () => {
    const paused = renderDashboard({ ...full, perProject: full.perProject.map((p) => ({ ...p, lastStatus: 'paused' as const })) });
    expect(paused).not.toMatch(/class="prow8" data-project="[^"]+" data-act="build"/);
    expect(paused).toMatch(/class="prow8" data-project="[^"]+" data-act="review"/);
    expect(paused).toMatch(/data-act="review">Mở dự án</);
    expect(paused).not.toContain('Chưa chạy lần nào');
    const done = renderDashboard({ ...full, perProject: full.perProject.map((p) => ({ ...p, lastStatus: 'done' as const, steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'done' } })) });
    expect(done).toMatch(/class="prow8" data-project="[^"]+" data-act="build"/);
    expect(done).not.toMatch(/class="prow8" data-project="[^"]+" data-act="review"/);
    expect(done).toMatch(/data-act="build">Mở dự án</);
  });

  it('đang chạy: viền sáng, mở Đội Agent; không chạy: đang nghỉ, mở dự án gần nhất', () => {
    const live = renderDashboard({ ...full, perProject: full.perProject.map((p) => ({ ...p, lastStatus: 'running' as const })) });
    expect(live).toContain('<div class="tl8 b-live on">');
    expect(live).toMatch(/data-project="[^"]+" data-act="review"/);
    expect(live).toContain('Mở trạm theo dõi');
    const idle = renderDashboard(full);
    expect(idle).toContain('Đang nghỉ');
    expect(idle).toMatch(/class="cta" data-project="a" data-act="build">Mở dự án/);
  });

  it('chế độ nào hiện tiền chế độ đó (S2-89): gói Claude chỉ có tiền gói (ô, chip, từng dự án); API key giữ quy đổi giá API', () => {
    // Gói 22 USD, sức chứa 105 triệu: tháng dùng 21 triệu = 20% = 114.500 đ; dự án 6,1 triệu token chưa cache ≈ 33.000 đ.
    const plan = renderDashboard({ ...full, plan: { usdPerMonth: 22, tokensPerMonth: 105_000_000, monthTokens: 21_000_000 }, money: { ...full.money!, usd: null } });
    expect(plan).toContain('<dt>Gói Claude</dt><dd class="v num">114.500 đ</dd>');
    expect(plan).toContain('đã dùng 20% gói $22,00/tháng');
    expect(plan).toContain('Gói đã dùng 20% ≈ 114.500 đ');
    expect(plan).toContain('6/6 task · 4,2 tr token · ≈ 33.000 đ · G4 4/4');
    expect(plan).not.toContain('Quy đổi tiền');
    expect(plan).not.toContain('quy đổi');
    expect(plan).not.toContain('không tính tiền');
    const api = renderDashboard(full);
    expect(api).toContain('Quy đổi tiền');
    expect(api).toContain('≈ 39.000 đ');
    expect(api).not.toContain('Gói đã dùng');
  });
});

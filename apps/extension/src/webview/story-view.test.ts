import type { StoryView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderStory, stepSpans } from './story-view.js';

const kpi = { tasksDone: 6, tasksTotal: 6, g4Passed: 4, g4Total: 4, minutes: 16, tokens: 4_100_000, usd: null, valueUsd: 0, freshTokens: 0, retries: 1, interventions: 0 };
const v: StoryView = {
  project: 'Cà Phê <Mộc>',
  summary: kpi,
  events: [
    { at: '2026-12-06T07:00:00.000Z', kind: 'build', title: 'Tích hợp đạt G4', detail: 'T06 · commit 0291638', tone: 'pos', runId: 'r2', needsYou: false },
    { at: '2026-12-06T06:50:00.000Z', kind: 'gate', title: 'Cổng G3 đạt', detail: 'Dựng khung', tone: 'pos', runId: 'r2', needsYou: false },
    { at: '2026-12-06T06:40:00.000Z', kind: 'pause', title: 'Tạm dừng: chờ bạn duyệt', detail: '2 phút', tone: 'warn', runId: 'r1', needsYou: true },
  ],
  assumptions: Array.from({ length: 7 }, (_, i) => `Giả định <${i + 1}>`),
  runs: [
    { id: 'r2', n: 2, startedAt: '2026-12-06T06:45:00.000Z', finishedAt: '2026-12-06T07:01:00.000Z', status: 'done', pauseReason: null, minutes: 16, tokens: 4_000_000 },
    { id: 'r1', n: 1, startedAt: '2026-12-06T06:38:00.000Z', finishedAt: '2026-12-06T06:40:00.000Z', status: 'paused', pauseReason: 'review', minutes: 2, tokens: 100_000 },
  ],
};

describe('renderStory (M6)', () => {
  it('chưa chọn dự án: hướng dẫn mở dự án', () => {
    expect(renderStory(null, 'all')).toContain('data-screen="M0"');
  });

  it('dòng thời gian, bộ lọc, tóm tắt, giả định (5 dòng + còn lại); thoát HTML; không style inline', () => {
    const html = renderStory(v, 'all');
    expect(html).toContain('Story · Cà Phê &lt;Mộc&gt;');
    expect(html).toContain('Tích hợp đạt G4');
    expect(html.match(/class="se"/g)).toHaveLength(3);
    // Mỗi lần chạy một thẻ, mới nhất trước; tạm dừng chờ duyệt có nhãn "Cần bạn" và vào danh sách Lần cần bạn.
    expect(html.indexOf('Lần chạy 2')).toBeLessThan(html.indexOf('Lần chạy 1'));
    expect(html).toContain('Chờ bạn duyệt');
    expect(html).toContain('<span class="chip warn">Cần bạn</span>');
    expect(html).toContain('aria-pressed="true"');
    // Agent tự quyết thành chip: 5 chip hiện, 2 chip ẩn sau nút "+2 xem tất cả".
    expect(html).toContain('<span class="dchip" title="Giả định &lt;1&gt;">Giả định &lt;1&gt;</span>');
    expect(html).toContain('<span class="dchip x" title="Giả định &lt;6&gt;">');
    expect(html).toContain('data-action="story.decisions" aria-expanded="false" data-more="+2 xem tất cả">+2 xem tất cả</button>');
    expect(html).toContain('<details class="box run decbox" open>');
    expect(html).toContain('DECISIONS.md · 7 giả định');
    expect(html).not.toContain('style=');
  });

  it('lọc theo loại mốc', () => {
    const html = renderStory(v, 'build');
    expect(html.match(/class="se"/g)).toHaveLength(1);
    expect(html).not.toContain('Lần chạy 1');
    expect(renderStory(v, 'you').match(/class="se"/g)).toHaveLength(1);
    expect(renderStory(v, 'all', 'commit 029').match(/class="se"/g)).toHaveLength(1);
    expect(renderStory(v, 'all', 'không có').match(/class="se"/g)).toBeNull();
    expect(html).toContain('data-filter="build" aria-pressed="true"');
  });
});

describe('M6 giống bản vẽ v4', () => {
  it('nút Phát lại và Xuất báo cáo; chi tiết lần chạy gập lại, đang lọc thì mở', () => {
    const html = renderStory(v, 'all');
    expect(html).toContain('data-action="story.export"');
    expect(html).toMatch(/<details class="story-more">[\s\S]*?Chi tiết từng lần chạy/);
    expect(renderStory(v, 'build')).toContain('<details class="story-more" open>');
  });
  it('chương cuối có mốc nổi viền; chân chương có ảnh Agent; mốc trùng chỉ hiện một lần', () => {
    const dup: StoryView = { ...v, events: [...v.events, { ...v.events[1]!, at: '2026-12-06T06:51:00.000Z' }] };
    const html = renderStory(dup, 'all');
    expect(html).toMatch(/<article class="chp cur" data-step="build">/);
    const chaps = html.slice(html.indexOf('<div class="ch4">'), html.indexOf('Agent tự quyết thay bạn'));
    expect(chaps.match(/Cổng G3 đạt/g)).toHaveLength(1);
    expect(html).toMatch(/data-step="build">[\s\S]*?class="stack">[\s\S]*?av av-20/);
  });
  it('chưa đo thời gian từng bước: ước theo mốc của lần chạy gần nhất có từ 2 bước, ghi rõ là ước', () => {
    const ev: StoryView = { ...v, stepMinutes: { analyze: 0, design: 0 }, events: [
      { at: '2026-12-06T07:00:00.000Z', kind: 'build', title: 'Tích hợp đạt G4', detail: 'T06', tone: 'pos', runId: 'r2', needsYou: false, step: 'build' },
      { at: '2026-12-06T06:50:00.000Z', kind: 'gate', title: 'Cổng G3 đạt', detail: 'Dựng khung project', tone: 'pos', runId: 'r2', needsYou: false, step: 'scaffold' },
    ] };
    expect(stepSpans(ev)).toEqual({ minutes: { scaffold: 10, build: 1 }, from: 'events' });
    const html = renderStory(ev, 'all');
    expect(html).toContain('ước theo mốc của lần chạy gần nhất');
    expect(html).toMatch(/<b class="big">16<\/b>/);
    expect(html).toContain('web chạy');
  });
});

describe('M6 bản 4: số lớn, thanh thời gian, 4 chương', () => {
  const v4: StoryView = {
    ...v,
    stepMinutes: { analyze: 4, design: 6, scaffold: 2, build: 29 },
    events: [
      { at: '2026-12-06T07:00:00.000Z', kind: 'build', title: 'Tích hợp đạt G4', detail: 'T06', tone: 'pos', runId: 'r2', needsYou: false, step: 'build' },
      { at: '2026-12-06T06:58:00.000Z', kind: 'build', title: 'Module <reports> trượt G4', detail: '1 vòng sửa', tone: 'neg', runId: 'r2', needsYou: false, step: 'build' },
      { at: '2026-12-06T06:50:00.000Z', kind: 'gate', title: 'Cổng G3 đạt', detail: 'Dựng khung', tone: 'pos', runId: 'r2', needsYou: false, step: 'scaffold' },
      { at: '2026-12-06T06:40:00.000Z', kind: 'pause', title: 'Tạm dừng: chờ bạn duyệt', detail: '2 phút', tone: 'warn', runId: 'r1', needsYou: true, step: null },
      { at: '2026-12-06T06:39:00.000Z', kind: 'gate', title: 'Cổng G1 đạt', detail: 'Phân tích', tone: 'pos', runId: 'r1', needsYou: false, step: 'analyze' },
    ],
  };
  it('số phút lớn và thanh thời gian tỉ lệ theo bước', () => {
    const html = renderStory(v4, 'all');
    expect(html).toMatch(/class="story-hero"[\s\S]*?<b class="big">41<\/b>/);
    expect(html).toMatch(/class="tbar"[\s\S]*?data-w="10"[\s\S]*?data-w="71"/);
  });
  it('4 chương: mốc gắn bước; mốc không có bước theo chương trước nó; việc của bạn tô cam; trượt tô đỏ; thoát HTML', () => {
    const html = renderStory(v4, 'all');
    expect(html.match(/<article class="chp/g)).toHaveLength(4);
    expect(html).toMatch(/data-step="analyze"[\s\S]*?Cổng G1 đạt[\s\S]*?class="mo you"[\s\S]*?chờ bạn duyệt/);
    expect(html).toMatch(/data-step="build"[\s\S]*?class="mo neg"[\s\S]*?Module &lt;reports&gt; trượt G4/);
    expect(html).toContain('data-action="story.replay"');
  });
  it('không có stepMinutes: không vẽ thanh thời gian', () => {
    expect(renderStory(v, 'all')).not.toContain('class="tbar"');
  });

  it('dữ liệu cũ chưa có step: suy ra từ loại build và tên bước trong chi tiết', () => {
    const old: StoryView = { ...v, events: [
      { at: '2026-12-06T07:00:00.000Z', kind: 'build', title: 'Tích hợp đạt G4', detail: 'T06', tone: 'pos', runId: 'r2', needsYou: false },
      { at: '2026-12-06T06:50:00.000Z', kind: 'gate', title: 'Cổng G3 đạt', detail: 'Dựng khung project', tone: 'pos', runId: 'r2', needsYou: false },
    ] };
    const html = renderStory(old, 'all');
    expect(html).toMatch(/data-step="scaffold">(?:(?!<\/article>)[\s\S])*Cổng G3 đạt/);
    expect(html).toMatch(/data-step="build">(?:(?!<\/article>)[\s\S])*Tích hợp đạt G4/);
  });
});

describe('M6 giao diện R3: dòng sông, thanh phát, chương có số chìm', () => {
  it('cờ ở lần cần bạn, thanh tua có vạch đúng vị trí, nút phát dùng Phát lại; tóm tắt và Xuất ở cột phải', () => {
    const h = renderStory(v, 'all');
    expect(h.match(/<g class="flag">/g)).toHaveLength(1);
    expect(h).toContain('<button type="button" class="play" data-action="story.replay"');
    expect(h).toMatch(/<u data-l="\d+(\.\d)?" title="Tạm dừng: chờ bạn duyệt"><\/u>/);
    expect(h).toMatch(/<aside class="story-side stackv">[\s\S]*data-action="story.export"/);
    expect(h).toContain('<span class="wm" aria-hidden="true">4</span>');
    expect(h).not.toContain('style=');
  });
  it('chưa đủ 2 mốc thì không vẽ dòng sông', () => {
    expect(renderStory({ ...v, events: v.events.slice(0, 1) }, 'all')).not.toContain('class="riverbox"');
  });
});

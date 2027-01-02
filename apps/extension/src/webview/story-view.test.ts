import type { StoryView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderStory } from './story-view.js';

const kpi = { tasksDone: 6, tasksTotal: 6, g4Passed: 4, g4Total: 4, minutes: 174, tokens: 1, usd: null, valueUsd: 0, freshTokens: 0, retries: 1, interventions: 0 };
const run = (n: number, status: 'done' | 'running' | 'paused' | 'failed', pauseReason: 'review' | null, activeMinutes: number | null) =>
  ({ id: `r${n}`, n, startedAt: `2026-12-06T0${n}:00:00.000Z`, finishedAt: null, status, pauseReason, minutes: 99, tokens: 1, label: `Việc ${n}`, activeMinutes });
const v: StoryView = {
  project: 'Nha <khoa>',
  summary: kpi,
  events: [],
  assumptions: ['Giờ mở cửa: 8 <giờ>', 'Không có dấu hai chấm'],
  runs: [run(3, 'running', null, 0.4), run(2, 'failed', null, 6), run(1, 'paused', 'review', 25)],
  groups: [
    { name: 'Tài khoản', state: 'done', doneAt: '2026-12-06T02:00:00.000Z', stories: ['Đăng nhập <lễ tân>', 'Đăng xuất'] },
    { name: 'Lịch hẹn', state: 'live', doneAt: null, stories: ['Đặt lịch'] },
    { name: 'Tiện ích', state: 'todo', doneAt: null, stories: ['Đổi giờ'] },
  ],
  activeMinutes: 31.4,
  built: false,
};
const done: StoryView = { ...v, built: true, runs: [run(1, 'done', null, 44)], groups: v.groups.map((g) => ({ ...g, state: 'done' as const, doneAt: '2026-12-06T02:00:00.000Z' })), activeMinutes: 44 };

describe('renderStory (M6, S2-160)', () => {
  it('chưa chọn dự án: hướng dẫn mở dự án', () => {
    expect(renderStory(null)).toContain('data-screen="M0"');
  });

  it('một con số thời gian làm, số story, lần chạy, lần cần bạn, làm lại; không hiện giờ tường', () => {
    const h = renderStory(v);
    expect(h).toContain('Story · Nha &lt;khoa&gt;');
    expect(h).toMatch(/class="sc-time"><b>31<\/b>/);
    expect(h).toContain('<b>2/4</b>story');
    expect(h).toContain('<b>3</b>lần chạy');
    expect(h).toContain('<b>1</b>lần cần bạn');
    expect(h).toContain('<b>1</b>làm lại');
    expect(h).not.toContain('174');
    expect(h).not.toContain('style=');
  });

  it('mỗi nhóm một tòa nhà theo trạng thái, liệt kê đủ story, thoát HTML', () => {
    const h = renderStory(v);
    expect(h.match(/<article class="sc-tw /g)).toHaveLength(3);
    expect(h).toMatch(/sc-tw done[\s\S]*?Đăng nhập &lt;lễ tân&gt;[\s\S]*?sc-tw live[\s\S]*?ĐANG LÀM[\s\S]*?sc-tw todo[\s\S]*?CHƯA/);
    expect(h).toContain('AI đang làm nhóm Lịch hẹn');
  });

  it('chi tiết lần chạy và việc AI tự quyết gập sẵn; mới nhất ở cuối; phút dưới 1 ghi &lt;1', () => {
    const h = renderStory(v);
    expect(h).not.toContain('<details open');
    expect(h).toContain('Chi tiết 3 lần chạy');
    expect(h.indexOf('Lần 1<')).toBeLessThan(h.indexOf('Lần 3<'));
    expect(h).toContain('Chờ bạn duyệt');
    expect(h).toContain('&lt;1 phút');
    expect(h).toContain('2 việc AI tự quyết thay bạn');
    expect(h).toContain('<b>Giờ mở cửa</b><span>8 &lt;giờ&gt;</span>');
  });

  it('xong hết: dòng đã ghép, nút Chạy thử web; không còn nút xuất báo cáo', () => {
    const h = renderStory(done);
    expect(h).toContain('Đã ghép 3 nhóm chức năng thành một web chạy được');
    expect(h).toContain('data-action="story.open"');
    expect(renderStory(v)).not.toContain('data-action="story.open"');
    expect(h + renderStory(v)).not.toMatch(/story\.export|Xuất báo cáo/);
  });

  it('tòa nào cũng hiện 5 story, còn lại bấm +N; dự án nhiều ngày thì ghi cả ngày', () => {
    const many: StoryView = { ...v, groups: [{ ...v.groups[0]!, stories: Array.from({ length: 9 }, (_, i) => `S${i + 1}`) }] };
    const h = renderStory(many);
    expect(h.match(/<li title=/g)).toHaveLength(9);
    expect(h.match(/<li title="S\d" class="x">/g)).toHaveLength(4);
    expect(h).toContain('data-action="story.more" aria-expanded="false" data-more="+4 story">+4 story</button>');
    expect(renderStory(v)).not.toContain('story.more');
    const days: StoryView = { ...v, runs: [v.runs[2]!, { ...v.runs[0]!, startedAt: '2026-12-09T03:00:00.000Z' }] };
    expect(renderStory(days)).toMatch(/<time>\d\d\/12 \d\d:\d\d<\/time>/);
    expect(renderStory(v)).toMatch(/<time>\d\d:\d\d<\/time>/);
  });

  it('không có nhật ký: ghi –, không bịa số; chưa có danh sách chức năng: báo rõ', () => {
    expect(renderStory({ ...v, activeMinutes: null })).toMatch(/class="sc-time"><b>–<\/b>/);
    const h = renderStory({ ...v, groups: [], runs: [] });
    expect(h).toContain('Chưa có danh sách chức năng');
    expect(h).not.toContain('sc-tw');
  });
});

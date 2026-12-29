import type { ProjectSummary, SidebarState } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderSidebar } from './sidebar-view.js';

const p = (name: string, status: ProjectSummary['status'], over: Partial<ProjectSummary> = {}): ProjectSummary => ({
  id: '7f1c0c0e-3f5b-4f0a-9a43-1d2f3c4b5a61', name, dir: 'D:/x', status, steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'pending' }, lastRun: null, next: null, updatedAt: '2026-12-06T00:00:00.000Z', hasBackup: false, ...over,
});
const state: SidebarState = {
  projects: 5,
  running: 1,
  waiting: 2,
  recent: [p('Quán <Cà Phê>', 'done'), p('Đặt lịch phòng khám', 'running')],
  team: { status: 'running', agents: ['build', 'spec'], active: 2, workers: 3 },
  env: { ok: true, missing: 0 },
  usage: { tokens: 1_240_000, limit: 5_000_000 },
  ai: { label: 'Gói Claude (Claude Code)', connected: true },
};

describe('renderSidebar (khung bên theo mockup)', () => {
  it('chưa có dữ liệu: vẫn có logo, Dự án mới, menu có icon', () => {
    const html = renderSidebar(null, 'mark.png');
    expect(html).toContain('src="mark.png"');
    expect(html).toContain('data-go="M1"');
    for (const s of ['M8', 'M0', 'M3', 'M6', 'M5', 'M7', 'M12', 'M9', 'M10']) expect(html).toContain(`data-go="${s}"`);
    expect(html.match(/<svg class="i"/g)!.length).toBeGreaterThanOrEqual(10);
  });

  it('dự án đang chạy có nút Dừng riêng; đang dừng thì ghi rõ; trùng tên thì kèm tên thư mục (L-47)', () => {
    const run = p('Shop', 'running', { id: 'r1', dir: 'D:\\a\\shop-1' });
    const idle = p('Shop', 'paused', { id: 'r2', dir: 'D:/a/shop-2' });
    const html = renderSidebar({ ...state, recent: [run, idle], stoppingId: null }, null);
    expect(html.match(/data-stop="/g)).toHaveLength(1);
    expect(html).toContain('data-stop="r1"');
    expect(html).toContain('Shop · shop-1');
    expect(html).toContain('Shop · shop-2');
    expect(renderSidebar({ ...state, recent: [run, idle], stoppingId: 'r1' }, null)).toContain('Đang dừng</span>');
  });

  it('đủ dữ liệu: số dự án, đang làm, dự án gần đây (thoát HTML), đội Agent, môi trường, hạn mức, kết nối AI', () => {
    const html = renderSidebar(state, null);
    expect(html).toMatch(/data-go="M0"[\s\S]*?<span class="r">5<\/span>/);
    expect(html).toContain('2 đang làm');
    expect(html).toContain('Quán &lt;Cà Phê&gt;');
    expect(html).toContain('Khung chạy được');
    expect(html).toContain('data-project="7f1c0c0e-3f5b-4f0a-9a43-1d2f3c4b5a61"');
    expect(html).toContain('2 / 3 worker');
    // Số worker chỉ áp dụng cho Build; bước phân tích chạy tới 4 việc cùng lúc, không so với 3 worker.
    const early = renderSidebar({ ...state, team: { status: 'running', agents: ['extract'], active: 4, workers: 3 } }, null);
    expect(early).toContain('4 việc đang chạy');
    expect(early).not.toContain('worker');
    expect(html).toContain('Đủ');
    expect(html).toContain('1,24');
    expect(html).toContain('5 triệu token');
    expect(html).toContain('data-w="25"');
    expect(html).toContain('Claude Code');
    // Model AI nằm trong màn Cài đặt (M12): chỉ một mục mở màn này.
    expect(html.match(/data-go="M12"/g)).toHaveLength(1);
    expect(html).toContain('data-cmd="help"');
    expect(html).not.toContain('style=');
  });

  it('mục Cần bạn có số đếm, ẩn khi 0', () => {
    expect(renderSidebar({ ...state, waiting: 2 }, null)).toMatch(/data-filter="waiting"[^>]*>.*Cần bạn.*<span class="r warn">2<\/span>/s);
    expect(renderSidebar({ ...state, waiting: 0 }, null)).not.toContain('Cần bạn');
  });
  it('Usage hiện % hạn mức khi đã đặt', () => {
    expect(renderSidebar({ ...state, usage: { tokens: 1_200_000, limit: 5_000_000 } }, null)).toMatch(/Usage &amp; hạn mức<\/span><span class="r">24%<\/span>/);
    expect(renderSidebar({ ...state, usage: { tokens: 1_200_000, limit: 0 } }, null)).not.toMatch(/Usage &amp; hạn mức<\/span><span class="r">/);
  });
  it('đội đang chạy: ảnh có vòng xoay; nghỉ: không', () => {
    expect(renderSidebar({ ...state, team: { status: 'running', agents: ['build'], active: 1, workers: 3 } }, null)).toContain('ring fx-ring');
    expect(renderSidebar({ ...state, team: { status: 'idle', agents: [], active: 0, workers: 3 } }, null)).not.toContain('fx-ring');
  });
});

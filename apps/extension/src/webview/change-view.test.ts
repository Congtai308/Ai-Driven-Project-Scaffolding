import type { ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderChangeBox, renderChangeIntake } from './change-view.js';

const at = '2026-12-17T00:00:00.000Z';
const view = (over: Partial<ProjectView> = {}) => ({ name: 'Tin tức', runMode: 'review', done4: true, changes: [], ...over }) as unknown as ProjectView;

describe('Yêu cầu bổ sung trên màn hình', () => {
  it('chưa xong 4 bước hoặc đang chạy: không có ô gửi', () => {
    expect(renderChangeBox(view({ done4: false }), false)).toBe('');
    expect(renderChangeBox(view(), true)).not.toContain('data-action="change.submit"');
  });

  it('đã xong 4 bước: dải "Đã xong 4 bước", ô nhập tối đa 4000 ký tự có gợi ý, nút Gửi yêu cầu', () => {
    const html = renderChangeBox(view(), false);
    expect(html).toContain('Đã xong 4 bước');
    expect(html).toMatch(/<textarea[^>]*maxlength="4000"/);
    expect(html).toContain('Ví dụ:');
    expect(html).toContain('data-action="change.submit"');
  });

  it('danh sách CR: mã, trạng thái, nội dung (thoát HTML), nút Hủy yêu cầu trừ CR đã hủy; tóm tắt phần chênh', () => {
    const changes = [
      { id: 'CR-01', text: 'Thêm <b>bình luận</b>', createdAt: at, status: 'done', summary: { added: ['R42'], modified: ['R02'], removed: [], modules: ['comments'], pages: ['/binh-luan'], parts: [], files: [], notes: [] } },
      { id: 'CR-02', text: 'Đổi màu', createdAt: at, status: 'cancelled' },
    ];
    const html = renderChangeBox(view({ changes } as never), false);
    expect(html).toContain('CR-01');
    expect(html).toContain('Thêm &lt;b&gt;bình luận&lt;/b&gt;');
    expect(html).toContain('thêm R42');
    expect(html).toContain('data-action="change.cancel" data-id="CR-01"');
    expect(html).not.toContain('data-id="CR-02"');
    expect(html).toContain('Đã hủy');
  });

  it('M2 chế độ CR: chức năng thêm/sửa, khối giao diện, câu hỏi, nút Duyệt và chạy tiếp', () => {
    const intake = { kind: 'both', summary: 'Thêm bình luận', features: [{ id: 'F42', name: 'Bình luận', description: 'Khách bình luận', module: 'comments', priority: 'Must', origin: 'cr' }], removeRequirements: ['R07'], uiTargets: [{ page: '/', parts: ['main-2'], wholePage: false }], questions: [{ id: 'Q1', question: 'Cần đăng nhập?', suggested: 'Có', options: ['Có', 'Không'] }], assumptions: [] };
    const html = renderChangeIntake(view({ changeIntake: { id: 'CR-01', intake } } as never));
    expect(html).toContain('CR-01');
    expect(html).toContain('F42');
    expect(html).toContain('Bỏ requirement R07');
    expect(html).toContain('main-2');
    expect(html).toContain('Cần đăng nhập?');
    expect(html).toContain('data-action="change.approve" data-id="CR-01"');
    expect(renderChangeIntake(view())).toBe('');
  });
});

import type { ProjectView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderIssues } from './issues-view.js';

const issue = (o: object) => ({ target: 'AC-R02-1', kind: 'contradiction', severity: 'critical', owner: 'acceptance', message: 'AC-R02-1 <trái> BR-01', suggestion: '', ...o });
const v = (o: object) => ({ reqs: [{ id: 'R02', title: 'Xác nhận <thanh toán>' }], ...o }) as unknown as ProjectView;

describe('Lỗi AI tìm ra (S2-151)', () => {
  it('một bảng, tiêu đề cột một lần, gom theo tên chức năng, lời thường kèm lời gốc thu gọn', () => {
    const h = renderIssues(v({}), [issue({ title: 'Đơn xong mà <key> vẫn giữ chỗ.', impact: 'Khách không nhận được key.' }), issue({ severity: 'minor' })] as never, true);
    expect(h).toContain('Còn 2 lỗi cần sửa trước khi làm web');
    expect(h.match(/Ảnh hưởng gì/g)).toHaveLength(1);
    expect(h.match(/Xác nhận &lt;thanh toán&gt;/g)).toHaveLength(1);
    expect(h).toContain('Đơn xong mà &lt;key&gt; vẫn giữ chỗ.');
    expect(h).toContain('Khách không nhận được key.');
    expect(h).toContain('<summary>Lời gốc của AI</summary>');
    expect(h).toContain('AC-R02-1 &lt;trái&gt; BR-01');
    expect(h).toContain('Nghiêm trọng');
    expect(h).toContain('Nhỏ');
    // Dữ liệu cũ không có lời thường: câu chung theo loại.
    expect(h).toContain('Hai chỗ trong yêu cầu nói ngược nhau.');
    expect(h).toContain('data-action="critic.fix" data-index="0"');
    expect(h).toContain('data-action="critic.fix" data-index="1"');
    expect(h).toContain('Sửa tất cả');
  });
  it('lỗi đã sửa chỉ còn trong số đếm, không nằm trong bảng (S2-159)', () => {
    const h = renderIssues(v({ fixedIssues: [{ target: 'AC-R02-9', message: 'đã lệch giá' }] }), [issue({})] as never, true);
    expect(h).toContain('Đã sửa 1/2');
    expect(h).toContain('max="2" value="1"');
    expect(h).not.toContain('đã lệch giá');
    const all = renderIssues(v({ fixedIssues: [{ target: 'AC-R02-9', message: 'đã lệch giá' }] }), [] as never, true);
    expect(all).toContain('Đã sửa hết lỗi');
    expect(all).not.toContain('is-table');
  });
  it('khung đã dựng: không còn nút sửa, chỉ cách gửi yêu cầu bổ sung', () => {
    const h = renderIssues(v({}), [issue({})] as never, false);
    expect(h).not.toContain('critic.fix');
    expect(h).toContain('Yêu cầu bổ sung');
    expect(renderIssues(v({}), [] as never, true)).toBe('');
  });
});

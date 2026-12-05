import type { GithubView } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { renderGithub } from './github-view.js';

const now = new Date('2026-12-05T08:10:00.000Z');
const base: GithubView = { project: { name: 'Quán Cà Phê', slug: 'quan-ca-phe', khungDir: 'D:\\cafe\\cafe' }, git: null, record: null, repoName: 'quan-ca-phe-aipso', scan: null, busy: null, error: null, notice: null };
const git = { branch: 'main', branches: [{ name: 'main', commits: 3, merged: true, current: true }, { name: 'mod/menu', commits: 2, merged: true, current: false }], commits: [{ hash: '9f2e1ab', subject: 'chore: khung <project>', at: '2026-12-05T08:00:00.000Z' }], dirty: 0, remote: null };

describe('renderGithub (M5)', () => {
  it('chưa có khung: báo dùng sau bước Dựng khung; chưa chọn dự án: hướng dẫn', () => {
    expect(renderGithub({ ...base, project: { ...base.project!, khungDir: null } }, now)).toContain('Chưa có khung project');
    expect(renderGithub({ ...base, project: null }, now)).toContain('Chưa chọn dự án');
  });

  it('khung chưa có git: nút Khởi tạo git; tên repo sẽ tạo; Mở trên GitHub và chép clone tắt khi chưa đẩy', () => {
    const h = renderGithub(base, now);
    expect(h).toContain('data-gh="init"');
    expect(h).toContain('<code>D:\\cafe\\cafe</code>');
    expect(h).toContain('quan-ca-phe-aipso');
    expect(h).toMatch(/data-gh="open" disabled/);
    expect(h).toMatch(/data-gh="copyClone" disabled/);
    expect(h).toContain('data-gh="push"');
  });

  it('đã đẩy: owner/tên, "Đã đẩy 10 phút trước", nhánh và commit (escape), lệnh clone; cấu hình chưa có thì tắt kèm lý do', () => {
    const h = renderGithub({ ...base, git, record: { owner: 'nhom4', name: 'quan-ca-phe-aipso', url: 'https://github.com/nhom4/quan-ca-phe-aipso', pushedAt: '2026-12-05T08:00:00.000Z', commit: '9f2e1ab', branch: 'main' }, scan: { ok: true, findings: [] } }, now);
    expect(h).toContain('nhom4/quan-ca-phe-aipso');
    expect(h).toContain('Đã đẩy 10 phút trước');
    expect(h).toContain('quét bí mật sạch');
    expect(h).toContain('Đã ghép vào main');
    expect(h).toContain('chore: khung &lt;project&gt;');
    expect(h).toContain('gh repo clone nhom4/quan-ca-phe-aipso');
    expect(h).toMatch(/aria-checked="true"[^>]*title="Luôn bật: repo AIPSO tạo ra luôn là private"/);
    expect(h).not.toContain('style=');
  });

  it('có bí mật: danh sách đã che hiện rõ; đang đẩy: nút tắt và dòng tiến độ', () => {
    const h = renderGithub({ ...base, git, scan: { ok: false, findings: ['.env File .env (chứa cấu hình thật)'] }, error: 'Không đẩy: tìm thấy 1 chỗ', busy: 'Đẩy lên GitHub' }, now);
    expect(h).toContain('Bí mật cần xử lý trước khi đẩy');
    expect(h).toContain('role="alert">Không đẩy');
    expect(h).toMatch(/data-gh="push" disabled/);
    expect(h).toContain('Đẩy lên GitHub…');
  });
});

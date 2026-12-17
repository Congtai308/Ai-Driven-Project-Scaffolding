import { describe, expect, it } from 'vitest';
import { ChangeIntake, ChangeList, ChangeRequest, nextChangeId } from './change.js';
import { RunnerCommand } from './runner.js';
import { Feature, RunFile, STORE_PATHS } from './store.js';

const at = '2026-12-17T00:00:00.000Z';

describe('Yêu cầu bổ sung (CR): kiểu dữ liệu', () => {
  it('chức năng do yêu cầu bổ sung thêm có origin "cr"; dữ liệu cũ không có origin vẫn đọc được', () => {
    expect(Feature.parse({ id: 'F12', name: 'Bình luận', description: 'Khách bình luận bài', module: 'comments', priority: 'Must', origin: 'cr' }).origin).toBe('cr');
    expect(Feature.parse({ id: 'F01', name: 'Đặt món', description: '', module: 'orders', priority: 'Must' }).origin).toBeUndefined();
  });

  it('ChangeRequest: bản tối thiểu đạt; mã phải CR-xx, nội dung không rỗng', () => {
    expect(ChangeRequest.parse({ id: 'CR-01', text: 'Thêm bình luận', createdAt: at, status: 'queued' })).toMatchObject({ id: 'CR-01', status: 'queued' });
    expect(ChangeRequest.safeParse({ id: 'CR-1', text: 'x', createdAt: at, status: 'queued' }).success).toBe(false);
    expect(ChangeRequest.safeParse({ id: 'CR-02', text: '', createdAt: at, status: 'queued' }).success).toBe(false);
    expect(ChangeRequest.safeParse({ id: 'CR-02', text: 'x'.repeat(4001), createdAt: at, status: 'queued' }).success).toBe(false);
  });

  it('ChangeIntake: phân loại, chức năng thêm/sửa, khối giao diện cần sửa, câu hỏi', () => {
    const i = ChangeIntake.parse({
      kind: 'both', summary: 'Thêm bình luận bài viết, sửa nút đặt hàng',
      features: [{ id: 'F12', name: 'Bình luận', description: 'Khách bình luận', module: 'comments', priority: 'Must', origin: 'cr' }],
      removeRequirements: [], uiTargets: [{ page: '/products/:id', parts: ['cta'], wholePage: false }],
      questions: [], assumptions: ['Bình luận cần đăng nhập'],
    });
    expect(i.uiTargets[0]!.parts).toEqual(['cta']);
  });

  it('ChangeList: danh sách CR đã áp (input/changes.json)', () => {
    expect(ChangeList.parse({ changes: [{ id: 'CR-01', text: 'Thêm bình luận', kind: 'feature' }] }).changes).toHaveLength(1);
  });

  it('nextChangeId: CR-01 khi chưa có; số lớn nhất + 1', () => {
    expect(nextChangeId([])).toBe('CR-01');
    expect(nextChangeId(['CR-01', 'CR-09'])).toBe('CR-10');
    expect(nextChangeId(['CR-03', 'rac'])).toBe('CR-04');
  });

  it('đường dẫn trong .aipso/', () => {
    expect(STORE_PATHS.changes).toBe('input/changes.json');
    expect(STORE_PATHS.request('CR-02')).toBe('requests/CR-02.json');
    expect(STORE_PATHS.intake('CR-02')).toBe('requests/CR-02.intake.json');
  });

  it('RunFile cũ không có cr vẫn đọc được; lệnh start nhận cr', () => {
    const run = { id: 'r1', startedAt: at, finishedAt: null, status: 'done', fromStep: 'analyze', tokensIn: 0, tokensOut: 0 };
    expect(RunFile.parse(run).cr).toBeUndefined();
    expect(RunFile.parse({ ...run, cr: 'CR-02' }).cr).toBe('CR-02');
    const cmd = RunnerCommand.parse({ type: 'start', projectDir: 'D:/x', untilStep: 'build', demo: false, cr: 'CR-02' });
    expect(cmd.type === 'start' && cmd.cr).toBe('CR-02');
    expect(RunnerCommand.safeParse({ type: 'start', projectDir: 'D:/x', untilStep: 'build', demo: false, cr: 'CR2' }).success).toBe(false);
  });
});

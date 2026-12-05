import type { TopicFile } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { stableJson } from '../../util';
import type { TeamTask } from '../types';
import { aipsoTasks, type TeamInput } from './index';

/**
 * Lỗi L-01 (05/12/2026): Agent tổng bỏ qua việc khi artifact đầu vào không đổi, nên dữ liệu người dùng đọc thẳng từ
 * TeamInput (chọn hướng, yêu cầu sửa, câu trả lời M2…) bị lờ đi ("Đã có, bỏ qua"). Mọi việc đọc dữ liệu đó phải khai
 * userInput; test này đổi từng loại dữ liệu và kiểm việc đọc nó thấy khác.
 */
const topic: TopicFile = { name: 'Quán cà phê', description: 'Đặt món lấy tại quán', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'am-cung', autoUi: false };
const base: TeamInput = { projectId: '00000000-0000-4000-8000-000000000009', topic, docs: [], features: null, answers: null, runMode: 'review', dirName: 'cafe', uiChoice: 'framed-sheet', uiRequests: [] };
const ux = { skillsDir: 'skills', uiDir: 'ui' };

const keys = (input: TeamInput, approvals = {}) =>
  new Map((aipsoTasks({ input, approvals, writer: { write: async () => ({ written: 0, skipped: [] }) }, ux }) as TeamTask[]).map((t) => [t.id, stableJson(t.userInput ?? null)]));

function changed(next: TeamInput): string[] {
  const a = keys(base);
  const b = keys(next);
  return [...a.keys()].filter((id) => a.get(id) !== b.get(id));
}

describe('userInput: dữ liệu người dùng đổi thì việc đọc nó chạy lại (L-01)', () => {
  it('chọn hướng giao diện khác ở M11 → approve-ui', () => {
    expect(changed({ ...base, uiChoice: 'accent-ladder' })).toContain('approve-ui');
  });

  it('gửi yêu cầu sửa giao diện → approve-ui và ux-pages', () => {
    const c = changed({ ...base, uiRequests: ['thêm size XL'] });
    expect(c).toEqual(expect.arrayContaining(['approve-ui', 'ux-pages']));
  });

  it('bật/tắt "Tự dùng giao diện đề xuất" → approve-ui, approve-ui-final', () => {
    expect(changed({ ...base, topic: { ...topic, autoUi: true } })).toEqual(expect.arrayContaining(['approve-ui', 'approve-ui-final']));
  });

  it('sửa câu trả lời hoặc bộ chức năng ở M2 sau khi đã chốt → confirm', () => {
    const answers = { proposalHash: 'h', stackLocked: true as const, answers: { Q1: 'A' }, confirmedAt: '2026-12-05T00:00:00.000Z' };
    expect(changed({ ...base, answers } as TeamInput)).toContain('confirm');
  });

  it('đổi cách chạy → confirm, approve-design', () => {
    expect(changed({ ...base, runMode: 'auto' })).toEqual(expect.arrayContaining(['confirm', 'approve-design']));
  });

  it('đổi tên/mô tả đề tài → propose, spec, domain, design, ui-brief, scaffold', () => {
    const c = changed({ ...base, topic: { ...topic, name: 'Quán trà', description: 'Đặt trà' } });
    expect(c).toEqual(expect.arrayContaining(['propose', 'spec', 'domain', 'design', 'ui-brief', 'scaffold']));
  });

  it('dữ liệu không liên quan không làm việc khác chạy lại (giữ cache)', () => {
    const c = changed({ ...base, uiRequests: ['thêm size XL'] });
    expect(c).not.toContain('propose');
    expect(c).not.toContain('scaffold');
  });
});

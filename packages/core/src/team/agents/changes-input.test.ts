import type { TopicFile } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { stableJson } from '../../util';
import type { AgentContext, TeamTask } from '../types';
import { specTask, withChanges } from './analysis';
import { aipsoTasks, type TeamInput } from './index';

/**
 * Yêu cầu bổ sung (S2-75): luồng chính mang danh sách CR đã áp để sau một CR, chạy luồng chính thấy đúng mã băm và bỏ
 * qua hết. Dự án chưa có CR: mã băm của mọi việc giữ nguyên (không thêm khóa), không bắt chạy lại (L-15).
 */
const topic: TopicFile = { name: 'Quán cà phê', description: 'Đặt món lấy tại quán', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'am-cung', autoUi: false };
const base: TeamInput = { projectId: '00000000-0000-4000-8000-000000000009', topic, docs: [], features: null, answers: null, runMode: 'review', dirName: 'cafe', uiChoice: 'framed-sheet', uiRequests: [] };
const ux = { skillsDir: 'skills', uiDir: 'ui' };
const keys = (input: TeamInput) =>
  new Map((aipsoTasks({ input, approvals: {}, writer: { write: async () => ({ written: 0, skipped: [] }) }, ux }) as TeamTask[]).map((t) => [t.id, stableJson(t.userInput ?? null)]));
const cr = [{ id: 'CR-01', text: 'Thêm bình luận', kind: 'feature' as const }];

describe('Luồng chính mang danh sách yêu cầu bổ sung (S2-75)', () => {
  it('withChanges chỉ thêm khóa khi có CR', () => {
    expect(withChanges({ a: 1 })).toEqual({ a: 1 });
    expect(withChanges({ a: 1 }, [])).toEqual({ a: 1 });
    expect(withChanges({ a: 1 }, cr)).toEqual({ a: 1, changes: cr });
  });

  it('chưa có CR (không có trường hoặc mảng rỗng): userInput của mọi việc y như trước', () => {
    const a = keys(base);
    for (const next of [keys({ ...base, changes: [] }), keys({ ...base, changes: undefined })]) expect([...next.entries()]).toEqual([...a.entries()]);
  });

  it('có CR: chỉ Spec, Thiết kế, UX/UI vẽ trang đổi userInput', () => {
    const a = keys(base);
    const b = keys({ ...base, changes: cr });
    expect([...a.keys()].filter((id) => a.get(id) !== b.get(id)).sort()).toEqual(['design', 'spec', 'ux-pages']);
  });

  it('dữ liệu gửi Spec có "yeuCauBoSung" khi có CR, không có khi chưa có', async () => {
    const seen: string[] = [];
    const inputs = {
      proposal: { slug: 'x', systemType: 'Bán hàng', summary: 's', goal: 'g', features: [], roadmap: [], questions: [] },
      confirmed: { features: [], answers: [] },
    };
    const ctx = (): AgentContext => ({ inputs, feedback: [], level: 'normal', call: async (r: { user: string }) => { seen.push(r.user); throw new Error('dừng'); } }) as unknown as AgentContext;
    await specTask(base).run(ctx()).catch(() => undefined);
    await specTask({ ...base, changes: cr }).run(ctx()).catch(() => undefined);
    expect(seen[0]).not.toContain('yeuCauBoSung');
    expect(seen[1]).toContain('"yeuCauBoSung":["Thêm bình luận"]');
  });
});

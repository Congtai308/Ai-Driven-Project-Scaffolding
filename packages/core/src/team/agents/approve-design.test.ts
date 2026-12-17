import type { TopicFile } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { sha256, stableJson } from '../../util';
import { AwaitUserError, type AgentContext } from '../types';
import { approveDesignTask } from './build';
import type { TeamInput } from './index';

/**
 * L-30: duyệt thiết kế gắn với mã băm cả bản thiết kế (bảng, API, trang do AI viết). Thiết kế chạy lại vì phiếu G3,
 * vì yêu cầu đổi nghiệp vụ ở M11 hay vì người dùng bấm "Chọn mẫu này" thì mã băm đổi → bị hỏi duyệt kiến trúc lần nữa
 * dù mẫu kiến trúc và các module không đổi.
 */
const topic: TopicFile = { name: 'Quán cà phê', description: 'Đặt món lấy tại quán', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'am-cung', autoUi: false };
const input: TeamInput = { projectId: '00000000-0000-4000-8000-000000000009', topic, docs: [], features: null, answers: null, runMode: 'review', dirName: 'cafe', uiChoice: null, uiRequests: [] };
const arch = { pattern: 'layered-mvc', modules: [{ id: 'menu' }] };
const run = (t: ReturnType<typeof approveDesignTask>, design: unknown, architecture: unknown = arch) =>
  t.run({ inputs: { design, architecture } } as unknown as AgentContext);
const at = '2026-12-17T00:00:00.000Z';

describe('Duyệt thiết kế (M3): không hỏi lại khi kiến trúc đã duyệt không đổi (L-30)', () => {
  it('chưa duyệt: dừng chờ ở M3', async () => {
    await expect(run(approveDesignTask(input, {}), { v: 1 })).rejects.toBeInstanceOf(AwaitUserError);
  });

  it('đã duyệt kiến trúc, thiết kế chạy lại (phiếu G3, yêu cầu M11) nhưng kiến trúc giữ nguyên: đi tiếp không hỏi', async () => {
    const approvals = { design: { hash: sha256(stableJson({ v: 1 })), arch: sha256(stableJson(arch)), approvedAt: at } };
    await expect(run(approveDesignTask(input, approvals), { v: 2 })).resolves.toMatchObject({ by: 'user' });
  });

  it('kiến trúc đổi (module khác) sau khi duyệt: hỏi lại', async () => {
    const approvals = { design: { hash: sha256(stableJson({ v: 1 })), arch: sha256(stableJson(arch)), approvedAt: at } };
    await expect(run(approveDesignTask(input, approvals), { v: 2 }, { ...arch, modules: [{ id: 'orders' }] })).rejects.toBeInstanceOf(AwaitUserError);
  });

  it('bấm "Chọn mẫu này" là đã chọn: kiến trúc làm lại đúng mẫu đó thì dựng khung luôn, không bắt duyệt lần hai', async () => {
    await expect(run(approveDesignTask({ ...input, archChoice: 'layered-mvc' }, {}), { v: 3 })).resolves.toMatchObject({ by: 'user' });
    await expect(run(approveDesignTask({ ...input, archChoice: 'modular-monolith' }, {}), { v: 3 })).rejects.toBeInstanceOf(AwaitUserError);
  });

  it('dự án cũ (duyệt chỉ có mã băm thiết kế) vẫn khớp như trước', async () => {
    const approvals = { design: { hash: sha256(stableJson({ v: 1 })), approvedAt: at } };
    await expect(run(approveDesignTask(input, approvals), { v: 1 })).resolves.toMatchObject({ by: 'user' });
  });
});

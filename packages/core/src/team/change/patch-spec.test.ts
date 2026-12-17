import type { ChangeIntake, ChangeRequest, SpecDoc } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { stableJson } from '../../util';
import { NeedsFixError, type AgentContext, type CallRequest } from '../types';
import { CHANGE_PROMPTS } from './intake';
import { patchSpecRun } from './patch-analysis';

const cr: ChangeRequest = { id: 'CR-01', text: 'Thêm bình luận; tiêu đề bài tối đa 120 ký tự', createdAt: '2026-12-17T00:00:00.000Z', status: 'running' };
const req = (id: string, featureId: string, over = {}) => ({ id, featureId, title: `Việc ${id}`, priority: 'Must' as const, roles: ['ROLE-GUEST'], story: 'Là khách, tôi muốn đọc để biết tin', description: 'Mô tả', preconditions: [], flow: ['Mở trang'], result: 'Thấy bài', errors: [], constraints: [], fe: '', be: '', db: '', ...over });
const prev: SpecDoc = { requirements: [req('R01', 'F01'), req('R02', 'F02')], nonFunctional: [{ id: 'NFR-01', category: 'performance', statement: 'Trang mở nhanh', metric: 'dưới 2 giây' }] };
const intake: ChangeIntake = {
  kind: 'feature', summary: 'Thêm bình luận',
  features: [{ id: 'F02', name: 'Quản lý bài', description: 'Tiêu đề tối đa 120 ký tự', module: 'posts', priority: 'Must' }, { id: 'F03', name: 'Bình luận', description: 'Khách bình luận', module: 'comments', priority: 'Must', origin: 'cr' }],
  removeRequirements: [], uiTargets: [], questions: [], assumptions: [],
};

function ctxWith(replies: unknown[]) {
  const seen: CallRequest[] = [];
  const ctx = {
    inputs: {}, feedback: [], level: 'normal',
    call: async (r: CallRequest) => { seen.push(r); const x = replies[Math.min(seen.length - 1, replies.length - 1)]; return { text: typeof x === 'string' ? x : JSON.stringify(x), tokensIn: 1, tokensOut: 1, cacheHit: false }; },
  } as unknown as AgentContext;
  return { ctx, seen };
}

describe('Vá đặc tả theo yêu cầu bổ sung (cr-spec)', () => {
  it('chỉ sửa R02 và thêm requirement mới (mã tạm NEW1 → R03); R01 và phi chức năng giữ nguyên từng byte', async () => {
    const { ctx, seen } = ctxWith([{ requirements: [req('R02', 'F02', { constraints: ['Tiêu đề tối đa 120 ký tự'] }), req('NEW1', 'F03', { title: 'Gửi bình luận', description: 'Liên quan NEW1' })], removed: [] }]);
    const out = await patchSpecRun(prev, intake, cr)(ctx);
    expect(out.requirements.map((r) => r.id)).toEqual(['R01', 'R02', 'R03']);
    expect(stableJson(out.requirements[0])).toBe(stableJson(prev.requirements[0]));
    expect(out.requirements[1]!.constraints).toEqual(['Tiêu đề tối đa 120 ký tự']);
    expect(out.requirements[2]!.description).toBe('Liên quan R03');
    expect(out.nonFunctional).toEqual(prev.nonFunctional);
    expect(seen[0]!.promptVersion).toBe(CHANGE_PROMPTS.spec);
    // Gửi AI requirement của chức năng bị sửa đầy đủ, còn lại chỉ mã và tên.
    expect(seen[0]!.user).toContain('"id":"R01","title":"Việc R01"');
    expect(seen[0]!.user).not.toMatch(/"id":"R01"[^}]*"story"/);
  });

  it('bỏ requirement người dùng yêu cầu bỏ', async () => {
    const { ctx } = ctxWith([{ requirements: [req('NEW1', 'F03')], removed: [] }]);
    const out = await patchSpecRun(prev, { ...intake, removeRequirements: ['R01'] }, cr)(ctx);
    expect(out.requirements.map((r) => r.id)).toEqual(['R02', 'R03']);
  });

  it('chức năng mới chưa có requirement: hỏi lại kèm lỗi', async () => {
    const { ctx, seen } = ctxWith([{ requirements: [], removed: [] }, { requirements: [req('NEW1', 'F03')], removed: [] }]);
    await patchSpecRun(prev, intake, cr)(ctx);
    expect(seen[1]!.user).toContain('Chức năng F03 chưa có requirement');
  });

  it('AI trả sai mãi: NeedsFixError (không viết lại cả đặc tả)', async () => {
    const { ctx } = ctxWith(['không phải JSON']);
    await expect(patchSpecRun(prev, intake, cr)(ctx)).rejects.toBeInstanceOf(NeedsFixError);
  });
});

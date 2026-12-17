import type { ChangeIntake, ChangeRequest, Confirmed, SpecDoc } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { AwaitUserError, type AgentContext, type CallRequest } from '../types';
import { applyIntake, CHANGE_PROMPTS, intakeApprovalTask, intakeTask, resolveQuestions, type IntakePage } from './intake';

const cr: ChangeRequest = { id: 'CR-01', text: 'Thêm bình luận có duyệt cho bài viết; nút Đọc tiếp to hơn', createdAt: '2026-12-17T00:00:00.000Z', status: 'running' };
const f = (id: string, name: string, module: string) => ({ id, name, description: name, module, priority: 'Must' as const });
const confirmed = { features: [f('F01', 'Xem bài viết', 'posts'), f('F02', 'Quản lý bài', 'posts')], answers: [], stackLocked: true, by: 'user' } as unknown as Confirmed;
const req = (id: string, featureId: string) => ({ id, featureId, title: `Việc ${id}`, priority: 'Must', roles: ['ROLE-GUEST'], story: 's', description: 'd'.repeat(500), preconditions: [], flow: ['b'], result: 'r', errors: [], constraints: [], fe: '', be: '', db: '' });
const spec = { requirements: [req('R01', 'F01'), req('R02', 'F02')], nonFunctional: [] } as unknown as SpecDoc;
const pages: IntakePage[] = [{ route: '/bai-viet/:slug', name: 'Chi tiết bài', parts: ['header', 'main-1', 'main-2', 'footer'] }];
const good: ChangeIntake = {
  kind: 'both', summary: 'Thêm bình luận có duyệt; nút Đọc tiếp to hơn',
  features: [{ ...f('F03', 'Bình luận bài viết', 'comments'), origin: 'cr' }],
  removeRequirements: [], uiTargets: [{ page: '/bai-viet/:slug', parts: ['main-2'], wholePage: false }], questions: [], assumptions: [],
};

function ctxWith(replies: unknown[]) {
  const seen: CallRequest[] = [];
  const ctx = {
    inputs: { confirmed, spec }, feedback: [], level: 'normal',
    call: async (r: CallRequest) => { seen.push(r); const x = replies[Math.min(seen.length - 1, replies.length - 1)]; return { text: JSON.stringify(x), tokensIn: 1, tokensOut: 1, cacheHit: false }; },
  } as unknown as AgentContext;
  return { ctx, seen };
}

describe('Tiếp nhận yêu cầu bổ sung (cr-intake)', () => {
  it('khai đầu vào là dữ liệu người dùng (L-01), ghi requests/CR-01.intake.json, prompt có phiên bản riêng', () => {
    const t = intakeTask({ cr, pages, runMode: 'review' });
    expect(t.id).toBe('cr-intake');
    expect(t.output.path).toBe('requests/CR-01.intake.json');
    expect(t.userInput).toMatchObject({ cr: 'CR-01', text: cr.text, pages });
    expect(t.version).toBe(CHANGE_PROMPTS.intake);
  });

  it('chức năng mới nhận mã kế tiếp và origin "cr"; dữ liệu gửi AI chỉ có mã, tên requirement (không có toàn bộ đặc tả)', async () => {
    const { ctx, seen } = ctxWith([{ ...good, features: [{ ...good.features[0]!, origin: undefined }] }]);
    const out = await intakeTask({ cr, pages, runMode: 'review' }).run(ctx);
    expect(out.features).toEqual([expect.objectContaining({ id: 'F03', origin: 'cr' })]);
    expect(seen[0]!.promptVersion).toBe(CHANGE_PROMPTS.intake);
    expect(seen[0]!.user).toContain('"R02"');
    expect(seen[0]!.user).not.toContain('d'.repeat(500));
    expect(seen[0]!.user).toContain('main-2');
  });

  it('AI trả chức năng sửa với mã lạ: hỏi lại một lần kèm lỗi; vẫn lạ thì báo lỗi, không ghi bậy', async () => {
    const bad = { ...good, features: [f('F77', 'Lạ', 'posts')] };
    const twice = ctxWith([bad, good]);
    await expect(intakeTask({ cr, pages, runMode: 'review' }).run(twice.ctx)).resolves.toMatchObject({ features: [expect.objectContaining({ id: 'F03' })] });
    expect(twice.seen[1]!.user).toContain('F77');
    const always = ctxWith([bad]);
    await expect(intakeTask({ cr, pages, runMode: 'review' }).run(always.ctx)).rejects.toThrow(/F77/);
  });

  it('khối giao diện hoặc requirement bỏ không có thật: hỏi lại kèm lỗi', async () => {
    const { ctx, seen } = ctxWith([{ ...good, uiTargets: [{ page: '/khong-co', parts: [], wholePage: true }], removeRequirements: ['R09'] }, good]);
    await intakeTask({ cr, pages, runMode: 'review' }).run(ctx);
    expect(seen[1]!.user).toMatch(/\/khong-co[\s\S]*R09|R09[\s\S]*\/khong-co/);
  });

  it('"Agent tự quyết": câu hỏi chuyển thành giả định theo đáp án đề xuất', async () => {
    const q = { id: 'Q1', question: 'Bình luận có cần đăng nhập?', why: '', kind: 'single', impact: 'medium', sources: [], round: 1, options: ['Có', 'Không'], unit: '', suggested: 'Có' };
    const { ctx } = ctxWith([{ ...good, questions: [q] }]);
    const out = await intakeTask({ cr, pages, runMode: 'auto' }).run(ctx);
    expect(out.questions).toEqual([]);
    expect(out.assumptions).toContain('Mặc định: Bình luận có cần đăng nhập? → Có');
    expect(resolveQuestions({ ...good, questions: [q as never] }).assumptions).toContain('Mặc định: Bình luận có cần đăng nhập? → Có');
  });
});

describe('Duyệt phần hiểu yêu cầu (cr-intake-approve)', () => {
  const run = (o: Parameters<typeof intakeApprovalTask>[0]) => intakeApprovalTask(o).run({ inputs: { changeIntake: good } } as unknown as AgentContext);
  it('"Có điểm duyệt" chưa duyệt: dừng ở M2', async () => {
    await expect(run({ cr, runMode: 'review', approved: false })).rejects.toBeInstanceOf(AwaitUserError);
    await expect(run({ cr, runMode: 'review', approved: false })).rejects.toMatchObject({ screen: 'M2' });
  });
  it('đã duyệt hoặc "Agent tự quyết": đi tiếp', async () => {
    await expect(run({ cr, runMode: 'review', approved: true })).resolves.toMatchObject({ by: 'user' });
    await expect(run({ cr, runMode: 'auto', approved: false })).resolves.toMatchObject({ by: 'auto' });
  });
});

describe('applyIntake', () => {
  const now = new Date('2026-12-17T01:00:00.000Z');
  it('chức năng sửa thay đúng mã, mới nối cuối; chưa có câu trả lời thì tạo gắn với đề xuất', () => {
    const r = applyIntake({ features: confirmed.features, intake: { ...good, features: [{ ...f('F02', 'Quản lý bài (sửa)', 'posts') }, good.features[0]!] }, answers: null, proposalHash: 'h', now });
    expect(r.features.features.map((x) => [x.id, x.name])).toEqual([['F01', 'Xem bài viết'], ['F02', 'Quản lý bài (sửa)'], ['F03', 'Bình luận bài viết']]);
    expect(r.answers).toEqual({ answers: {}, stackLocked: true, proposalHash: 'h', confirmedAt: now.toISOString() });
  });
  it('câu trả lời đã có và khớp đề xuất: giữ nguyên', () => {
    const answers = { answers: { Q1: 'Có' }, stackLocked: true, proposalHash: 'h', confirmedAt: '2026-12-01T00:00:00.000Z' };
    expect(applyIntake({ features: confirmed.features, intake: good, answers, proposalHash: 'h', now }).answers).toBe(answers);
  });
});

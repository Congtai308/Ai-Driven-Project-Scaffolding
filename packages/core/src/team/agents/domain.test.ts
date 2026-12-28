import type { DomainModel } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import type { AgentContext, CallRequest } from '../types';
import { ANALYSIS_PROMPTS, DOMAIN_FIX_PROMPT, domainTask, SPEC_FIX_PROMPT, specTask } from './analysis';
import { sample } from './fixtures';

/** AI giả: lượt viết đầy đủ trả `full`; lượt sửa theo phiếu trả `patch` (chuỗi JSON để thử cả trường hợp hỏng). */
function fakeCtx(inputs: Record<string, unknown>, full: DomainModel, patch: string, o: { feedback?: string[]; pass?: number } = {}) {
  const calls: CallRequest[] = [];
  const ctx = {
    runId: 'r1', taskId: 'domain', attempt: 1, pass: o.pass ?? 0, level: 'normal', inputs, feedback: o.feedback ?? [], progress: () => {}, usage: () => {}, openTicket: () => {},
    call: async (req: CallRequest) => {
      calls.push(req);
      return { text: req.promptVersion === DOMAIN_FIX_PROMPT ? patch : JSON.stringify(full), tokensIn: 1, tokensOut: 1, cacheHit: false };
    },
  } as unknown as AgentContext;
  return { ctx, calls };
}

describe('Mô hình nghiệp vụ sửa theo phiếu: chỉ trả phần cần sửa (L-21)', () => {
  const s = sample();
  const inputs = { confirmed: s.confirmed, spec: s.spec };
  const base: DomainModel = { ...s.domain, rules: [{ code: 'BR-01', statement: 'Tối đa 20 món', requirements: ['R02'] }, { code: 'BR-02', statement: 'Mở cửa 7h', requirements: [] }] };
  const ticket = ['[critical] Phản biện tìm ra 1 lỗi nặng cần sửa: [Mâu thuẫn, critical] BR-01: R02 cho 10 món. Cách sửa: thống nhất 10 món'];

  it('lần đầu viết đầy đủ; làm lại theo phiếu thì một lượt sửa, code ghép phần sửa vào mô hình cũ', async () => {
    const t = domainTask();
    const one = fakeCtx(inputs, base, '{}');
    expect(await t.run(one.ctx)).toEqual(base);
    expect(one.calls.map((c) => c.promptVersion)).toEqual([ANALYSIS_PROMPTS.domain]);
    const patch = JSON.stringify({ rules: [{ code: 'BR-01', statement: 'Tối đa 10 món', requirements: ['R02'] }], removed: ['BR-02'] });
    const two = fakeCtx(inputs, base, patch, { feedback: ticket, pass: 1 });
    const out = (await t.run(two.ctx)) as DomainModel;
    expect(two.calls.map((c) => c.promptVersion)).toEqual([DOMAIN_FIX_PROMPT]);
    expect(out.rules).toEqual([{ code: 'BR-01', statement: 'Tối đa 10 món', requirements: ['R02'] }]);
    expect(out.entities).toEqual(base.entities);
    // Lượt sửa mang mô hình hiện tại và phản hồi; chỉ requirement được nhắc (R02) đi kèm đầy đủ.
    const data = JSON.parse(two.calls[0]!.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!) as { moHinhHienTai: DomainModel; requirements: { id: string }[] };
    expect(data.moHinhHienTai.rules).toHaveLength(2);
    expect(data.requirements.map((r) => r.id)).toEqual(['R02']);
    expect(two.calls[0]!.user).toContain('<phan_hoi>');
  });

  it('phần sửa hỏng (sai định dạng 3 lần, hoặc ghép xong không hợp lệ): quay về viết lại đầy đủ như cũ', async () => {
    const t = domainTask();
    await t.run(fakeCtx(inputs, base, '{}').ctx);
    const bad = fakeCtx(inputs, base, 'không phải JSON', { feedback: ticket, pass: 1 });
    expect(await t.run(bad.ctx)).toEqual(base);
    expect(bad.calls.map((c) => c.promptVersion).at(-1)).toBe(ANALYSIS_PROMPTS.domain);
    // Ghép xong mất hết entity (removed mọi ENT): không hợp lệ theo schema, viết lại đầy đủ.
    const empty = fakeCtx(inputs, base, JSON.stringify({ removed: base.entities.map((e) => e.code) }), { feedback: ticket, pass: 1 });
    expect(await t.run(empty.ctx)).toEqual(base);
    expect(empty.calls.map((c) => c.promptVersion)).toEqual([DOMAIN_FIX_PROMPT, ANALYSIS_PROMPTS.domain]);
  });

  it('chưa có bản trước trong lần chạy (chạy tiếp ở lần chạy mới): viết đầy đủ', async () => {
    const t = domainTask();
    const c = fakeCtx(inputs, base, '{}', { feedback: ticket, pass: 1 });
    await t.run(c.ctx);
    expect(c.calls.map((x) => x.promptVersion)).toEqual([ANALYSIS_PROMPTS.domain]);
  });
});

describe('Spec sửa theo phiếu hoặc cổng: chỉ trả requirement cần sửa (L-21)', () => {
  const s = sample();
  const inputs = { proposal: s.proposal, confirmed: s.confirmed };
  const ticket = ['[critical] G1: R02 dùng từ mơ hồ: nhanh. Thay bằng số đo'];
  const fake = (patch: string, o: { feedback?: string[]; pass?: number } = {}) => {
    const calls: CallRequest[] = [];
    const ctx = {
      runId: 'r1', taskId: 'spec', attempt: 1, pass: o.pass ?? 0, level: 'normal', inputs, feedback: o.feedback ?? [], progress: () => {}, usage: () => {}, openTicket: () => {},
      call: async (req: CallRequest) => {
        calls.push(req);
        return { text: req.promptVersion === SPEC_FIX_PROMPT ? patch : JSON.stringify(s.spec), tokensIn: 1, tokensOut: 1, cacheHit: false };
      },
    } as unknown as AgentContext;
    return { ctx, calls };
  };
  const input = { projectId: '00000000-0000-4000-8000-000000000001', topic: { name: 'Quán cà phê', description: 'Web đặt món', source: { kind: 'knowledge', system: 'Bán hàng' }, uiStyle: 'am-cung', autoUi: true }, docs: [], features: null, answers: null, runMode: 'auto' } as never;

  it('làm lại có phản hồi: một lượt sửa, chỉ requirement nêu trong phản hồi được thay; phần khác giữ nguyên', async () => {
    const t = specTask(input);
    await t.run(fake('{}').ctx);
    const r02 = { ...s.spec.requirements.find((r) => r.id === 'R02')!, constraints: ['Xác nhận trong 5 phút'] };
    const two = fake(JSON.stringify({ requirements: [r02] }), { feedback: ticket, pass: 1 });
    const out = (await t.run(two.ctx)) as typeof s.spec;
    expect(two.calls.map((c) => c.promptVersion)).toEqual([SPEC_FIX_PROMPT]);
    expect(out.requirements.find((r) => r.id === 'R02')!.constraints).toEqual(['Xác nhận trong 5 phút']);
    expect(out.requirements.map((r) => r.id)).toEqual(s.spec.requirements.map((r) => r.id));
    expect(out.nonFunctional).toEqual(s.spec.nonFunctional);
    const data = JSON.parse(two.calls[0]!.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!) as { canSua: { id: string }[] };
    expect(data.canSua.map((r) => r.id)).toEqual(['R02']);
  });

  it('lô sửa hỏng (S2-113): xin lại từng requirement, không viết lại cả đặc tả', async () => {
    const t = specTask(input);
    await t.run(fake('{}').ctx);
    const two = fake('', { feedback: ['[major] R01: thiếu thời hạn', '[major] R02: thiếu số tối đa'], pass: 1 });
    const inner = two.ctx.call.bind(two.ctx);
    two.ctx.call = async (req) => {
      const out = await inner(req);
      const data = JSON.parse(req.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!) as { canSua?: { id: string }[] };
      return { ...out, text: data.canSua?.length === 1 ? JSON.stringify({ requirements: [{ ...data.canSua[0], title: `sửa ${data.canSua[0]!.id}` }] }) : 'hỏng' };
    };
    const out = (await t.run(two.ctx)) as typeof s.spec;
    expect(new Set(two.calls.map((c) => c.promptVersion))).toEqual(new Set([SPEC_FIX_PROMPT]));
    expect(out.requirements.filter((r) => r.title.startsWith('sửa ')).map((r) => r.id)).toEqual(['R01', 'R02']);
  });

  it('phản hồi không nêu mã requirement nào, hoặc phần sửa hỏng: viết lại đầy đủ như cũ', async () => {
    const t = specTask(input);
    await t.run(fake('{}').ctx);
    const general = fake('{}', { feedback: ['Chữ bị cấm (tùy chọn) ở nonFunctional.0.statement: viết lại cụ thể'], pass: 1 });
    await t.run(general.ctx);
    expect(general.calls.map((c) => c.promptVersion)).toEqual([ANALYSIS_PROMPTS.spec]);
    const bad = fake('hỏng', { feedback: ticket, pass: 1 });
    await t.run(bad.ctx);
    expect(bad.calls.map((c) => c.promptVersion).at(-1)).toBe(ANALYSIS_PROMPTS.spec);
  });
});

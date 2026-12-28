import type { Confirmed, DomainModel, Extracted, SpecDoc } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import type { AgentContext, CallRequest, TicketDraft } from '../types';
import { DOMAIN_FIX_BATCH, DOMAIN_FIX_PROMPT, patchDomain, SPEC_FIX_PROMPT, specTask, type TeamInput } from './analysis';
import { DOMAIN_BATCH_PROMPTS, domainByModule } from './domain-batch';
import { sample } from './fixtures';
import { docsFor } from './relevant';

const item = (n: number, section: string, action: string) => ({ id: `X${n}`, role: 'Khách', action, data: [], constraints: [], quote: action, flags: [], note: '', source: { file: 'srs.md', section, loc: `dòng ${n}` } });
const doc = (items: object[]) => ({ items, conflicts: [] }) as unknown as Extracted;
const dataOf = (r: CallRequest) => JSON.parse(r.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!);
const ctxOf = (inputs: object, feedback: string[], reply: (r: CallRequest) => unknown, tickets: TicketDraft[] = []) => {
  const calls: CallRequest[] = [];
  const ctx = { inputs, feedback, level: 'normal', attempt: 1, pass: 1, progress: () => {}, openTicket: (t: TicketDraft) => tickets.push(t), call: async (r: CallRequest) => { calls.push(r); return { text: JSON.stringify(reply(r)), tokensIn: 1, tokensOut: 1, cacheHit: false }; } } as unknown as AgentContext;
  return { ctx, calls };
};

describe('chỉ gửi phần tài liệu liên quan cho mỗi lô (L-50)', () => {
  it('tài liệu ngắn giữ nguyên; tài liệu dài giữ đoạn cùng mã FR và đoạn gần nội dung, đúng thứ tự, có ghi chú không đủ', () => {
    const short = doc([item(1, 'FR-01', 'xem giỏ')]);
    expect(docsFor(short, 'gì cũng được')).toBe(short);
    const noise = Array.from({ length: 200 }, (_, i) => item(i + 10, `Mục ${i}`, `báo cáo thống kê kho hàng ngày ${i} của chi nhánh`));
    const x = doc([item(1, '4 > FR-15 – Tải tệp', 'bấm nút lấy về'), ...noise, item(900, '7 > Thông báo', 'hoàn tiền vào ví điện tử khi đơn bị hủy')]);
    const out = docsFor(x, '(FR-15) Tải tệp đã mua\nhoàn tiền vào ví điện tử', 4000);
    const ids = out.items.map((i) => i.id);
    expect(ids[0]).toBe('X1');
    expect(ids.at(-1)).toBe('X900');
    expect(ids.length).toBeLessThan(60);
    expect(out.ghiChu).toContain('KHÔNG có nghĩa tài liệu không nói tới');
  });
});

describe('quy tắc BR khớp với requirement (L-50)', () => {
  const s = sample();

  it('mô hình theo module: đánh lại mã BR thì đổi luôn mã được nhắc trong câu', async () => {
    const features = ['a', 'b'].map((m, i) => ({ id: `F0${i + 1}`, name: m, description: '', module: m, priority: 'Must' }));
    const requirements = features.map((f, i) => ({ ...s.spec.requirements[0]!, id: `R0${i + 1}`, featureId: f.id }));
    const field = { name: 'title', label: 'Tên', type: 'text', required: true, unique: false, rule: 'Tối đa 10 ký tự' };
    const { ctx } = ctxOf({}, [], (r) => {
      if (r.promptVersion === DOMAIN_BATCH_PROMPTS.core) return { roles: s.domain.roles, catalog: features.map((f) => ({ code: `ENT-${f.module.toUpperCase()}`, name: f.name, module: f.module, description: '' })) };
      const d = dataOf(r);
      return { entities: [{ code: `ENT-${d.module.toUpperCase()}`, name: d.module, module: d.module, description: '', fields: [field] }], permissions: [], states: [], rules: [{ code: 'BR-01', statement: 'Tối đa 5', requirements: [d.requirements[0].id] }, { code: 'BR-02', statement: 'Vượt BR-01 thì báo lỗi', requirements: [d.requirements[0].id] }] };
    });
    const out = await domainByModule(ctx, { confirmed: { features, answers: [] } as unknown as Confirmed, spec: { requirements, nonFunctional: [] } as unknown as SpecDoc });
    expect(out.rules.map((r) => `${r.code}: ${r.statement}`)).toEqual(['BR-01: Tối đa 5', 'BR-02: Vượt BR-01 thì báo lỗi', 'BR-03: Tối đa 5', 'BR-04: Vượt BR-03 thì báo lỗi']);
  });

  it('vá theo lô: mỗi lô nêu đích danh quy tắc phải khớp; quy tắc mới trùng mã được đánh tiếp; hai lô thêm trường cùng bảng thì giữ cả hai', async () => {
    const n = DOMAIN_FIX_BATCH + 1;
    const reqs = Array.from({ length: n }, (_, i) => ({ ...s.spec.requirements[0]!, id: `R${String(i + 1).padStart(2, '0')}` }));
    const cur: DomainModel = { ...s.domain, rules: reqs.map((r, i) => ({ code: `BR-${String(i + 1).padStart(2, '0')}`, statement: `Cũ ${r.id}`, requirements: [r.id] })) };
    const ent = cur.entities[0]!;
    const { ctx, calls } = ctxOf({}, [`Đặc tả vừa sửa: requirement thêm hoặc đổi ${reqs.map((r) => r.id).join(', ')}.`], (r) => {
      const d = dataOf(r);
      const id = d.requirements[0].id as string;
      return {
        rules: [...d.quyTacPhaiKhop.map((code: string) => ({ code, statement: 'Mới', requirements: cur.rules.find((b) => b.code === code)!.requirements })), { code: 'BR-90', statement: `Thêm ${id}, xem BR-90`, requirements: [id] }],
        entities: [{ ...ent, fields: [...ent.fields, { name: `them${id}`, label: 'x', type: 'text', required: false, unique: false, rule: 'Tối đa 5 ký tự' }] }],
      };
    });
    const out = (await patchDomain(ctx, cur, { ...s.spec, requirements: reqs }))!;
    expect(calls).toHaveLength(2);
    expect(calls.every((c) => c.promptVersion === DOMAIN_FIX_PROMPT)).toBe(true);
    expect(out.rules.slice(0, n).every((b) => b.statement === 'Mới')).toBe(true);
    expect(out.rules.slice(n).map((b) => `${b.code} ${b.statement}`)).toEqual(['BR-90 Thêm R01, xem BR-90', `BR-91 Thêm R${n}, xem BR-91`]);
    expect(out.entities[0]!.fields.map((f) => f.name)).toEqual([...ent.fields.map((f) => f.name), 'themR01', `themR${n}`]);
  });

  it('một lô vá hỏng thì giữ phần của lô khác, không viết lại cả mô hình', async () => {
    const reqs = Array.from({ length: DOMAIN_FIX_BATCH + 1 }, (_, i) => ({ ...s.spec.requirements[0]!, id: `R${String(i + 1).padStart(2, '0')}` }));
    const cur: DomainModel = { ...s.domain, rules: reqs.map((r, i) => ({ code: `BR-${String(i + 1).padStart(2, '0')}`, statement: 'Cũ', requirements: [r.id] })) };
    const { ctx } = ctxOf({}, [`sửa ${reqs.map((r) => r.id).join(', ')}`], (r) => (dataOf(r).requirements.length === 1 ? 'hỏng' : { rules: [{ code: 'BR-01', statement: 'Mới', requirements: ['R01'] }] }));
    expect((await patchDomain(ctx, cur, { ...s.spec, requirements: reqs }))!.rules[0]!.statement).toBe('Mới');
  });

  it('Spec sửa lỗi có nhắc BR/ENT/ST thì gửi luôn phiếu cho Mô hình nghiệp vụ, mức không chặn', async () => {
    const tickets: TicketDraft[] = [];
    const input = { projectId: 'p', topic: { name: 'n', description: 'd', source: { kind: 'knowledge', system: 'x' } }, docs: [], features: null, answers: null, runMode: 'auto' } as unknown as TeamInput;
    const lines = '[critical] Lỗi nặng: [Mâu thuẫn, critical] R02: R02 cho 10 món, BR-01 cho 20 món.\n[Thiếu, major] R01: thiếu thông báo.';
    const { ctx, calls } = ctxOf({ proposal: s.proposal, confirmed: s.confirmed }, [lines], () => ({ requirements: [{ ...s.spec.requirements[1]!, result: 'Tối đa 10 món' }] }), tickets);
    await specTask(input).run({ ...ctx, previous: { data: s.spec, inputs: {}, changed: ['@version'] } });
    expect(calls.map((c) => c.promptVersion)).toEqual([SPEC_FIX_PROMPT]);
    expect(tickets).toEqual([expect.objectContaining({ artifact: 'domain', severity: 'major', detail: '[Mâu thuẫn, critical] R02: R02 cho 10 món, BR-01 cho 20 món.' })]);
  });
});

import type { Confirmed, TopicFile } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { AiUnavailableError, OutputTruncatedError, RateLimitError, type AgentContext, type CallRequest } from '../types';
import { ANALYSIS_PROMPTS, SPEC_BATCH, specBatches, specTask, type TeamInput } from './analysis';

const topic: TopicFile = { name: 'Đề lớn', description: 'Hệ thống quản lý đào tạo', source: { kind: 'knowledge', system: 'Quản lý' }, uiStyle: 'doanh-nghiep', autoUi: true };
const input: TeamInput = { projectId: '00000000-0000-4000-8000-000000000009', topic, docs: [], features: null, answers: null, runMode: 'auto', uiRequests: [] };
const f = (i: number, module: string) => ({ id: `F${String(i).padStart(2, '0')}`, name: `Chức năng ${i}`, description: 'd', module, priority: 'Must' as const });
const req = (id: string, featureId: string, desc = 'd') => ({ id, featureId, title: `Việc ${featureId}`, priority: 'Must', roles: ['ROLE-ADMIN'], story: 'Là quản trị, tôi muốn làm để xong', description: desc, preconditions: [], flow: ['Bấm'], result: 'Xong', errors: [], constraints: [], fe: '', be: '', db: '' });
const nfr = [{ id: 'NFR-01', category: 'performance', statement: 'Trang mở', metric: 'dưới 2 giây' }];

function ctxFor(features: ReturnType<typeof f>[], reply: (d: { chucNang: { id: string }[]; vietPhiChucNang?: boolean }, n: number) => unknown) {
  const calls: CallRequest[] = [];
  const confirmed = { features, answers: [], stackLocked: true, by: 'auto' } as unknown as Confirmed;
  const proposal = { slug: 'x', systemType: 'Quản lý', summary: 's', goal: 'g', features, roadmap: [], questions: [] };
  const ctx = {
    inputs: { proposal, confirmed }, feedback: [], level: 'normal',
    call: async (r: CallRequest) => {
      calls.push(r);
      const d = JSON.parse(r.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!);
      return { text: JSON.stringify(reply(d, calls.length)), tokensIn: 1, tokensOut: 1, cacheHit: false };
    },
  } as unknown as AgentContext;
  return { ctx, calls };
}

describe('Lượt sửa Spec (L-37)', () => {
  it('hết hạn mức hoặc 429 giữa lượt sửa: báo cho Agent tổng, không nuốt lỗi rồi viết lại cả đặc tả', async () => {
    for (const err of [new AiUnavailableError('hết hạn mức'), new RateLimitError(1000)]) {
      const fs = Array.from({ length: 2 }, (_, i) => f(i + 1, 'a'));
      const { ctx, calls } = ctxFor(fs, () => ({ requirements: fs.map((x, i) => req(`R0${i + 1}`, x.id)), nonFunctional: nfr }));
      const task = specTask(input);
      await task.run(ctx);
      const again = { ...ctx, feedback: ['R01: viết lại'], call: async () => { throw err; } } as unknown as AgentContext;
      await expect(task.run(again)).rejects.toBe(err);
      expect(calls).toHaveLength(1);
    }
  });
});

describe('Spec chia lô khi đề lớn (S2-79)', () => {
  it('chia lô: giữ chức năng cùng module trong một lô, mỗi lô tối đa SPEC_BATCH', () => {
    const fs = [...Array.from({ length: 20 }, (_, i) => f(i + 1, 'a')), ...Array.from({ length: 10 }, (_, i) => f(i + 21, 'b')), ...Array.from({ length: 30 }, (_, i) => f(i + 31, 'c'))];
    const b = specBatches(fs, 24);
    expect(b.every((x) => x.length <= 24)).toBe(true);
    expect(specBatches(fs).every((x) => x.length <= SPEC_BATCH)).toBe(true);
    expect(b.flat()).toHaveLength(60);
    expect(b[0]!.every((x) => x.module === 'a')).toBe(true);
    expect(new Set(b[1]!.map((x) => x.module))).toEqual(new Set(['b', 'c']));
  });

  it('đề nhỏ (≤ SPEC_BATCH chức năng): một lượt như cũ, đúng prompt cũ', async () => {
    const fs = Array.from({ length: 5 }, (_, i) => f(i + 1, 'a'));
    const { ctx, calls } = ctxFor(fs, () => ({ requirements: fs.map((x, i) => req(`R${String(i + 1).padStart(2, '0')}`, x.id)), nonFunctional: nfr }));
    await specTask(input).run(ctx);
    expect(calls.map((c) => c.promptVersion)).toEqual([ANALYSIS_PROMPTS.spec]);
  });

  it('đề 60 chức năng: 5 lô, tối đa 4 lô cùng lúc, mỗi lô ≤ 48k token ra; mã R đánh liên tục cho cả đề; chỉ lô 1 viết phi chức năng', async () => {
    const fs = Array.from({ length: 60 }, (_, i) => f(i + 1, `m${Math.floor(i / 12)}`));
    const { ctx, calls } = ctxFor(fs, (d) => ({ requirements: d.chucNang.map((x, i) => req(`R${String(i + 1).padStart(2, '0')}`, x.id, `liên quan R${String(i + 1).padStart(2, '0')}`)), nonFunctional: d.vietPhiChucNang ? nfr : [] }));
    const out = await specTask(input).run(ctx);
    expect(calls).toHaveLength(5);
    expect(Math.max(...calls.map((c) => c.maxTokens ?? 0))).toBeLessThanOrEqual(48_000);
    expect(out.requirements.map((r) => r.id)).toEqual(Array.from({ length: 60 }, (_, i) => `R${String(i + 1).padStart(2, '0')}`));
    expect(out.requirements[25]!.description).toBe('liên quan R26');
    expect(out.nonFunctional).toEqual(nfr);
  });

  it('lô quên chức năng: hỏi lại lô đó một lần kèm lỗi', async () => {
    const fs = Array.from({ length: 18 }, (_, i) => f(i + 1, 'a'));
    let first = true;
    const { ctx, calls } = ctxFor(fs, (d) => {
      const list = d.chucNang.length === SPEC_BATCH && first ? d.chucNang.slice(1) : d.chucNang;
      if (d.chucNang.length === SPEC_BATCH) first = false;
      return { requirements: list.map((x, i) => req(`R${String(i + 1).padStart(2, '0')}`, x.id)), nonFunctional: [] };
    });
    const out = await specTask(input).run(ctx);
    expect(calls).toHaveLength(3);
    expect(calls[2]!.user).toContain('chưa có requirement');
    expect(new Set(out.requirements.map((r) => r.featureId)).size).toBe(18);
  });

  it('lô bị cắt vì quá dài: tự chia đôi tới khi vừa, không gửi lại y nguyên; đủ chức năng, mã R liên tục, phi chức năng viết một lần (L-46)', async () => {
    const fs = Array.from({ length: 41 }, (_, i) => f(i + 1, `m${Math.floor(i / 8)}`));
    const { ctx, calls } = ctxFor(fs, (d) => {
      // Model dài dòng: quá 5 chức năng một lô là chạm trần.
      if (d.chucNang.length > 5) throw new OutputTruncatedError('cắt', 1, 1);
      return { requirements: d.chucNang.map((x, i) => req(`R${String(i + 1).padStart(2, '0')}`, x.id)), nonFunctional: d.vietPhiChucNang ? nfr : [] };
    });
    const notes: string[] = [];
    const out = await specTask(input).run({ ...ctx, progress: (n: string) => notes.push(n) } as unknown as AgentContext);
    expect(out.requirements.map((r) => r.featureId)).toEqual(fs.map((x) => x.id));
    expect(out.requirements.map((r) => r.id)).toEqual(fs.map((_, i) => `R${String(i + 1).padStart(2, '0')}`));
    expect(out.nonFunctional).toEqual(nfr);
    expect(calls.filter((c) => c.user.includes('"vietPhiChucNang":true')).length).toBeGreaterThan(0);
    // Không lời gọi nào lặp lại y nguyên.
    expect(new Set(calls.map((c) => c.user)).size).toBe(calls.length);
    expect(notes.some((n) => n.includes('chia đôi'))).toBe(true);
  });
});

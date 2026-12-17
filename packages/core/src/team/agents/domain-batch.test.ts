import type { Confirmed, SpecDoc, TopicFile } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import type { AgentContext, CallRequest } from '../types';
import { ANALYSIS_PROMPTS, domainTask, type TeamInput } from './analysis';
import { DOMAIN_BATCH_PROMPTS, DOMAIN_MODULES } from './domain-batch';

const topic: TopicFile = { name: 'Đề lớn', description: 'Hệ thống quản lý đào tạo', source: { kind: 'knowledge', system: 'Quản lý' }, uiStyle: 'doanh-nghiep', autoUi: true };
const input: TeamInput = { projectId: '00000000-0000-4000-8000-000000000009', topic, docs: [], features: null, answers: null, runMode: 'auto', uiRequests: [] };
const ent = (m: string) => `ENT-${m.toUpperCase().replace(/-/g, '_')}`;
const field = { name: 'title', label: 'Tên', type: 'text', required: true, unique: false, rule: 'Tối đa 100 ký tự' };

function setup(nModules: number, skipFirst = false) {
  const mods = Array.from({ length: nModules }, (_, i) => `mod-${'abcdefghijklmnop'[i]}`);
  const features = mods.map((m, i) => ({ id: `F${String(i + 1).padStart(2, '0')}`, name: m, description: '', module: m, priority: 'Must' as const }));
  const spec = { requirements: features.map((f, i) => ({ id: `R${String(i + 1).padStart(2, '0')}`, featureId: f.id, title: f.name, priority: 'Must', roles: ['ROLE-ADMIN'], story: 's', description: 'd', preconditions: [], flow: ['b'], result: 'r', errors: [], constraints: [], fe: '', be: '', db: '' })), nonFunctional: [] } as unknown as SpecDoc;
  const calls: CallRequest[] = [];
  let skipped = false;
  const ctx = {
    inputs: { confirmed: { features, answers: [], stackLocked: true, by: 'auto' } as unknown as Confirmed, spec }, feedback: [], level: 'normal',
    call: async (r: CallRequest) => {
      calls.push(r);
      const d = JSON.parse(r.user.match(/<du_lieu>([\s\S]*?)<\/du_lieu>/)![1]!);
      const roles = [{ code: 'ROLE-ADMIN', name: 'Quản trị', kind: 'admin', description: '' }];
      if (r.promptVersion === DOMAIN_BATCH_PROMPTS.core) return { text: JSON.stringify({ roles, catalog: mods.map((m) => ({ code: ent(m), name: m, module: m, description: '' })) }), tokensIn: 1, tokensOut: 1, cacheHit: false };
      if (r.promptVersion === DOMAIN_BATCH_PROMPTS.module) {
        const m = d.module as string;
        const req = d.requirements[0].id as string;
        const miss = skipFirst && m === 'mod-a' && !skipped && !d.loiLanTruoc;
        if (miss) skipped = true;
        return { text: JSON.stringify({ entities: miss ? [] : [{ code: ent(m), name: m, module: m, description: '', fields: [field] }], permissions: [{ role: 'ROLE-ADMIN', requirement: req }], rules: [{ code: 'BR-01', statement: `Quy tắc ${m} tối đa 5`, requirements: [req] }], states: [] }), tokensIn: 1, tokensOut: 1, cacheHit: false };
      }
      return { text: JSON.stringify({ roles, entities: mods.map((m) => ({ code: ent(m), name: m, module: m, description: '', fields: [field] })), permissions: [], rules: [], states: [] }), tokensIn: 1, tokensOut: 1, cacheHit: false };
    },
  } as unknown as AgentContext;
  return { ctx, calls };
}

describe('Mô hình nghiệp vụ theo module khi đề lớn (S2-79)', () => {
  it('đề ít module: một lượt như cũ', async () => {
    const { ctx, calls } = setup(DOMAIN_MODULES - 1);
    await domainTask(input).run(ctx);
    expect(calls.map((c) => c.promptVersion)).toEqual([ANALYSIS_PROMPTS.domain]);
  });

  it('đề 12 module: lượt nền + 12 lượt module; quy tắc đánh mã BR liên tục; đủ bảng, quyền', async () => {
    const { ctx, calls } = setup(12);
    const out = await domainTask(input).run(ctx);
    expect(calls.filter((c) => c.promptVersion === DOMAIN_BATCH_PROMPTS.core)).toHaveLength(1);
    expect(calls.filter((c) => c.promptVersion === DOMAIN_BATCH_PROMPTS.module)).toHaveLength(12);
    expect(out.entities).toHaveLength(12);
    expect(out.rules.map((r) => r.code)).toEqual(Array.from({ length: 12 }, (_, i) => `BR-${String(i + 1).padStart(2, '0')}`));
    expect(out.permissions).toHaveLength(12);
  });

  it('module quên bảng trong danh mục: hỏi lại module đó một lần kèm lỗi', async () => {
    const { ctx, calls } = setup(8, true);
    const out = await domainTask(input).run(ctx);
    expect(calls.filter((c) => c.promptVersion === DOMAIN_BATCH_PROMPTS.module)).toHaveLength(9);
    expect(calls.some((c) => c.user.includes('Thiếu trường của bảng ENT-MOD_A'))).toBe(true);
    expect(out.entities.map((e) => e.code)).toContain('ENT-MOD_A');
  });
});

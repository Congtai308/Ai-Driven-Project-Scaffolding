import { ARTIFACT_PATHS, type PipelineStep, type SpecDoc } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { sha256, stableJson } from '../../util';
import { designTask } from '../agents/build';
import { crFixture } from '../change/cr-fixture';
import { runTeam } from '../engine';
import { MemoryStore } from '../memory-store';
import type { CallRequest, TeamTask } from '../types';
import { DESIGN_PROMPTS } from './by-module';

const KINDS = ['proposal', 'confirmed', 'spec', 'domain', 'acceptance', 'architecture'] as const;

/** Chạy việc Thiết kế thật qua Agent tổng: đầu vào đổi thì bản đặc tả cũ được lấy lại từ history/. */
async function world() {
  const s = await crFixture();
  const store = new MemoryStore();
  const data: Record<string, unknown> = { ...s.inputs };
  const calls: { version: string; data: Record<string, unknown> & { module?: { id: string }; thayDoi?: { ma: string }[] } }[] = [];
  const answers = { [DESIGN_PROMPTS.impact]: { canSua: [] } };
  const llm = async (req: CallRequest) => {
    const json = /<du_lieu>([\s\S]*?)<\/du_lieu>/.exec(req.user);
    calls.push({ version: req.promptVersion, data: json ? JSON.parse(json[1]!) : {} });
    return s.ctxWith(s.inputs, answers).ctx.call(req);
  };
  const run = async () => {
    const producers = KINDS.map(
      (k) => ({ id: k, agent: 'spec', step: 'analyze' as PipelineStep, inputs: [], userInput: sha256(stableJson(data[k])), output: { kind: k, path: ARTIFACT_PATHS[k], schema: z.unknown() }, run: async () => data[k] }) as unknown as TeamTask,
    );
    const clock = { now: () => 0, sleep: async () => {} };
    calls.length = 0;
    const res = await runTeam({ runId: 'r', tasks: [...producers, designTask(s.input) as TeamTask], store, clock, llm, untilStep: 'design' });
    expect(res.status).toBe('done');
    return calls;
  };
  /** Bỏ `parts` khỏi design.json đã ghi: giống dự án thiết kế bằng bản AIPSO cũ. */
  const makeOld = () => {
    const file = JSON.parse(store.files.get(ARTIFACT_PATHS.design)!) as { meta: { hash: string }; data: { parts?: unknown } };
    delete file.data.parts;
    file.meta.hash = sha256(stableJson(file.data));
    store.files.set(ARTIFACT_PATHS.design, JSON.stringify(file));
  };
  const rename = (id: string) => {
    const spec = data.spec as SpecDoc;
    data.spec = { ...spec, requirements: spec.requirements.map((r) => (r.id === id ? { ...r, result: `${r.result} (đổi)` } : r)) };
  };
  return { run, rename, makeOld };
}

const designed = (calls: Awaited<ReturnType<Awaited<ReturnType<typeof world>>['run']>>) => calls.filter((c) => c.version === DESIGN_PROMPTS.api || c.version === DESIGN_PROMPTS.ui);

describe('Thiết kế chạy lại qua Agent tổng (L-73)', () => {
  it('lấy được bản đặc tả cũ: đổi một requirement thì chỉ module đó thiết kế lại, phần dính tới được kiểm', async () => {
    const w = await world();
    const first = designed(await w.run());
    w.rename('R13');
    const again = await w.run();
    const redone = designed(again);
    expect(redone.length).toBeGreaterThan(0);
    expect(redone.length).toBeLessThan(first.length / 2);
    expect(new Set(redone.map((c) => c.data.module!.id)).size).toBe(1);
    expect(again.filter((c) => c.version === DESIGN_PROMPTS.core)).toHaveLength(0);
    expect(again.find((c) => c.version === DESIGN_PROMPTS.impact)!.data.thayDoi!.map((c) => c.ma)).toContain('R13');
  });

  it('dự án thiết kế bằng bản cũ (chưa có parts) cũng không làm lại toàn bộ, và lần sau vẫn giữ', async () => {
    const w = await world();
    const first = designed(await w.run());
    w.makeOld();
    w.rename('R13');
    const again = await w.run();
    expect(designed(again).length).toBeLessThan(first.length / 2);
    expect(again.filter((c) => c.version === DESIGN_PROMPTS.core)).toHaveLength(0);
    w.rename('R13');
    expect(designed(await w.run()).length).toBeLessThan(first.length / 2);
  });

  it('kẹt cùng một lỗi (stuck): bỏ phần giữ lại, thiết kế lại hết như trước đây (L-74)', async () => {
    const s = await crFixture();
    const bundle = (await designTask(s.input).run(s.ctxWith(s.inputs).ctx)) as Record<string, unknown>;
    const again = s.ctxWith(s.inputs);
    await designTask(s.input).run({ ...again.ctx, previous: { data: bundle, inputs: s.inputs, changed: ['spec'] } });
    expect(again.seen).toHaveLength(0);
    const stuck = s.ctxWith(s.inputs);
    await designTask(s.input).run({ ...stuck.ctx, stuck: true, previous: { data: bundle, inputs: s.inputs, changed: ['spec'] } });
    expect(stuck.seen.length).toBeGreaterThan(10);
  });

  it('báo trước khi nào phải thiết kế lại toàn bộ (R9)', async () => {
    const s = await crFixture();
    const task = designTask(s.input);
    const bundle = await task.run(s.ctxWith(s.inputs).ctx);
    const prev = { data: bundle, inputs: s.inputs, changed: [] };
    expect(task.redo!(s.inputs, prev)).toBeNull();
    const roles = { ...(s.inputs.domain as { roles: { name: string }[] }) };
    const changed = { ...s.inputs, proposal: { ...(s.inputs.proposal as object), name: 'khác' }, domain: { ...roles, roles: roles.roles.map((r, i) => (i ? r : { ...r, name: 'Đổi tên' })) } };
    expect(task.redo!(changed, prev)).toMatch(/thiết kế lại toàn bộ/);
  });
});

import { z } from 'zod';
import { sha256 } from '../util';
import type { AgentContext, TeamTask } from './types';

/**
 * Bộ Agent giả: đủ luồng phân tích → kiến trúc và giao diện → dựng khung (→ build), không gọi AI, không tốn token.
 * Kịch bản cố định để thấy cơ chế: Phản biện mở 1 phiếu cho Spec ở vòng đầu (sửa tại nguồn);
 * design-menu trả sai schema ở lần thử đầu (làm lại theo nấc).
 */
export interface DemoOptions {
  /** Thời gian giả lập mỗi Agent làm việc (ms). */
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const MODULES = ['orders', 'menu', 'users'] as const;

const Spec = z.object({ requirements: z.array(z.string()), revised: z.boolean() });
const Domain = z.object({ entities: z.array(z.string()), roles: z.array(z.string()) });
const Acceptance = z.object({ scenarios: z.number().int() });
const Review = z.object({ score: z.number(), tickets: z.number().int() });
const Architecture = z.object({ pattern: z.string(), modules: z.array(z.string()), contractHash: z.string() });
const Ui = z.object({ style: z.string(), pages: z.number().int() });
const ModulePlan = z.object({ module: z.string(), endpoints: z.array(z.string()) });
const Scaffold = z.object({ files: z.number().int() });
const G3 = z.object({ passed: z.boolean(), failed: z.array(z.string()) });
const Build = z.object({ ok: z.boolean() });

export function demoTasks(opts: DemoOptions = {}): TeamTask[] {
  const delayMs = opts.delayMs ?? 400;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const work = async () => {
    if (delayMs > 0) await sleep(delayMs);
  };
  const task = <T>(t: Omit<TeamTask<T>, 'run'> & { run: (ctx: AgentContext) => T | Promise<T> }): TeamTask => ({
    ...t,
    run: async (ctx) => {
      await work();
      return t.run(ctx);
    },
  }) as TeamTask;

  const designs = MODULES.map((m) =>
    task({
      id: `design-${m}`,
      agent: 'design',
      step: 'design',
      inputs: ['architecture'],
      output: { kind: `module:${m}`, path: `modules/${m}/plan.json`, schema: ModulePlan },
      gateId: 'G2',
      gate: (d) => (d.endpoints.every((e) => e.startsWith(`/api/${m}`)) ? [] : [`Module ${m} dùng tiền tố API ngoài vùng sở hữu`]),
      run: (ctx) => {
        // Kịch bản làm lại: lần thử đầu của module menu thiếu endpoints (sai schema).
        if (m === 'menu' && ctx.attempt === 1) return { module: m } as unknown as z.infer<typeof ModulePlan>;
        return { module: m, endpoints: [`/api/${m}`, `/api/${m}/:id`] };
      },
    }),
  );

  return [
    task({
      id: 'spec',
      agent: 'spec',
      step: 'analyze',
      inputs: [],
      output: { kind: 'spec', path: 'spec/spec.json', schema: Spec },
      run: (ctx) => ({ requirements: ['R01 Đặt món', 'R07 Hủy đơn', 'R12 Pha chế'], revised: ctx.feedback.length > 0 }),
    }),
    task({
      id: 'domain',
      agent: 'domain',
      step: 'analyze',
      inputs: ['spec'],
      output: { kind: 'domain', path: 'spec/domain.json', schema: Domain },
      run: () => ({ entities: ['ENT-ORDER', 'ENT-DISH', 'ENT-USER'], roles: ['ROLE-CUSTOMER', 'ROLE-STAFF'] }),
    }),
    task({
      id: 'accept',
      agent: 'accept',
      step: 'analyze',
      inputs: ['spec', 'domain'],
      output: { kind: 'acceptance', path: 'spec/acceptance.json', schema: Acceptance },
      run: (ctx) => ({ scenarios: (ctx.inputs.spec as z.infer<typeof Spec>).requirements.length * 3 }),
    }),
    task({
      id: 'critic',
      agent: 'critic',
      step: 'analyze',
      inputs: ['spec', 'domain', 'acceptance'],
      output: { kind: 'review', path: 'spec/review.json', schema: Review },
      gateId: 'G1',
      gate: (d) => (d.score >= 85 ? [] : [`Điểm chất lượng ${d.score} dưới ngưỡng 85`]),
      run: (ctx) => {
        // Kịch bản sửa tại nguồn: vòng đầu Phản biện thấy mâu thuẫn trong requirements của Spec.
        if (!(ctx.inputs.spec as z.infer<typeof Spec>).revised) {
          ctx.openTicket({ artifact: 'spec', severity: 'major', title: 'R07 mâu thuẫn R12', detail: 'R07 cho hủy đơn khi đã pha, R12 không cho' });
          return { score: 88, tickets: 1 };
        }
        return { score: 94, tickets: 0 };
      },
    }),
    task({
      id: 'arch',
      agent: 'arch',
      step: 'design',
      inputs: ['spec', 'domain', 'review'],
      output: { kind: 'architecture', path: 'design/architecture.json', schema: Architecture },
      gateId: 'G2a',
      gate: (d) => (d.modules.length ? [] : ['Chưa chia module']),
      run: (ctx) => ({ pattern: 'modular-monolith', modules: [...MODULES], contractHash: sha256(JSON.stringify(ctx.inputs.domain)) }),
    }),
    task({
      id: 'ux',
      agent: 'ux',
      step: 'design',
      inputs: ['acceptance', 'review'],
      output: { kind: 'ui', path: 'design/ui/ui.json', schema: Ui },
      run: () => ({ style: 'Ấm, tối giản', pages: 8 }),
    }),
    ...designs,
    task({
      id: 'scaffold',
      agent: 'scaffold',
      step: 'scaffold',
      inputs: [...MODULES.map((m) => `module:${m}`), 'ui'],
      output: { kind: 'scaffold', path: 'design/scaffold.json', schema: Scaffold },
      run: () => ({ files: 64 }),
    }),
    task({
      id: 'validator',
      agent: 'validator',
      step: 'scaffold',
      inputs: ['scaffold'],
      output: { kind: 'g3', path: 'design/g3-report.json', schema: G3 },
      gateId: 'G3',
      gate: (d) => (d.passed ? [] : d.failed),
      run: () => ({ passed: true, failed: [] }),
    }),
    task({
      id: 'build',
      agent: 'build',
      step: 'build',
      inputs: ['g3'],
      output: { kind: 'build', path: 'design/build.json', schema: Build },
      run: () => ({ ok: true }),
    }),
  ];
}

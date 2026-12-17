import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { G3Report, type BuildPartResult, type BuildRequest, type TeamEvent } from '@aipco/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BuildPart } from '../../assemble/modules';
import { buildKit, type BuildRuntime } from '../agents/build-agent';
import { runTeam } from '../engine';
import { MemoryStore } from '../memory-store';
import { fakeAgent } from '../runtime/build-fakes';
import { fakeShell } from '../runtime/fake-shell';
import { cleanupTemp, tempRepo } from '../runtime/temp-repo';
import type { TeamTask } from '../types';
import { changeBuildPlan, changeBuildRuns } from './patch-build';
import { writeCrTasks } from './tasks-md';
import { changeTasks } from './plan';

vi.setConfig({ testTimeout: 180_000 });
afterEach(cleanupTemp);

const mod = (id: string, t: string): BuildPart => ({ key: `mod:${id}`, moduleId: id, taskIds: [t], dependsOn: [], zone: [`backend/src/modules/${id}/**`, `frontend/src/features/_${id}/**`], restricted: true });
const base = { foundation: { key: 'foundation', moduleId: 'auth', taskIds: ['T01', 'T02', 'T03'], dependsOn: [], zone: ['backend/src/modules/auth/**'], restricted: false } as BuildPart, modules: [mod('menu', 'T04'), mod('orders', 'T05')] };
const PLAN = { ...base, integration: { key: 'integration', moduleId: null, taskIds: ['T06'], dependsOn: ['menu', 'orders'], zone: [], restricted: false } as BuildPart };
// Bản sau CR: thêm module comments (mã T kế tiếp), tích hợp lùi một mã.
const PLAN2 = { ...base, modules: [...base.modules, mod('comments', 'T06')], integration: { ...PLAN.integration, taskIds: ['T07'], dependsOn: ['menu', 'orders', 'comments'] } };
const TASKS = (n: number) => Array.from({ length: n }, (_, i) => `- [ ] **T0${i + 1} – Việc ${i + 1}**\n  - Đạt khi: xong\n`).join('');
const HDSD = '# HDSD\n## Cài đặt\n## Tài khoản dùng thử\n## Chức năng\n## Câu hỏi thường gặp\n';
const g3Stub: TeamTask = { id: 'g3', agent: 'validator', step: 'scaffold', inputs: [], output: { kind: 'g3', path: 'design/g3.json', schema: G3Report }, run: async () => ({ status: 'passed', rounds: 0, steps: [], fixes: [], patchesApplied: [], designIssue: null }) };

/** Việc của từng mã task (thay theo kế hoạch đang chạy). */
const taskOf: Record<string, string> = {};
async function setup() {
  Object.assign(taskOf, { T04: 'menu', T05: 'orders', T06: 'integration' });
  const khung = await tempRepo({ '.gitignore': 'node_modules/\n', 'docs/TASKS.md': TASKS(6), 'DECISIONS.md': '## Giả định\n| ID | Task | Vấn đề | Quyết định | Căn cứ |\n|---|---|---|---|---|\n' });
  const prompts: string[] = [];
  const { agent } = fakeAgent([(cwd, o) => {
    prompts.push(o.prompt);
    const t = /(?:task|Tiếp tục) (T\d+)/.exec(o.prompt)?.[1] ?? '';
    const m = /module (\w+)/.exec(o.prompt)?.[1] ?? (taskOf[t] && taskOf[t] !== 'integration' ? taskOf[t] : null);
    if (taskOf[t] === 'integration' && !/module/.test(o.prompt)) {
      mkdirSync(join(cwd, 'docs'), { recursive: true });
      writeFileSync(join(cwd, 'docs', 'HDSD.md'), HDSD);
    } else if (m) {
      mkdirSync(join(cwd, 'backend/src/modules', m), { recursive: true });
      writeFileSync(join(cwd, 'backend/src/modules', m, `${Date.now()}-${Math.random()}.ts`), 'x\n');
    } else {
      mkdirSync(join(cwd, 'backend/src/common'), { recursive: true });
      writeFileSync(join(cwd, 'backend/src/common', `${Date.now()}-${Math.random()}.ts`), 'f\n');
    }
  }]);
  const rt: BuildRuntime = { shell: fakeShell(), codeAgent: agent, projectDir: join(khung, '..'), aipsoDir: join(khung, '..', '.aipso'), khungDir: khung, sys: { freeDiskGb: async () => 50, freeRamGb: async () => 8 }, prepare: async () => undefined };
  const request: BuildRequest = { mode: 'sequential', workers: 1, requestedAt: '2026-12-06T00:00:00.000Z', rescaffoldOk: false };
  return { khung, rt, request, prompts };
}

async function go(tasks: TeamTask[], store: MemoryStore, concurrency = 1) {
  const events: TeamEvent[] = [];
  const res = await runTeam({ runId: `r${Math.random()}`, tasks, store, clock: { now: () => Date.now(), sleep: async () => undefined }, untilStep: 'build', concurrency, onEvent: (e) => events.push(e) });
  const ids = (k: TeamEvent['kind']) => events.filter((e) => e.kind === k).map((e) => (e as { taskId: string }).taskId);
  return { res, started: ids("task.start"), skipped: ids("task.skip") };
}

describe('Build của yêu cầu bổ sung', () => {
  it('chỉ sửa trang của orders: chỉ phiên orders (câu lệnh CR) và tích hợp chạy; nền tảng, menu giữ; sau đó luồng chính bỏ qua hết', async () => {
    const s = await setup();
    const store = new MemoryStore();
    expect((await go([g3Stub, ...buildKit({ request: s.request, plan: PLAN, rt: s.rt, runMode: 'auto' }).tasks], store)).res.status).toBe('done');
    const prevByKind = new Map<string, unknown>();
    const prevById = new Map<string, BuildPartResult>();
    for (const [id, kind] of [['build-foundation', 'build:foundation'], ['build-module:menu', 'build:menu'], ['build-module:orders', 'build:orders']] as const) {
      const d = JSON.parse(store.files.get(`modules/${id === 'build-foundation' ? '_foundation' : id.split(':')[1]}/module.json`)!).data as BuildPartResult;
      prevByKind.set(kind, d);
      prevById.set(id, d);
    }
    s.prompts.length = 0;
    const changes = [{ id: 'CR-01', text: 'Nút đặt hàng to hơn', kind: 'ui' as const }];
    const kit = buildKit({ request: s.request, plan: PLAN, rt: s.rt, runMode: 'auto', changes });
    const { runs, items } = changeBuildPlan({ kit, cr: changes[0]!, affected: { modules: ['orders'], newModules: [], pages: ['/dat-hang'], sharedFiles: false }, moduleReqs: {}, uiParts: [{ page: '/dat-hang', parts: ['main-2'] }], conflicts: [], conflictDir: 'docs/build/CR-01/xung-dot', pageOwner: { '/dat-hang': 'orders' }, prev: prevById });
    expect(items).toEqual([{ code: 'CR01-orders', title: 'Module orders' }]);
    writeCrTasks(s.khung, changes[0]!, items);
    const cr = await go([g3Stub, ...changeTasks(kit.tasks, runs, prevByKind)], store);
    expect(cr.res.status).toBe('done');
    expect(s.prompts).toHaveLength(2);
    expect(s.prompts[0]).toContain('Yêu cầu bổ sung CR-01');
    expect(s.prompts[0]).toContain('module orders');
    expect(s.prompts[0]).toContain('chỉ sửa khối main-2');
    expect(s.prompts[1]).toContain('T06');
    const again = await go([g3Stub, ...buildKit({ request: s.request, plan: PLAN, rt: s.rt, runMode: 'auto', changes }).tasks], store);
    expect(again.started).toEqual([]);
    const tasksMd = readFileSync(join(s.khung, 'docs/TASKS.md'), 'utf8');
    expect(tasksMd.match(/- \[x\] \*\*T/g)).toHaveLength(6);
    expect(tasksMd).toContain('## Yêu cầu bổ sung CR-01');
    expect(tasksMd).toContain('- [x] **CR01-orders – Module orders**');
    expect(execFileSync('git', ['log', '--format=%s'], { cwd: s.khung, encoding: 'utf8' })).toContain('CR01-orders');
  });

  it('thêm module có bảng mới: phiên file chung chạy trước, module mới build như thường với mã kế tiếp; module cũ giữ', async () => {
    const s = await setup();
    const store = new MemoryStore();
    await go([g3Stub, ...buildKit({ request: s.request, plan: PLAN, rt: s.rt, runMode: 'auto' }).tasks], store);
    const prevByKind = new Map<string, unknown>();
    const prevById = new Map<string, BuildPartResult>();
    for (const [id, dir] of [['build-foundation', '_foundation'], ['build-module:menu', 'menu'], ['build-module:orders', 'orders']] as const) {
      const d = JSON.parse(store.files.get(`modules/${dir}/module.json`)!).data as BuildPartResult;
      prevByKind.set(id === 'build-foundation' ? 'build:foundation' : `build:${dir}`, d);
      prevById.set(id, d);
    }
    Object.assign(taskOf, { T06: 'comments', T07: 'integration' });
    writeFileSync(join(s.khung, 'docs/TASKS.md'), TASKS(7).replace(/- \[ \] \*\*T0([1-5])/g, '- [x] **T0$1'));
    s.prompts.length = 0;
    const changes = [{ id: 'CR-02', text: 'Thêm bình luận', kind: 'feature' as const }];
    const kit = buildKit({ request: s.request, plan: PLAN2, rt: s.rt, runMode: 'auto', changes });
    const runs = changeBuildRuns({ kit, cr: changes[0]!, affected: { modules: [], newModules: ['comments'], pages: ['/binh-luan'], sharedFiles: true }, moduleReqs: { comments: ['R42'] }, uiParts: [], conflicts: ['frontend/src/router.tsx'], conflictDir: 'docs/build/CR-02/xung-dot', pageOwner: { '/binh-luan': 'comments' }, prev: prevById });
    const cr = await go([g3Stub, ...changeTasks(kit.tasks, runs, prevByKind)], store);
    expect(cr.res.status).toBe('done');
    expect(s.prompts[0]).toContain('FILE DÙNG CHUNG');
    expect(s.prompts[0]).toContain('cr_02');
    expect(s.prompts[0]).toContain('frontend/src/router.tsx');
    expect(s.prompts[1]).toContain('T06');
    expect(s.prompts[1]).not.toContain('Yêu cầu bổ sung');
    expect(s.prompts.some((p) => p.includes('module menu') || p.includes('module orders'))).toBe(false);
  });

  it('song song (A4): CR đụng menu và orders thì hai phiên chạy trong worktree, ghép vào nhánh chính; tích hợp sau cùng', async () => {
    const s = await setup();
    const par: BuildRequest = { ...s.request, mode: 'parallel', workers: 2 };
    const store = new MemoryStore();
    expect((await go([g3Stub, ...buildKit({ request: par, plan: PLAN, rt: s.rt, runMode: 'auto' }).tasks], store, 2)).res.status).toBe('done');
    const prevByKind = new Map<string, unknown>();
    const prevById = new Map<string, BuildPartResult>();
    for (const [id, dir] of [['build-foundation', '_foundation'], ['build-module:menu', 'menu'], ['build-module:orders', 'orders']] as const) {
      const d = JSON.parse(store.files.get(`modules/${dir}/module.json`)!).data as BuildPartResult;
      prevByKind.set(id === 'build-foundation' ? 'build:foundation' : `build:${dir}`, d);
      prevById.set(id, d);
    }
    s.prompts.length = 0;
    const changes = [{ id: 'CR-03', text: 'Đổi giá và trạng thái đơn', kind: 'feature' as const }];
    const kit = buildKit({ request: par, plan: PLAN, rt: s.rt, runMode: 'auto', changes });
    const runs = changeBuildRuns({ kit, cr: changes[0]!, affected: { modules: ['menu', 'orders'], newModules: [], pages: [], sharedFiles: false }, moduleReqs: { menu: ['R02'], orders: ['R07'] }, uiParts: [], conflicts: [], conflictDir: 'docs/build/CR-03/xung-dot', pageOwner: {}, prev: prevById });
    const cr = await go([g3Stub, ...changeTasks(kit.tasks, runs, prevByKind)], store, 2);
    expect(cr.res.status).toBe('done');
    expect(s.prompts.filter((p) => p.includes('Yêu cầu bổ sung CR-03')).map((p) => /module (\w+)/.exec(p)?.[1]).sort()).toEqual(['menu', 'orders']);
    const merges = execFileSync('git', ['log', '--merges', '--format=%s'], { cwd: s.khung, encoding: 'utf8' }).split('\n').filter(Boolean);
    expect(merges.filter((m) => /menu|orders/.test(m)).length).toBeGreaterThanOrEqual(4);
    expect(cr.started.at(-1)).toBe('build-integration');
  });
});

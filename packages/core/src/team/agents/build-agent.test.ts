import { RateLimitError } from '../types';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { G3Report, TestFiles, type BuildRequest, type TeamEvent } from '@aipco/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BuildPart } from '../../assemble/modules';
import { runTeam } from '../engine';
import { MemoryStore } from '../memory-store';
import { validatePlan } from '../plan';
import { fakeAgent } from '../runtime/build-fakes';
import { fakeShell } from '../runtime/fake-shell';
import { gitAt } from '../runtime/git';
import { cleanupTemp, tempDir, tempRepo } from '../runtime/temp-repo';
import { AwaitUserError, EnvBlockedError, type TeamTask } from '../types';
import { buildTeamTasks, type BuildRuntime } from './build-agent';
import { lit } from '../../tests/compiler';

vi.setConfig({ testTimeout: 180_000 });
afterEach(cleanupTemp);

const mod = (id: string, t: string, deps: string[] = []): BuildPart => ({ key: `mod:${id}`, moduleId: id, taskIds: [t], dependsOn: deps, zone: [`backend/src/modules/${id}/**`], restricted: true });
const PLAN = {
  foundation: { key: 'foundation', moduleId: 'auth', taskIds: ['T01', 'T02', 'T03'], dependsOn: [], zone: ['backend/src/modules/auth/**'], restricted: false } as BuildPart,
  modules: [mod('menu', 'T04'), mod('orders', 'T05', ['menu']), mod('reports', 'T06')],
  integration: { key: 'integration', moduleId: null, taskIds: ['T07'], dependsOn: ['menu', 'orders', 'reports'], zone: [], restricted: false } as BuildPart,
};
const TASKS = ['T01 – Cài', 'T02 – Dữ liệu', 'T03 – Đăng nhập', 'T04 – Module menu', 'T05 – Module orders', 'T06 – Module reports', 'T07 – Tích hợp'].map((x) => `- [ ] **${x}**\n  - Đạt khi: ${x}\n`).join('');
const HDSD = '# HDSD\n## Cài đặt\n## Tài khoản dùng thử\n## Chức năng\n## Câu hỏi thường gặp\n';
const TASK_OF: Record<string, string> = { T04: 'menu', T05: 'orders', T06: 'reports' };

/** Việc G3 giả: khung đã qua G3. */
const g3Stub: TeamTask = {
  id: 'g3', agent: 'validator', step: 'scaffold', inputs: [],
  output: { kind: 'g3', path: 'design/g3.json', schema: G3Report },
  run: async () => ({ status: 'passed', rounds: 0, steps: [], fixes: [], patchesApplied: [], designIssue: null }),
};

async function setup(mode: BuildRequest['mode'], onCall?: (task: string) => void) {
  const khung = await tempRepo({ '.gitignore': 'node_modules/\n', 'docs/TASKS.md': TASKS, 'DECISIONS.md': '## Giả định\n| ID | Task | Vấn đề | Quyết định | Căn cứ |\n|---|---|---|---|---|\n', 'a.txt': 'a\n' });
  const project = join(khung, '..');
  const aipso = join(project, '.aipso');
  const { agent, calls } = fakeAgent([(cwd, o) => {
    const t = /(?:task|Tiếp tục) (T\d+)/.exec(o.prompt)?.[1] ?? '';
    onCall?.(t);
    if (t === 'T07') {
      mkdirSync(join(cwd, 'docs'), { recursive: true });
      writeFileSync(join(cwd, 'docs', 'HDSD.md'), HDSD);
    } else if (TASK_OF[t]) {
      mkdirSync(join(cwd, 'backend/src/modules', TASK_OF[t]!), { recursive: true });
      writeFileSync(join(cwd, 'backend/src/modules', TASK_OF[t]!, `${Date.now()}-${Math.random()}.ts`), 'x\n');
    } else {
      mkdirSync(join(cwd, 'backend/src/common'), { recursive: true });
      writeFileSync(join(cwd, 'backend/src/common', `${Date.now()}.ts`), 'f\n');
    }
  }]);
  const rt: BuildRuntime = {
    shell: fakeShell(), codeAgent: agent, projectDir: project, aipsoDir: aipso, khungDir: khung,
    sys: { freeDiskGb: async () => 50, freeRamGb: async () => 8 },
    prepare: async () => undefined,
  };
  const request: BuildRequest = { mode, workers: 2, requestedAt: '2026-12-06T00:00:00.000Z', rescaffoldOk: false };
  const tasks = (extra: { verify?: boolean } = {}) => [g3Stub, ...buildTeamTasks({ request, plan: PLAN, rt, runMode: 'review', ...extra })];
  return { khung, rt, calls, tasks, git: gitAt(khung) };
}

async function go(tasks: TeamTask[], store: MemoryStore, control = { paused: false }, concurrency = 1) {
  const events: TeamEvent[] = [];
  const res = await runTeam({ runId: 'r', tasks, store, clock: { now: () => Date.now(), sleep: async () => undefined }, untilStep: 'build', concurrency, control, onEvent: (e) => events.push(e) });
  const ids = (k: TeamEvent['kind']) => events.filter((e) => e.kind === k).map((e) => (e as { taskId: string }).taskId);
  return { res, events, started: ids('task.start'), skipped: ids('task.skip') };
}

/** Trình duyệt giả cho bước so mockup: mở đâu đứng đó, tiêu đề đúng tên dự án của khung. */
const site = (khung: string) => async () => {
  let at = '/';
  const name = () => {
    try {
      return (JSON.parse(readFileSync(join(khung, 'blueprint.json'), 'utf8')) as { project?: { name?: string } }).project?.name ?? '';
    } catch {
      return '';
    }
  };
  return { goto: async (url: string) => { at = new URL(url).pathname; }, login: async () => true, path: async () => at, title: async () => name(), links: async () => [], shot: async (file: string) => { writeFileSync(file, 'WEB'); }, close: async () => {} };
};

describe('Build Agent trong Agent tổng', () => {
  it('kế hoạch hợp lệ; lần lượt là chuỗi thẳng; song song theo phụ thuộc module', async () => {
    const seq = (await setup('sequential')).tasks();
    expect(() => validatePlan(seq)).not.toThrow();
    const by = (ts: TeamTask[], id: string) => ts.find((t) => t.id === id)!;
    // Dựng lại khung → G3 chạy lại → nền tảng (và mọi phần sau) build lại, kể cả khi kết quả chuẩn bị y hệt.
    expect(by(seq, 'build-foundation').inputs).toEqual(['buildPreflight', 'g3']);
    expect(by(seq, 'build-module:menu').inputs).toEqual(['build:foundation']);
    expect(by(seq, 'build-module:orders').inputs).toEqual(['build:menu']);
    expect(by(seq, 'build-module:reports').inputs).toEqual(['build:orders']);
    expect(by(seq, 'build-integration').inputs).toEqual(['build:reports']);
    const par = (await setup('parallel')).tasks();
    expect(() => validatePlan(par)).not.toThrow();
    expect(by(par, 'build-module:reports').inputs).toEqual(['build:foundation']);
    expect(by(par, 'build-module:orders').inputs).toEqual(['build:foundation', 'build:menu']);
    expect(by(par, 'build-integration').inputs).toEqual(['build:menu', 'build:orders', 'build:reports']);
    for (const t of par.filter((x) => x.id.startsWith('build'))) expect(t.step).toBe('build');
  });

  it('bước kiểm trước khi build ghi gói ngữ cảnh từng phần vào khung (đã commit); phiên build trỏ tới đúng gói của mình', async () => {
    const s = await setup('sequential');
    const r = await go(s.tasks(), new MemoryStore());
    expect(r.res.status).toBe('done');
    for (const f of ['_foundation', 'menu', 'orders', 'reports', '_integration']) expect(readFileSync(join(s.khung, `docs/build/${f}.md`), 'utf8')).toContain('# Ngữ cảnh build:');
    expect((await s.git.raw(['log', '--format=%s', '--', 'docs/build/menu.md'])).trim()).toBe('chore: khung trước khi build');
    const menuCall = s.calls.find((c) => c.prompt.includes('T04'))!;
    expect(menuCall.prompt).toContain('Đọc `docs/build/menu.md` trước');
    expect(menuCall.appendSystemPrompt).toContain('Build Agent của AIPSO');
  });

  it('lần lượt: tạm dừng sau module thứ 2 → chạy tiếp bỏ qua phần đã xong; git reset mất commit → build lại module đó', async () => {
    const control = { paused: false };
    const s = await setup('sequential', (t) => {
      if (t === 'T05') control.paused = true;
    });
    const store = new MemoryStore();
    const first = await go(s.tasks(), store, control);
    expect(first.res.status).toBe('paused');
    expect(first.started).toEqual(['g3', 'build-preflight', 'build-foundation', 'build-module:menu', 'build-module:orders']);

    control.paused = false;
    const second = await go(s.tasks(), store, control);
    expect(second.res.status).toBe('done');
    expect(second.skipped).toEqual(expect.arrayContaining(['build-foundation', 'build-module:menu', 'build-module:orders']));
    expect(second.started).toEqual(['build-module:reports', 'build-integration']);
    const tasksMd = readFileSync(join(s.khung, 'docs/TASKS.md'), 'utf8');
    expect(tasksMd.match(/- \[x\]/g)).toHaveLength(7);
    const subjects = (await s.git.raw(['log', '--format=%s'])).split('\n');
    expect(subjects.filter((x) => /^feat\(/.test(x))).toHaveLength(5);

    // Người dùng reset về trước commit của module orders: chạy lại build lại orders (và phần sau).
    const ordersCommit = (await s.git.raw(['log', '--format=%H', '--grep=T05'])).trim().split('\n')[0]!;
    await s.git.resetHard(`${ordersCommit}~1`);
    const third = await go(s.tasks(), store, control);
    expect(third.started).toContain('build-module:orders');
    expect(third.skipped).toContain('build-module:menu');
  });

  it('song song 2 worker: mọi module ghép vào nhánh chính, tích hợp chạy sau cùng', async () => {
    const s = await setup('parallel');
    const r = await go(s.tasks(), new MemoryStore(), { paused: false }, 2);
    expect(r.res.status).toBe('done');
    const merges = (await s.git.raw(['log', '--merges', '--format=%s'])).split('\n').filter(Boolean);
    expect(merges.sort()).toEqual(['merge: module menu (T04)', 'merge: module orders (T05)', 'merge: module reports (T06)']);
    expect(r.started.at(-1)).toBe('build-integration');
    expect(readFileSync(join(s.khung, 'docs/TASKS.md'), 'utf8').match(/- \[x\]/g)).toHaveLength(7);
  });

  it('preflight: đo ổ chứa khung (L-27); ổ đó < 3 GB thì dừng "Máy chưa sẵn sàng", không phải chờ duyệt', async () => {
    const s = await setup('sequential');
    const asked: string[] = [];
    s.rt.sys = { freeDiskGb: async (dir: string) => { asked.push(dir); return 1; }, freeRamGb: async () => 8 };
    const pre = s.tasks().find((t) => t.id === 'build-preflight')!;
    // Build chờ "Duyệt giao diện" (S2-80: khung không chờ nữa); dự án cũ giữ kết quả nhờ compat.
    expect(pre.optionalInputs).toEqual(['uiFinal', 'testFiles']);
    expect(pre.compat).toEqual({ added: ['uiFinal', 'testFiles'] });
    const err = await pre.run({ inputs: { g3: { status: 'passed' } }, runId: 'r', progress: () => undefined } as never).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(EnvBlockedError);
    expect(err).not.toBeInstanceOf(AwaitUserError);
    expect(asked).toEqual([s.khung]);
  });

  it('preflight: giao diện M11 đổi font thì AIPSO tự cài (Build bị cấm npm install) rồi commit; cài lỗi thì báo máy chưa sẵn sàng (S2-81)', async () => {
    const { assembleBlueprint, ecommerceFixture } = await import('@aipco/blueprint');
    const { generatePackage } = await import('../../generate');
    const gen = generatePackage(assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' }));
    const prep = async (fail: boolean) => {
      const s = await setup('sequential');
      for (const f of ['blueprint.json', 'docs/DESIGN.md', 'frontend/src/styles/index.css', 'frontend/src/styles/fonts.ts', 'frontend/package.json']) {
        mkdirSync(join(s.khung, f, '..'), { recursive: true });
        writeFileSync(join(s.khung, f), gen.files.get(f)!);
      }
      await s.git.commitAll('khung');
      const ui = join(s.rt.aipsoDir, 'design', 'ui');
      mkdirSync(ui, { recursive: true });
      const meta = { kind: 'x', owner: 'ux', schemaVersion: 1, inputs: {}, hash: 'x', runId: 'r', producedAt: '2026-12-18T00:00:00.000Z' };
      const direction = { id: 'framed', name: 'Framed', idea: 'x', seed: 1, kind: 'page', tokens: { colors: { accent: '#1b6c80' }, font: 'Lora', radius: 8, gap: 12 } };
      writeFileSync(join(ui, 'ui.json'), JSON.stringify({ meta, data: { directions: [direction], recommended: 'framed', reason: 'r', pages: [], chosen: 'framed' } }));
      writeFileSync(join(ui, 'final.json'), JSON.stringify({ meta, data: { by: 'user', uiHash: 'h' } }));
      const shell = fakeShell(fail ? { results: { 'npm install --prefer-offline --no-audit --no-fund': { code: 1, tail: 'ENOTFOUND registry.npmjs.org' } } } : {});
      s.rt.shell = shell;
      const pre = s.tasks().find((t) => t.id === 'build-preflight')!;
      const out = await pre.run({ inputs: { g3: { status: 'passed' } }, runId: 'r', progress: () => undefined } as never).catch((e: unknown) => e);
      return { s, shell, out };
    };
    const ok = await prep(false);
    // Không có mockup nào: không tải ảnh, không gọi mạng.
    expect(existsSync(join(ok.s.khung, 'frontend/public/images'))).toBe(false);
    expect(ok.shell.calls).toContain('npm install --prefer-offline --no-audit --no-fund');
    expect(JSON.parse(readFileSync(join(ok.s.khung, 'frontend/package.json'), 'utf8')).dependencies['@fontsource/lora']).toBe('5.3.1');
    expect(await ok.s.git.dirty()).toBe(false);
    const bad = await prep(true);
    expect(bad.out).toBeInstanceOf(EnvBlockedError);
    expect(String((bad.out as Error).message)).toMatch(/font/);
  });

  it('preflight: ảnh của trang mẫu đã duyệt tải về frontend/public/images và vào commit khung (S2-81)', async () => {
    const s = await setup('sequential');
    const ui = join(s.rt.aipsoDir, 'design', 'ui');
    mkdirSync(join(ui, 'mockups', 'framed'), { recursive: true });
    writeFileSync(join(ui, 'mockups', 'framed', 'menu.html'), '<img src="https://picsum.photos/id/42/600/400" alt="Cà phê">');
    const meta = { kind: 'x', owner: 'ux', schemaVersion: 1, inputs: {}, hash: 'x', runId: 'r', producedAt: '2026-12-18T00:00:00.000Z' };
    writeFileSync(join(ui, 'ui.json'), JSON.stringify({ meta, data: { directions: [], recommended: 'framed', reason: 'r', pages: [{ id: 'menu', name: 'Menu', direction: 'framed', html: 'mockups/framed/menu.html' }], chosen: 'framed' } }));
    writeFileSync(join(ui, 'final.json'), JSON.stringify({ meta, data: { by: 'user', uiHash: 'h' } }));
    s.rt.fetchImage = async () => Buffer.from('JPG');
    const notes: string[] = [];
    const pre = s.tasks().find((t) => t.id === 'build-preflight')!;
    await pre.run({ inputs: { g3: { status: 'passed' } }, runId: 'r', progress: (n: string) => notes.push(n) } as never);
    expect(readFileSync(join(s.khung, 'frontend/public/images/p42-600x400.jpg'), 'utf8')).toBe('JPG');
    expect(notes.join()).toMatch(/tải 1 ảnh/);
    expect(await s.git.dirty()).toBe(false);
  });

  it('preflight: khung chưa là repo git thì git init + commit khung', async () => {
    const s = await setup('sequential');
    const plain = join(tempDir(), 'khung');
    mkdirSync(plain);
    writeFileSync(join(plain, 'a.txt'), 'a\n');
    const pre = buildTeamTasks({ request: { mode: 'sequential', workers: 1, requestedAt: '2026-12-06T00:00:00.000Z', rescaffoldOk: false }, plan: PLAN, rt: { ...s.rt, khungDir: plain }, runMode: 'review' })[0]!;
    const r = (await pre.run({ inputs: { g3: { status: 'passed' } }, runId: 'r', progress: () => undefined } as never)) as { gitInitialized: boolean };
    expect(r.gitInitialized).toBe(true);
    expect(await gitAt(plain).dirty()).toBe(false);
  });
});

describe('chặn dựng lại khung khi đã build (spec mục 7.2)', () => {
  it('đã build mà chưa xác nhận: dừng hỏi ở M4, không ghi khung; đã xác nhận thì chạy', async () => {
    const { scaffoldTask } = await import('./build');
    let wrote = 0;
    const writer = { write: async () => { wrote++; return { written: 0, skipped: [] }; } };
    const input = { topic: { name: 'Cà Phê Mộc' } } as never;
    const blocked = scaffoldTask(input, writer, undefined, { buildStarted: true, rescaffoldOk: false });
    await expect(blocked.run({ inputs: {} } as never)).rejects.toBeInstanceOf(AwaitUserError);
    expect(wrote).toBe(0);
    const ok = scaffoldTask(input, writer, undefined, { buildStarted: true, rescaffoldOk: true });
    await expect(ok.run({ inputs: {} } as never)).rejects.not.toBeInstanceOf(AwaitUserError);
  });
});

describe('hồ sơ Build Agent', () => {
  it('việc build thật khớp hồ sơ (đọc, ghi)', async () => {
    const { checkProfiles } = await import('../describe');
    const s = await setup('parallel');
    expect(checkProfiles(s.tasks().filter((t) => t.agent === 'build'))).toEqual([]);
  });
});

describe('sửa theo review: quyền và .aipso trong khung', () => {
  it('C3: không cho npm ci, uninstall, update, prune (worktree nối node_modules của nhánh chính)', async () => {
    const { buildPermissions } = await import('./build-agent');
    const s = await setup('parallel');
    writeFileSync(join(s.khung, '.claude-settings-tam'), '');
    mkdirSync(join(s.khung, '.claude'), { recursive: true });
    writeFileSync(join(s.khung, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['Bash(npm ci:*)', 'Bash(npm run:*)'], deny: [] } }));
    const p = buildPermissions(s.khung, 'parallel', PLAN.modules[0]!);
    expect(p.allow).not.toContain('Bash(npm ci:*)');
    for (const d of ['Bash(npm ci:*)', 'Bash(npm uninstall:*)', 'Bash(npm update:*)', 'Bash(npm prune:*)', 'Bash(npm run db:reset:*)']) expect(p.deny).toContain(d);
  });

  it('S2-91: mọi phần build (kể cả tích hợp được sửa docs/) bị chặn sửa báo cáo dự án và docs/input/', async () => {
    const { buildPermissions } = await import('./build-agent');
    const s = await setup('sequential');
    for (const part of [PLAN.foundation, PLAN.modules[0]!, PLAN.integration]) {
      const p = buildPermissions(s.khung, 'sequential', part);
      expect(p.deny).toContain('Edit(docs/BAO-CAO-DU-AN.md)');
      expect(p.deny).toContain('Edit(docs/input/**)');
    }
  });

  it('C2: khung nằm ngay thư mục dự án: chuẩn bị loại .aipso/ khỏi git của khung trước khi commit', async () => {
    const s = await setup('sequential');
    mkdirSync(join(s.khung, '.aipso', 'input'), { recursive: true });
    writeFileSync(join(s.khung, '.aipso', 'input', 'topic.json'), '{}');
    const pre = buildTeamTasks({ request: { mode: 'sequential', workers: 1, requestedAt: '2026-12-06T00:00:00.000Z', rescaffoldOk: false }, plan: PLAN, rt: { ...s.rt, projectDir: s.khung, aipsoDir: join(s.khung, '.aipso') }, runMode: 'review' })[0]!;
    await pre.run({ inputs: { g3: { status: 'passed' } }, runId: 'r', progress: () => undefined } as never);
    expect(readFileSync(join(s.khung, '.git', 'info', 'exclude'), 'utf8')).toMatch(/^\/\.aipso\/$/m);
    expect((await s.git.raw(['ls-files', '.aipso'])).trim()).toBe('');
  });
});

describe('lỗi nhỏ sau review', () => {
  it('song song cấm docker (DB dùng chung giữa các worker)', async () => {
    const { buildPermissions } = await import('./build-agent');
    const s = await setup('parallel');
    const p = buildPermissions(s.khung, 'parallel', PLAN.modules[0]!);
    expect(p.deny).toEqual(expect.arrayContaining(['Bash(docker:*)', 'Bash(docker compose:*)']));
  });

  it('lần lượt: lần ghép dở trên nhánh chính (từ lần chạy song song trước) được hủy trước khi build, không bị commit lẫn', async () => {
    const s = await setup('sequential');
    const base = await s.git.head();
    const wt = join(tempDir(), 'tam');
    await s.git.worktreeAdd(wt, 'tam', base);
    writeFileSync(join(wt, 'la.txt'), 'lạ\n');
    await gitAt(wt).commitAll('feat: lạ');
    await s.git.raw(['merge', '--no-ff', '--no-commit', 'tam']);
    const r = await go(s.tasks(), new MemoryStore());
    expect(r.res.status).toBe('done');
    expect(await s.git.mergeInProgress()).toBe(false);
    expect((await s.git.raw(['log', '--merges', '--format=%s'])).trim()).toBe('');
  });
});

describe('so web với mockup sau build (S2-81)', () => {
  const meta = { kind: 'x', owner: 'ux', schemaVersion: 1, inputs: {}, hash: 'x', runId: 'r', producedAt: '2026-12-18T00:00:00.000Z' };
  function mockups(aipso: string) {
    const ui = join(aipso, 'design', 'ui');
    mkdirSync(join(ui, 'mockups', 'a'), { recursive: true });
    mkdirSync(join(ui, 'work', 'a', 'menu'), { recursive: true });
    writeFileSync(join(ui, 'mockups', 'a', 'menu.html'), '<html></html>');
    for (const f of ['desktop-fold.jpg', 'mobile-fold.jpg']) writeFileSync(join(ui, 'work', 'a', 'menu', f), 'MOCK');
    const check = { shots: [{ w: 1440, path: 'work/a/menu/desktop-fold.jpg' }, { w: 390, path: 'work/a/menu/mobile-fold.jpg' }], fails: [], warns: [], primaryAboveFold: true, consoleErrors: [] };
    writeFileSync(join(ui, 'ui.json'), JSON.stringify({ meta, data: { chosen: 'a', directions: [], pages: [{ id: 'menu', name: 'Menu', direction: 'a', html: 'mockups/a/menu.html', check }] } }));
    writeFileSync(join(ui, 'brief.json'), JSON.stringify({ meta, data: { pages: [{ id: 'menu', name: 'Menu', requirements: ['R01'], route: '/menu' }], routes: [{ route: '/menu', name: 'Menu', auth: 'public' }] } }));
    writeFileSync(join(ui, 'final.json'), JSON.stringify({ meta, data: { by: 'user', uiHash: 'h' } }));
  }
  const request = (compareUi?: boolean): BuildRequest => ({ mode: 'sequential', workers: 1, requestedAt: '2026-12-18T00:00:00.000Z', rescaffoldOk: false, ...(compareUi === undefined ? {} : { compareUi }) });

  it('bật ở M1 (build.json có compareUi) thì có việc build-visual sau tích hợp; build.json cũ (không có trường) thì không', async () => {
    const s = await setup('sequential');
    const on = buildTeamTasks({ request: request(true), plan: PLAN, rt: { ...s.rt, visual: { open: site(s.khung) } }, runMode: 'review' });
    expect(on.at(-1)).toMatchObject({ id: 'build-visual', inputs: ['build:integration'] });
    expect(() => validatePlan([g3Stub, ...on])).not.toThrow();
    expect(buildTeamTasks({ request: request(), plan: PLAN, rt: { ...s.rt, visual: { open: site(s.khung) } }, runMode: 'review' }).map((t) => t.id)).not.toContain('build-visual');
    // Máy không có Edge/Chrome (không có bộ chụp): bỏ bước so.
    expect(buildTeamTasks({ request: request(true), plan: PLAN, rt: s.rt, runMode: 'review' }).map((t) => t.id)).not.toContain('build-visual');
  });

  it('trang lệch mockup nặng: AI chấm trên 4 ảnh, Build mở một phiên sửa giao diện (giữ testid, route) có G4 và commit', async () => {
    const s = await setup('sequential');
    mockups(s.rt.aipsoDir);
    // Đã qua tích hợp: có hướng dẫn sử dụng (G4 của phần tích hợp kiểm).
    mkdirSync(join(s.khung, 'docs'), { recursive: true });
    writeFileSync(join(s.khung, 'docs', 'HDSD.md'), HDSD);
    await s.git.commitAll('tích hợp xong');
    const task = buildTeamTasks({ request: request(true), plan: PLAN, rt: { ...s.rt, visual: { open: site(s.khung) } }, runMode: 'review' }).find((t) => t.id === 'build-visual')!;
    const asked: { images: number; version: string }[] = [];
    const ctx = {
      runId: 'r', taskId: 'build-visual', attempt: 1, pass: 0, level: 'normal', inputs: {}, feedback: [], progress: () => undefined, usage: () => undefined, openTicket: () => undefined,
      call: async (r: { promptVersion: string; images?: unknown[] }) => { asked.push({ images: r.images?.length ?? 0, version: r.promptVersion }); return { text: '{"score":5,"issues":["Thẻ món thiếu ảnh lớn như mockup"]}', tokensIn: 1, tokensOut: 1, cacheHit: false }; },
    };
    const out = (await task.run(ctx as never)) as { pages: { route: string; score: number }[]; fixed: string[] };
    expect(asked).toEqual([{ images: 4, version: 'build-visual.v1' }]);
    expect(out).toEqual({ pages: [{ route: '/menu', score: 5, issues: ['Thẻ món thiếu ảnh lớn như mockup'] }], fixed: ['/menu'] });
    const fixCall = s.calls.at(-1)!;
    expect(fixCall.prompt).toContain('giống mockup đã duyệt');
    expect(fixCall.prompt).toContain('Trang /menu (giống 5/10). Mockup: `docs/mockups/menu.html`');
    expect(fixCall.prompt).toContain('KHÔNG đổi route, data-testid');
    expect(await s.git.dirty()).toBe(false);
  });

  it('lượt sửa giao diện đang dở mà lần so lại đạt: vẫn làm nốt, qua G4 và commit, không bỏ file lơ lửng (L-95)', async () => {
    const s = await setup('sequential');
    mockups(s.rt.aipsoDir);
    mkdirSync(join(s.khung, 'docs'), { recursive: true });
    writeFileSync(join(s.khung, 'docs', 'HDSD.md'), HDSD);
    await s.git.commitAll('tích hợp xong');
    const file = join(s.rt.aipsoDir, 'modules', '_integration', 'progress.json');
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify({ sessionId: 's-old', base: await s.git.head(), round: 2, worktree: null, branch: null, stash: null, assumptions: [], step: 0 }));
    mkdirSync(join(s.khung, 'frontend', 'src'), { recursive: true });
    writeFileSync(join(s.khung, 'frontend', 'src', 'dang-do.css'), 'a{}');
    const task = buildTeamTasks({ request: request(true), plan: PLAN, rt: { ...s.rt, visual: { open: site(s.khung) } }, runMode: 'review' }).find((t) => t.id === 'build-visual')!;
    await task.run({
      runId: 'r', taskId: 'build-visual', attempt: 1, pass: 0, level: 'normal', inputs: {}, feedback: [], progress: () => undefined, usage: () => undefined, openTicket: () => undefined,
      call: async () => ({ text: '{"score":9,"issues":[]}', tokensIn: 1, tokensOut: 1, cacheHit: false }),
    } as never);
    expect(await s.git.dirty()).toBe(false);
    expect(existsSync(file)).toBe(false);
  });

  it('so mockup hỏng kiểu gì cũng không dừng lần chạy, chỉ ghi lý do; hết hạn mức thì vẫn tạm dừng (L-95)', async () => {
    const s = await setup('sequential');
    mockups(s.rt.aipsoDir);
    const task = buildTeamTasks({ request: request(true), plan: PLAN, rt: { ...s.rt, visual: { open: site(s.khung) } }, runMode: 'review' }).find((t) => t.id === 'build-visual')!;
    const run = (error: Error) => task.run({
      runId: 'r', taskId: 'build-visual', attempt: 1, pass: 0, level: 'normal', inputs: {}, feedback: [], progress: () => undefined, usage: () => undefined, openTicket: () => undefined,
      call: async () => { throw error; },
    } as never);
    await expect(run(new Error('trình duyệt hỏng'))).resolves.toMatchObject({ fixed: [], skipped: expect.stringContaining('trình duyệt hỏng') });
    await expect(run(new RateLimitError())).rejects.toBeInstanceOf(RateLimitError);
  });
});

describe('sinh thêm test sau khi đã build (S2-111)', () => {
  const spec = (ids: string[]) => ids.map((id) => `test(${lit(`${id} kiểm`)}, async () => {});`).join('\n');
  /** Khung giả + việc ghi test giả: `ids` là bộ test hiện tại; `red` là các test trượt khi chạy. */
  async function world() {
    const state = { ids: ['AT-R01-01'], red: [] as string[], ram: 8, runs: [] as string[] };
    const s = await setup('sequential');
    writeFileSync(join(s.khung, '.gitignore'), 'node_modules/\nacceptance-report/\n');
    await s.git.commitAll('chore: gitignore');
    s.rt.sys = { freeDiskGb: async () => 50, freeRamGb: async () => state.ram };
    s.rt.shell = fakeShell({
      onRun: (line) => {
        if (!line.startsWith('npx playwright test')) return;
        state.runs.push(line);
        mkdirSync(join(s.khung, 'acceptance-report'), { recursive: true });
        const specs = state.ids.map((id) => ({ title: `${id} kiểm`, ok: !state.red.includes(id), tests: [{ results: [{ status: state.red.includes(id) ? 'failed' : 'passed', error: { message: 'x' } }] }] }));
        writeFileSync(join(s.khung, 'acceptance-report', 'results.json'), JSON.stringify({ suites: [{ title: 'api', specs }] }));
      },
    });
    const testFiles: TeamTask = {
      id: 'test-files', agent: 'test', step: 'build', inputs: [], output: { kind: 'testFiles', path: 'design/test-files.json', schema: TestFiles },
      run: async () => {
        mkdirSync(join(s.khung, 'acceptance', 'api'), { recursive: true });
        writeFileSync(join(s.khung, 'acceptance', 'api', 'all.spec.ts'), spec(state.ids));
        mkdirSync(join(s.rt.aipsoDir, 'design'), { recursive: true });
        writeFileSync(join(s.rt.aipsoDir, 'design', 'tests.json'), JSON.stringify({ data: { tests: state.ids.map((id) => ({ id, scope: id.split('-')[1], title: 'kiểm', polarity: 'happy', level: 'api', given: 'g', when: 'w', then: 't', steps: [{ do: 'request', as: 'none', method: 'GET', path: '/a', expect: { status: 200 } }] })) } }));
        return { outDir: '.', specs: ['acceptance/api/all.spec.ts'], tests: state.ids.length, testsHash: state.ids.join(',') };
      },
    };
    const store = new MemoryStore();
    const tasks = () => [{ ...testFiles, userInput: state.ids.join(',') }, ...s.tasks({ verify: true })];
    return { s, state, store, run: () => go(tasks(), store) };
  }

  it('thêm test sau khi build: không build lại phần nào, chỉ chạy đúng test mới, không gọi AI', async () => {
    const w = await world();
    expect((await w.run()).res.status).toBe('done');
    const calls = w.s.calls.length;
    w.state.ids = ['AT-R01-01', 'AT-R02-01'];
    w.state.ram = 3;
    w.state.runs.length = 0;
    const second = await w.run();
    expect(second.res.status).toBe('done');
    expect(second.started).toEqual(['test-files', 'build-preflight', 'build-verify']);
    expect(w.s.calls.length).toBe(calls);
    expect(w.state.runs).toEqual(['npx playwright test --grep @(R02)\\b']);
  });

  it('chỉ bớt test: không chạy gì thêm', async () => {
    const w = await world();
    w.state.ids = ['AT-R01-01', 'AT-R02-01'];
    await w.run();
    w.state.ids = ['AT-R01-01'];
    w.state.runs.length = 0;
    const second = await w.run();
    expect(second.res.status).toBe('done');
    expect(w.state.runs).toEqual([]);
  });

  it('test mới trượt: không cho qua', async () => {
    const w = await world();
    await w.run();
    w.state.ids = ['AT-R01-01', 'AT-R02-01'];
    w.state.red = ['AT-R02-01'];
    const second = await w.run();
    expect(second.res.status).not.toBe('done');
  });
});

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { ScaffoldReport } from '@aipco/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fakeShell, type FakeShellScript } from '../runtime/fake-shell';
import type { CodeAgent, CodeAgentRun } from '../runtime/code-agent';
import { AwaitUserError, type AgentContext, type TicketDraft } from '../types';
import { g3Task, type G3Runtime } from './g3';

let project: string;
let khung: string;
const put = (rel: string, text: string) => {
  mkdirSync(dirname(join(khung, rel)), { recursive: true });
  writeFileSync(join(khung, rel), text);
};
const read = (rel: string) => readFileSync(join(khung, rel), 'utf8');

beforeEach(() => {
  project = mkdtempSync(join(tmpdir(), 'NGUYỄN dự án '));
  khung = join(project, 'quancafe');
  put('BAO-CAO-KHUNG.md', '# Báo cáo khung project: quancafe\n\n## 1. Số liệu chính\n');
  put('backend/src/main.ts', 'main lỗi');
  put('frontend/src/router.tsx', 'router lỗi');
  put('docs/API.md', '# API');
});
afterEach(() => rmSync(project, { recursive: true, force: true }));

const scaffold: ScaffoldReport = { slug: 'quancafe', files: 100, counts: { requirements: 19, entities: 4, endpoints: 10, pages: 9, modules: 2 }, validator: { errors: 0, warnings: 0, issues: [] }, outDir: 'quancafe' };

function ctxOf(level: AgentContext['level'] = 'normal') {
  const tickets: TicketDraft[] = [];
  const ctx: AgentContext = {
    runId: 'r1', taskId: 'g3', attempt: 1, pass: 0, level, inputs: { scaffold }, feedback: [],
    openTicket: (d) => tickets.push(d),
    call: async () => { throw new Error('không gọi AI một lượt'); },
  } as AgentContext;
  return { ctx, tickets };
}

/** Agent giả: mỗi lần chạy gọi một hàm sửa file và trả câu kết luận. */
function agentOf(...rounds: ((o: CodeAgentRun) => string)[]): CodeAgent & { runs: CodeAgentRun[] } {
  const runs: CodeAgentRun[] = [];
  return {
    runs,
    async run(o) {
      runs.push(o);
      const text = rounds[Math.min(runs.length - 1, rounds.length - 1)]!(o);
      return { code: 0, text, sessionId: `s${runs.length}`, tokensIn: 10, tokensOut: 5, limited: false };
    },
  };
}

function runtime(script: FakeShellScript, codeAgent?: CodeAgent): G3Runtime & { shell: ReturnType<typeof fakeShell> } {
  return { shell: fakeShell(script), codeAgent, projectDir: project, aipsoDir: join(project, '.aipso'), fixModel: 'claude-sonnet-5-5', strongerModel: 'claude-opus-5-5' };
}

/** Mẫu: main.ts thuộc stack pack; router.tsx sinh từ thiết kế. */
const templates = new Set(['backend/src/main.ts']);
const task = (rt: G3Runtime, runMode: 'auto' | 'review' = 'auto') => g3Task({ runMode }, rt, { templatePaths: templates });

describe('việc g3: G3 chạy thật và Agent sửa khung', () => {
  it('khung đạt ngay: không gọi AI, báo cáo có mục G3, commit khi khung là repo git', async () => {
    mkdirSync(join(khung, '.git'));
    const agent = agentOf(() => '');
    const rt = runtime({}, agent);
    const r = await task(rt).run(ctxOf().ctx);
    expect(r).toMatchObject({ status: 'passed', rounds: 0, fixes: [], designIssue: null });
    expect(r.steps).toHaveLength(6);
    expect(agent.runs).toHaveLength(0);
    expect(read('BAO-CAO-KHUNG.md')).toContain('<!-- G3:BEGIN -->');
    expect(rt.shell.calls).toContain('git add -A');
    expect(rt.shell.calls).toContain('git commit -q -m chore: khung qua G3');
  });

  it('không phải repo git: không commit', async () => {
    const rt = runtime({});
    await task(rt).run(ctxOf().ctx);
    expect(rt.shell.calls.some((c) => c.startsWith('git '))).toBe(false);
  });

  it('lint lỗi ở file mẫu: Agent sửa, chạy lại từ lint, đạt; lưu bản vá, nhãn lỗi mẫu', async () => {
    const agent = agentOf(() => {
      put('backend/src/main.ts', 'main đã sửa');
      return 'Đã sửa main.ts\n{"fixed":["backend/src/main.ts"],"designIssue":null}';
    });
    const rt = runtime({ results: { 'npm run lint': [{ code: 1, tail: 'main.ts: lỗi' }, { code: 0 }] } }, agent);
    const { ctx, tickets } = ctxOf();
    const r = await task(rt).run(ctx);
    expect(r).toMatchObject({ status: 'passed', rounds: 1 });
    expect(r.fixes).toEqual([{ round: 1, files: [{ path: 'backend/src/main.ts', origin: 'template' }], summary: 'Đã sửa main.ts', reverted: null }]);
    expect(rt.shell.calls.filter((c) => c === 'npm install')).toHaveLength(1);
    expect(agent.runs[0]!.model).toBe('claude-sonnet-5-5');
    expect(agent.runs[0]!.prompt).toContain('main.ts: lỗi');
    expect(agent.runs[0]!.deny).toContain('Edit(docs/**)');
    expect(readdirSync(join(project, '.aipso/design/g3-fixes'))).toHaveLength(1);
    expect(read('BAO-CAO-KHUNG.md')).toContain('[lỗi mẫu AIPSO]');
    expect(tickets).toEqual([]);
  });

  it('Agent phải sửa file sinh từ thiết kế: vẫn sửa, mở phiếu cho Thiết kế module', async () => {
    const agent = agentOf(() => {
      put('frontend/src/router.tsx', 'router đã sửa');
      return '{"fixed":["frontend/src/router.tsx"],"designIssue":null}';
    });
    const rt = runtime({ results: { 'npm run typecheck': [{ code: 2 }, { code: 0 }] } }, agent);
    const { ctx, tickets } = ctxOf();
    const r = await task(rt).run(ctx);
    expect(r.fixes[0]!.files).toEqual([{ path: 'frontend/src/router.tsx', origin: 'design' }]);
    expect(tickets).toHaveLength(1);
    expect(tickets[0]).toMatchObject({ artifact: 'design', severity: 'major' });
    expect(tickets[0]!.detail).toContain('frontend/src/router.tsx');
  });

  it('Agent sửa tài liệu đặc tả: hoàn tác cả vòng, có lý do', async () => {
    const agent = agentOf(() => {
      put('docs/API.md', '# API bị sửa');
      put('backend/src/main.ts', 'main sửa kèm');
      return '{"fixed":[],"designIssue":null}';
    });
    const rt = runtime({ results: { 'npm run build': { code: 1 } } }, agent);
    const r = await task(rt).run(ctxOf().ctx);
    expect(read('docs/API.md')).toBe('# API');
    expect(read('backend/src/main.ts')).toBe('main lỗi');
    expect(r.fixes[0]!.reverted).toBe('Không được sửa docs/API.md');
    expect(r.status).toBe('failed');
  });

  it('2 vòng vẫn lỗi: failed (Agent tự quyết); level stronger-model dùng model mạnh hơn', async () => {
    const agent = agentOf(() => '{"fixed":[],"designIssue":null}');
    const rt = runtime({ results: { 'npm test': { code: 1 } } }, agent);
    const r = await task(rt).run(ctxOf('stronger-model').ctx);
    expect(r).toMatchObject({ status: 'failed', rounds: 2 });
    expect(agent.runs.map((x) => x.model)).toEqual(['claude-opus-5-5', 'claude-opus-5-5']);
    expect(task(rt).gate!(r, {})).toEqual([expect.stringContaining('[G3] Unit test lỗi')]);
  });

  it('2 vòng vẫn lỗi ở cách chạy Có điểm duyệt: dừng hỏi ở M3', async () => {
    const rt = runtime({ results: { 'npm test': { code: 1 } } }, agentOf(() => ''));
    await expect(task(rt, 'review').run(ctxOf().ctx)).rejects.toBeInstanceOf(AwaitUserError);
  });

  it('Agent báo lỗi do thiết kế: mở phiếu nghiêm trọng cho Thiết kế, không sửa vòng 2', async () => {
    const agent = agentOf(() => '{"fixed":[],"designIssue":"API.md thiếu endpoint POST /orders mà trang /dat-don gọi"}');
    const rt = runtime({ results: { 'npm run typecheck': { code: 2 } } }, agent);
    const { ctx, tickets } = ctxOf();
    const r = await task(rt).run(ctx);
    expect(agent.runs).toHaveLength(1);
    expect(r.designIssue).toContain('POST /orders');
    expect(tickets[0]).toMatchObject({ artifact: 'design', severity: 'critical' });
  });

  it('bản vá lần trước còn áp được: áp trước, đạt thì không gọi AI', async () => {
    const dir = join(project, '.aipso/design/g3-fixes');
    mkdirSync(dir, { recursive: true });
    const rt = runtime({}, agentOf(() => ''));
    const hash8 = (await import('./g3')).scaffoldKey(scaffold);
    writeFileSync(join(dir, `${hash8}-1.json`), JSON.stringify([{ path: 'backend/src/main.ts', before: 'main lỗi', after: 'main đã sửa' }]));
    const r = await task(rt).run(ctxOf().ctx);
    expect(read('backend/src/main.ts')).toBe('main đã sửa');
    expect(r.patchesApplied).toEqual([`${hash8}-1.json`]);
    expect(r.rounds).toBe(0);
  });

  it('Docker tắt: dừng chờ người dùng ở M3 với câu hướng dẫn', async () => {
    const rt = runtime({ results: { 'docker info': { code: 1 } } });
    const err = await task(rt).run(ctxOf().ctx).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AwaitUserError);
    expect((err as AwaitUserError).message).toBe('Docker chưa chạy. Bật Docker Desktop rồi bấm Chạy tiếp.');
    expect(existsSync(join(project, '.aipso/design/g3-fixes'))).toBe(false);
  });
});

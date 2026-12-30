import { rewriteUnlessAi } from './analysis';
import { existsSync, mkdirSync, readFileSync, statfsSync, writeFileSync } from 'node:fs';
import { freemem } from 'node:os';
import { dirname, join } from 'node:path';
import { ARTIFACT_PATHS, BuildPartResult, BuildPreflight, BuildVerify, BuildVisual, buildPartPath, STORE_PATHS, TestsDoc, type AppliedChange, type BuildRequest, type G3Report } from '@aipco/contracts';
import type { AcceptanceTest, Blueprint } from '@aipco/blueprint';
import type { BuildPart, buildPlan } from '../../assemble/modules';
import { z } from 'zod';
import { sha256 } from '../../util';
import { askStructured } from '../llm-task';
import { briefPath, writeBuildContext } from '../runtime/build-context';
import { AcceptanceFailedError, fileProgress, runBuildSession } from '../runtime/build-session';
import { grepFor, runAcceptance, hasAcceptanceSpecs } from '../runtime/acceptance';
import { lit } from '../../tests/compiler';
import { acceptanceGrep, regressionSet } from '../runtime/regression';
import { applyFixed, readDisputes, reviewFailingTests, TEST_REVIEW_CYCLES, testFilesFor } from './test';
import type { CodeAgent } from '../runtime/code-agent';
import { runG4 } from '../runtime/g4';
import { gitAt } from '../runtime/git';
import type { Shell } from '../runtime/shell';
import { MergeQueue, runModuleParallel, type ParallelDeps } from '../runtime/worktree';
import { EnvBlockedError, NeedsFixError, type AgentContext, type TeamTask } from '../types';
import { installChanged } from '../runtime/g3-checks';
import { fetchMockupImages, type FetchImage } from '../runtime/images';
import { compareWithMockups, type CompareFn } from '../runtime/visual';
import type { SiteBrowser } from '../runtime/site-shots';

/** Phần chạy thật mà runner tiêm vào (test dùng bản giả). */
export interface BuildRuntime {
  shell: Shell;
  codeAgent: CodeAgent;
  projectDir: string;
  /** Thư mục .aipso của dự án: tiến độ, log, worktree (tmp/wt). */
  aipsoDir: string;
  /** Thư mục khung (tuyệt đối): repo git, nhánh chính. */
  khungDir: string;
  model?: string;
  strongerModel?: string;
  sys?: { freeDiskGb(dir: string): Promise<number>; freeRamGb(): Promise<number> };
  /** Chuẩn bị worktree (mặc định: prisma generate trong backend của worktree). */
  prepare?(wt: string): Promise<void>;
  /** Tải ảnh mockup về khung (test thay bằng hàm giả; mặc định fetch của Node). */
  fetchImage?: FetchImage;
  /** Chụp web để so với mockup (S2-81); không có (máy không có Edge/Chrome) thì bỏ bước so. */
  visual?: { open: () => Promise<SiteBrowser> };
  /**
   * Kênh trình duyệt cho test nghiệm thu (S2-83): 'msedge'/'chrome' có sẵn trên máy; null = cài chromium của Playwright ở
   * bước kiểm trước khi build. Không truyền = null.
   */
  pwChannel?: string | null;
}

export interface BuildOptions {
  request: BuildRequest;
  plan: ReturnType<typeof buildPlan>;
  rt: BuildRuntime;
  runMode: 'auto' | 'review';
  /** Yêu cầu bổ sung đã áp (S2-75): có thì mọi việc build khai trong userInput, để kế hoạch CR và luồng chính khớp mã băm. */
  changes?: AppliedChange[];
  /** Thư mục stack-packs (bản chốt font khi áp giao diện M11, S2-81). */
  packsDir?: string;
  /** Kế hoạch có Agent Test: thêm việc chạy riêng test mới sinh sau khi đã build (S2-111). */
  verify?: boolean;
  /** false: công tắc test nghiệm thu tắt (S2-136), khung có sẵn test cũng không chạy. */
  acceptance?: boolean;
}

export const MIN_DISK_GB = 3;
export const MIN_RAM_GB = 1;

/** Cấm riêng của Build (thêm vào deny của khung): Agent tổng commit, không cài gói mới, không reset DB. */
const BUILD_DENY = ['Agent', 'Task', 'WebFetch', 'WebSearch', 'Bash(git commit:*)', 'Bash(git push:*)', 'Bash(git reset:*)', 'Bash(git checkout:*)', 'Bash(git merge:*)', 'Bash(git stash:*)', 'Bash(npm install:*)', 'Bash(npm i:*)', 'Bash(npm ci:*)', 'Bash(npm add:*)', 'Bash(npm uninstall:*)', 'Bash(npm update:*)', 'Bash(npm prune:*)', 'Bash(npm run db:reset:*)', 'Bash(npx prisma migrate reset:*)', 'Edit(acceptance/**)', 'Edit(docs/BAO-CAO-DU-AN.md)', 'Edit(docs/input/**)', 'Edit(PROMPT.md)', 'Edit(CONSTITUTION.md)', 'Edit(backend/prisma/schema.prisma)', 'Edit(.aipso/**)'];
/** Song song: module khác chạy cùng lúc trên cùng máy (cổng, DB dùng chung). */
const PARALLEL_DENY = ['Bash(npm run dev:*)', 'Bash(npm run db:*)', 'Bash(npx playwright:*)', 'Bash(npm run acceptance:*)', 'Bash(docker:*)', 'Bash(docker compose:*)'];
const BASE_ALLOW = ['Read', 'Glob', 'Grep', 'Edit', 'Write'];

/** blueprint.json của khung (đã dựng); null khi chưa có hoặc hỏng. */
function blueprintAt(khung: string): Blueprint | null {
  try {
    return JSON.parse(readFileSync(join(khung, 'blueprint.json'), 'utf8')) as Blueprint;
  } catch {
    return null;
  }
}

/** Test của Agent Test (design/tests.json); null khi đề chưa có test. */
function readTests(aipsoDir: string): TestsDoc | null {
  try {
    const j = JSON.parse(readFileSync(join(aipsoDir, ARTIFACT_PATHS.tests), 'utf8')) as { data?: unknown };
    return TestsDoc.parse(j.data);
  } catch {
    return null;
  }
}

function writeDisputes(aipsoDir: string, d: { disputes: unknown[]; fixed: AcceptanceTest[] }): void {
  const f = join(aipsoDir, STORE_PATHS.testDisputes);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(d, null, 2), 'utf8');
}

/** Mỗi test đúng đặc tả mà code sai: id, lý do Agent Test chỉ ra, lỗi Playwright (nếu có) để Build sửa đúng chỗ. */
function codeWrongLines(code: { id: string; reason: string }[], failed: { id: string; error: string }[]): string[] {
  if (!code.length) return [];
  return [
    'Test đúng đặc tả, code cần sửa (không sửa test):',
    ...code.map((v) => {
      const err = failed.find((f) => f.id === v.id)?.error.split('\n').slice(0, 4).join(' | ');
      return `- ${v.id}: ${v.reason}${err ? ` — lỗi: ${err}` : ''}`;
    }),
  ];
}

function nodeSys() {
  return {
    // Đo ổ chứa khung (nơi cài thư viện, build), không phải ổ đang chạy extension (L-27).
    freeDiskGb: async (dir: string) => {
      try {
        const s = statfsSync(dir);
        return (s.bavail * s.bsize) / 1024 ** 3;
      } catch {
        return Number.POSITIVE_INFINITY;
      }
    },
    freeRamGb: async () => freemem() / 1024 ** 3,
  };
}

/** Tích hợp: AIPSO tự chạy cả bộ ở G4; phiên AI chạy thì quá giờ, kẹt cả bước (L-58). */
const INTEGRATION_DENY = ['Bash(npx playwright test:*)', 'Bash(npm exec playwright:*)', 'Bash(npm run acceptance:*)'];

/** Quyền của phiên build: lấy từ .claude/settings.json của khung, bỏ git commit/init (Agent tổng làm), cộng cấm của build. */
export function buildPermissions(khung: string, mode: BuildRequest['mode'], part: BuildPart): { allow: string[]; deny: string[] } {
  let p: { allow?: string[]; deny?: string[] } = {};
  try {
    p = (JSON.parse(readFileSync(join(khung, '.claude', 'settings.json'), 'utf8')) as { permissions?: typeof p }).permissions ?? {};
  } catch {
    /* khung không có settings: chỉ dùng quyền mặc định */
  }
  const allow = [...new Set([...BASE_ALLOW, ...(p.allow ?? []).filter((x) => !/^Bash\(git (add|commit|init)/.test(x) && !/^Bash\(npm (install|ci|i|add|uninstall|update|prune)\b/.test(x))])];
  const docsDeny = part.key === 'integration' ? [] : ['Edit(docs/**)'];
  const deny = [...new Set([...(p.deny ?? []), ...BUILD_DENY, ...docsDeny, ...(mode === 'parallel' && part.key.startsWith('mod:') ? PARALLEL_DENY : []), ...(part.key === 'integration' ? INTEGRATION_DENY : [])])];
  return { allow, deny };
}

/** Khối task trong docs/TASKS.md (bỏ dấu tick): đổi nội dung task thì phần đó build lại. */
function taskBlock(md: string, id: string): string {
  const start = md.search(new RegExp(`^- \\[[ xX]\\] \\*\\*${id} –`, 'm'));
  if (start < 0) return id;
  const rest = md.slice(start + 1);
  const next = rest.search(/^- \[[ xX]\] \*\*T\d+ –|^## /m);
  // Mục yêu cầu bổ sung thêm sau task cuối (cách một dòng trống): khối của task cuối giữ đúng như trước khi có mục đó,
  // để phiên bản việc build không đổi (không build lại phần tích hợp chỉ vì TASKS.md có thêm mục CR).
  const cr = md.indexOf('\n\n## Yêu cầu bổ sung ', start);
  const end = next < 0 ? md.length : start + 1 + next;
  return md.slice(start, cr >= 0 && cr < end ? cr + 1 : end).replace(/^- \[[xX]\]/, '- [ ]');
}

function titleOf(md: string, id: string): string {
  return new RegExp(`\\*\\*${id} – (.+?)\\*\\*`).exec(md)?.[1] ?? '';
}

const kindOf = (p: BuildPart) => (p.key.startsWith('mod:') ? `build:${p.moduleId}` : `build:${p.key}`);

/** Prompt so web với mockup (S2-81). */
export const BUILD_VISUAL_PROMPT = 'build-visual.v1';
const VISUAL_SYSTEM = `Bạn là art director của AIPSO, so trang web đã build với mockup người dùng đã duyệt.
Ảnh theo thứ tự: mockup 1440 px, web 1440 px, mockup 390 px, web 390 px.
Chấm mức giống 0–10 về bố cục, thứ tự khối, màu, chữ (font, cỡ, đậm), khoảng cách, bo góc, ảnh và khung ảnh, thành phần (thẻ, nút, thanh, badge). 7 là đạt: người dùng nhìn ra đúng giao diện đã duyệt.
Không trừ điểm vì nội dung chữ, số liệu, ảnh khác do dữ liệu thật. Nêu tối đa 6 chỗ lệch nặng nhất, mỗi chỗ một câu: chỗ nào, mockup thế nào, web đang thế nào, sửa thành gì.`;
const VisualVerdict = z.object({ score: z.number().min(0).max(10), issues: z.array(z.string().min(1)).max(6).default([]) });

/**
 * Việc build-verify (S2-111): test sinh thêm sau khi đã build thì chạy riêng phần đó bằng code. Trượt mới gọi AI: Agent Test
 * xét test, Build sửa trong phiên của phần tích hợp.
 */
function verifyTask(o: BuildOptions, integration: BuildPart, runPart: BuildKit['runPart'], review: (run: (ctx: AgentContext, feedback?: string, stronger?: boolean) => Promise<BuildPartResult>) => (ctx: AgentContext) => Promise<BuildPartResult>): TeamTask<BuildVerify> {
  const { rt } = o;
  return {
    id: 'build-verify',
    agent: 'build',
    step: 'build',
    inputs: [kindOf(integration)],
    optionalInputs: ['testFiles'],
    output: { kind: 'buildVerify', path: ARTIFACT_PATHS.buildVerify, schema: BuildVerify },
    run: async (ctx) => {
      const git = gitAt(rt.khungDir);
      const built = (ctx.inputs[kindOf(integration)] as BuildPartResult).commit;
      // Test đã có lúc tích hợp xong (đã chạy cả bộ), nhận theo "mã + tên" vì mã có thể được dùng lại; git grep không thấy gì thì thoát mã 1.
      const had = await git.raw(['grep', '-h', 'AT-', built, '--', 'acceptance']).catch(() => '');
      const log = readDisputes(rt.aipsoDir);
      const added = applyFixed(readTests(rt.aipsoDir)?.tests ?? [], log.fixed, log.disputes).filter((t) => !had.includes(lit(`${t.id} ${t.title}`)));
      if (!added.length) return { added: 0, passed: 0 };
      // Test vừa ghi vào khung có thể chưa được commit (bật lại công tắc sau khi build): commit riêng trước khi Build sửa.
      const spec = ['acceptance', 'playwright.config.ts', 'docs/TESTING.md'].filter((f) => existsSync(join(rt.khungDir, f)));
      if (spec.length && (await git.raw(['status', '--porcelain', '--', ...spec])).trim()) {
        await git.raw(['add', '--', ...spec]);
        await git.raw(['commit', '-q', '-m', 'test(acceptance): thêm test nghiệm thu', '--', ...spec]);
      }
      const grep = grepFor([...new Set(added.map((t) => t.scope))])!;
      ctx.progress(`chạy ${added.length} test mới sinh sau khi build`);
      let first = true;
      await review(async (c, feedback, stronger) => {
        if (first) {
          first = false;
          const r = await runAcceptance(rt.khungDir, rt.shell, { grep, channel: rt.pwChannel ?? null, rerunFailed: true, logDir: join(rt.aipsoDir, 'runs', ctx.runId, 'verify'), signal: ctx.signal });
          if (r.setupError) throw new EnvBlockedError(r.setupError);
          if (!r.ok) throw new AcceptanceFailedError(`${r.failed.length} test mới sinh chưa đạt.`, r.failed);
          return { commit: built } as BuildPartResult;
        }
        const prompt = `Bộ test nghiệm thu vừa được sinh thêm sau khi build xong. Sửa code cho các test mới đạt, không làm hỏng test cũ.`;
        return runPart(integration, prompt, integration.taskIds.at(-1))(c, feedback, stronger);
      })(ctx);
      return { added: added.length, passed: added.length };
    },
  };
}

/** Việc build-visual: chụp web, so với mockup, lệch nặng thì Build sửa giao diện một vòng (phiên có G4, commit). */
function visualTask(o: BuildOptions, integration: BuildPart, runPart: BuildKit['runPart']): TeamTask<BuildVisual> {
  const { rt } = o;
  return {
    id: 'build-visual',
    agent: 'build',
    step: 'build',
    inputs: [kindOf(integration)],
    output: { kind: 'buildVisual', path: ARTIFACT_PATHS.buildVisual, schema: BuildVisual },
    run: async (ctx) => {
      // So mockup chỉ để đẹp hơn, web đã qua G4 và test: hỏng ở đâu cũng ghi lý do rồi đi tiếp (L-94, L-95). Chỉ hết hạn
      // mức, mất AI và người dùng bấm dừng là vẫn tạm dừng.
      let pages: BuildVisual['pages'] = [];
      try {
        const ask: CompareFn = (t, images) =>
          askStructured(ctx, { promptVersion: BUILD_VISUAL_PROMPT, system: VISUAL_SYSTEM, schema: VisualVerdict, data: { route: t.route, mockup: t.mockupDoc }, text: 'Bốn ảnh đính kèm theo thứ tự trên.', images, maxTokens: 4_000 });
        const report = await compareWithMockups({ khung: rt.khungDir, aipsoDir: rt.aipsoDir, shell: rt.shell, outDir: join(rt.aipsoDir, 'tmp', 'visual', ctx.runId), open: rt.visual!.open, ask, progress: (m) => ctx.progress(m) });
        pages = report.pages;
        ctx.progress(report.skipped ?? `So với mockup: ${report.pages.map((p) => `${p.route} ${p.score}/10`).join(', ')}`);
        // Lượt sửa giao diện bị dừng giữa chừng (hết hạn mức, kẹt ở bản cũ): phải làm nốt để qua G4 và commit (L-95).
        const dangling = !!(await fileProgress(join(rt.aipsoDir, STORE_PATHS.buildProgress(partDir(integration)))).load());
        if (!report.needsFix.length && !dangling) return { pages, fixed: [], ...(report.skipped ? { skipped: report.skipped } : {}) };
        const prompt = [
          'Làm giao diện web giống mockup đã duyệt hơn (AIPSO đã chụp web và so với mockup). Chỉ sửa frontend: bố cục, màu, chữ, khoảng cách, ảnh, thành phần như mockup.',
          'KHÔNG đổi route, data-testid, thông báo nguyên văn, luồng nghiệp vụ, API. Dùng component trong src/components/ui và token của index.css.',
          'Ảnh trong mockup lấy từ mạng thì không tải: dùng hình thay thế trong dự án, không tính là việc chưa xong.',
          ...report.needsFix.flatMap((f) => [
            '',
            `Trang ${f.route} (giống ${f.score}/10). Mockup: \`${f.mockup}\`. Ảnh web đã chụp: ${f.web.map((w) => `\`${w}\``).join(', ')}.`,
            ...f.issues.map((i) => `- ${i}`),
          ]),
        ].join('\n');
        const ids = integration.taskIds;
        await runPart(integration, prompt, ids[ids.length - 1], true)(ctx);
        return { pages, fixed: report.needsFix.map((f) => f.route) };
      } catch (e) {
        rewriteUnlessAi(e);
        if (ctx.signal?.aborted) throw e;
        const why = `Chưa sửa theo mockup được: ${(e as Error).message}`;
        ctx.progress(`giữ giao diện đã đạt. ${why}`);
        return { pages, fixed: [], skipped: why };
      }
    },
  };
}
const partDir = (p: BuildPart) => (p.key.startsWith('mod:') ? p.moduleId! : `_${p.key}`);
const scopeOf = (p: BuildPart) => (p.key === 'foundation' ? 'nen-tang' : p.key === 'integration' ? 'tich-hop' : p.moduleId!);

/**
 * Các việc của bước "Build đủ chức năng" (UC-19, spec mục 6.2–6.3): build-preflight → build-foundation → build-module:<m>
 * (lần lượt: chuỗi theo thứ tự phụ thuộc; song song: chờ đúng module phụ thuộc, mỗi module một worktree) → build-integration.
 * Mỗi việc là một phiên Claude Code có công cụ, kiểm vùng sở hữu, G4, commit; chạy tiếp bỏ qua phần đã có commit.
 */
export function buildTeamTasks(o: BuildOptions): TeamTask[] {
  return buildKit(o).tasks;
}

/** Bộ việc build và cách chạy một phần (phiên build có câu lệnh riêng dùng cho yêu cầu bổ sung). */
export interface BuildKit {
  tasks: TeamTask[];
  /** Phần build theo mã việc (build-foundation, build-module:<m>, build-integration). */
  parts: Map<string, BuildPart>;
  /** Chạy một phần: như luồng chính, hoặc với câu lệnh lượt đầu riêng (prompt). */
  /** as: mã dòng riêng trong TASKS.md (yêu cầu bổ sung): tick, tên commit theo mã đó thay cho Txx. */
  runPart(p: BuildPart, prompt?: string, as?: string, cosmetic?: boolean): (ctx: AgentContext, feedback?: string, stronger?: boolean) => Promise<BuildPartResult>;
}

export function buildKit(o: BuildOptions): BuildKit {
  const { rt, plan, request } = o;
  const cr = o.changes?.length ? { userInput: { changes: o.changes } } : {};
  const testsOff = o.acceptance === false;
  const khung = rt.khungDir;
  const sys = rt.sys ?? nodeSys();
  const git = gitAt(khung);
  const queue = new MergeQueue();
  const tasksMd = () => (existsSync(join(khung, 'docs', 'TASKS.md')) ? readFileSync(join(khung, 'docs', 'TASKS.md'), 'utf8') : '');
  const md = tasksMd();
  const logDir = (ctx: AgentContext, p: BuildPart) => join(rt.aipsoDir, 'runs', ctx.runId, 'build', partDir(p));
  const parallel = request.mode === 'parallel';
  const deps: ParallelDeps = {
    mainDir: khung,
    wtRoot: join(rt.aipsoDir, 'tmp', 'wt'),
    mainGit: git,
    queue,
    mainG4: (signal) => runG4(khung, rt.shell, { integration: false, logDir: join(rt.aipsoDir, 'tmp', 'g4-main'), signal }),
    prepare:
      rt.prepare ??
      (async (wt) => {
        await rt.shell.run('npm', ['exec', '-w', 'backend', '--', 'prisma', 'generate'], { cwd: wt, timeoutMs: 5 * 60_000 });
      }),
  };

  const preflight: TeamTask<BuildPreflight> = {
    id: 'build-preflight',
    agent: 'build',
    step: 'build',
    ...cr,
    inputs: ['g3'],
    // Build làm theo mockup đã duyệt: chờ "Duyệt giao diện" ở đây, không chặn dựng khung (S2-80; dự án cũ giữ kết quả).
    // Test nghiệm thu của Agent Test (S2-83) phải nằm trong khung trước commit khung; dự án cũ đã qua bước này thì giữ.
    optionalInputs: ['uiFinal', 'testFiles'],
    compat: { added: ['uiFinal', 'testFiles'] },
    output: { kind: 'buildPreflight', path: ARTIFACT_PATHS.buildPreflight, schema: BuildPreflight },
    run: async (ctx) => {
      // Vừa tắt test nghiệm thu (S2-136): giữ kết quả cũ, không commit phần đang build dở dưới tên khung.
      if (testsOff && ctx.previous && !ctx.inputs.testFiles && ctx.previous.changed.every((k) => k === 'testFiles' || k === '@version')) {
        const kept = BuildPreflight.safeParse(ctx.previous.data).data;
        if (kept) return kept;
      }
      if ((ctx.inputs.g3 as G3Report).status !== 'passed') throw new NeedsFixError('Khung chưa qua G3 nên chưa build được. Xem mục "Chạy thử khung (G3)" ở M4.');
      // Máy chưa sẵn sàng (ổ đĩa, RAM, Docker): lý do "env", không phải chờ duyệt (L-26, L-27).
      const disk = await sys.freeDiskGb(khung);
      if (disk < MIN_DISK_GB) throw new EnvBlockedError(`Ổ chứa dự án (${khung.slice(0, 3)}) còn ${disk.toFixed(1)} GB, cần ít nhất ${MIN_DISK_GB} GB để build. Dọn ổ đĩa rồi bấm Chạy tiếp.`);
      const ram = await sys.freeRamGb();
      if (ram < MIN_RAM_GB) throw new EnvBlockedError(`RAM trống còn ${ram.toFixed(1)} GB, cần ít nhất ${MIN_RAM_GB} GB. Đóng bớt ứng dụng rồi bấm Chạy tiếp.`);
      const docker = await rt.shell.run('docker', ['info'], { cwd: khung, timeoutMs: 60_000, signal: ctx.signal });
      if (docker.code !== 0) throw new EnvBlockedError('Docker chưa chạy. Bật Docker Desktop rồi bấm Chạy tiếp.');
      let gitInitialized = false;
      // Lần ghép dở từ lần chạy song song trước: hủy trước khi commit, không kết thúc nhầm nó.
      if ((await git.isRepo()) && (await git.mergeInProgress())) await git.abortMerge();
      if (!(await git.isRepo())) {
        await git.init();
        gitInitialized = true;
      }
      // Khung nằm ngay thư mục dự án (outDir "."): dữ liệu AIPSO không vào git của khung, không bị kiểm vùng hay stash.
      if (existsSync(join(khung, '.aipso'))) {
        const exclude = join(khung, '.git', 'info', 'exclude');
        const cur = existsSync(exclude) ? readFileSync(exclude, 'utf8') : '';
        if (!/^\/\.aipso\/$/m.test(cur)) {
          mkdirSync(dirname(exclude), { recursive: true });
          writeFileSync(exclude, `${cur.trimEnd()}${cur.trim() ? '\n' : ''}/.aipso/\n`, 'utf8');
        }
        await git.raw(['rm', '-r', '-q', '--cached', '--ignore-unmatch', '.aipso']);
      }
      // Gói ngữ cảnh từng phần + trang mẫu đã duyệt (M11): ghi trước commit để mọi phiên (cả worktree) đọc được.
      const parts = [plan.foundation, ...plan.modules, plan.integration].map((part) => ({ part, dir: partDir(part) }));
      const written = writeBuildContext({ khung, aipsoDir: rt.aipsoDir, parts, g3: ctx.inputs.g3 as G3Report, ...(o.packsDir ? { packsDir: o.packsDir } : {}) });
      // Giao diện M11 đổi gói font (S2-81): Build Agent bị cấm npm install nên AIPSO cài ở đây, trước commit khung.
      if (written.includes('frontend/package.json')) {
        const r = await installChanged(khung, rt.shell, { logDir: join(rt.aipsoDir, 'tmp', 'install') });
        if (!r.ok) throw new EnvBlockedError(`Chưa cài được font giao diện đã duyệt (cần mạng tới npm): ${r.tail.slice(-300) || 'npm install lỗi'}. Kiểm tra mạng rồi bấm Chạy tiếp.`);
      }
      // Ảnh của trang mẫu tải về frontend/public/images (S2-81: web chạy offline); lỗi mạng thì bỏ qua ảnh đó.
      const images = await fetchMockupImages(khung, rt.fetchImage);
      if (images.downloaded || images.failed) ctx.progress(`Ảnh giao diện: tải ${images.downloaded} ảnh về frontend/public/images (có ${images.saved.length})${images.failed ? `, chưa tải được ${images.failed} ảnh` : ''}.`);
      // Máy không có Edge/Chrome: cài chromium của Playwright (~150 MB, một lần) để G4 chạy được test giao diện.
      if (!testsOff && hasAcceptanceSpecs(khung) && !rt.pwChannel) {
        ctx.progress('cài trình duyệt cho test nghiệm thu (chromium)');
        const r = await rt.shell.run('npx', ['playwright', 'install', 'chromium'], { cwd: khung, timeoutMs: 15 * 60_000, logFile: join(rt.aipsoDir, 'tmp', 'install', 'playwright.log'), signal: ctx.signal });
        if (r.code !== 0) throw new EnvBlockedError(`Chưa cài được trình duyệt cho test nghiệm thu (npx playwright install chromium, cần mạng): ${r.tail.slice(-300)}. Kiểm tra mạng rồi bấm Chạy tiếp.`);
      }
      await git.commitAll(gitInitialized ? 'chore: khung AIPSO' : 'chore: khung trước khi build');
      // Chạy lại chỉ vì bộ test đổi (sinh thêm, bớt): trả đúng kết quả cũ. Số RAM, ổ đĩa mới sẽ làm nền tảng và mọi module
      // tưởng đầu vào đã đổi mà build lại (S2-111).
      const prev = ctx.previous?.changed.length && ctx.previous.changed.every((k) => k === 'testFiles' || k === '@version') ? BuildPreflight.safeParse(ctx.previous.data).data : undefined;
      if (prev) return prev;
      return { ok: true as const, gitInitialized, freeDiskGb: Math.round(disk * 10) / 10, freeRamGb: Math.round(ram * 10) / 10, ...(o.changes?.length ? { cr: o.changes.map((c) => c.id) } : {}) };
    },
  };

  const runPart = (owner: BuildPart, prompt?: string, as?: string, cosmetic?: boolean) => async (ctx: AgentContext, feedback?: string, stronger?: boolean): Promise<BuildPartResult> => {
      const p = as ? { ...owner, taskIds: [as] } : owner;
      const title = titleOf(tasksMd(), p.taskIds[0]!);
      const ids = p.taskIds.length > 1 ? `${p.taskIds[0]}–${p.taskIds.at(-1)}` : p.taskIds[0]!;
      const integration = p.key === 'integration';
      const common = {
        part: p,
        mode: request.mode,
        agent: rt.codeAgent,
        shell: rt.shell,
        permissions: buildPermissions(khung, request.mode, p),
        progress: fileProgress(join(rt.aipsoDir, STORE_PATHS.buildProgress(partDir(p)))),
        model: stronger ? (rt.strongerModel ?? rt.model) : rt.model,
        strongerModel: rt.strongerModel,
        runMode: o.runMode,
        logDir: logDir(ctx, p),
        signal: ctx.signal,
        commitMessage: `feat(${scopeOf(p)}): ${ids} ${title}`.trim(),
        onTokens: (tin: number, tout: number) => ctx.usage(tin, tout),
        // Bước kiểm trước khi build của lần chạy cũ (trước khi có gói ngữ cảnh) không ghi file: phiên tự đọc tài liệu như trước.
        brief: existsSync(join(khung, briefPath(partDir(p)))) ? briefPath(partDir(p)) : null,
        ...(prompt ? { taskPrompt: prompt } : {}),
        ...(feedback ? { feedback } : {}),
      };
      if (parallel && p.key.startsWith('mod:')) {
        return runModuleParallel(
          {
            ...common,
            note: (s) => ctx.progress(`mod/${p.moduleId} · ${s}`),
            g4: (dir) => runG4(dir, rt.shell, { integration: false, logDir: join(logDir(ctx, p), 'g4'), signal: ctx.signal }),
          },
          deps,
        );
      }
      // Phần chạy trên nhánh chính (lần lượt, hoặc nền tảng/tích hợp của chế độ song song): chờ hàng ghép rảnh.
      return queue.run(async () => {
        // Lần ghép dở từ lần chạy song song trước (dừng giữa lúc ghép): hủy, không để commit của phần này kết thúc nhầm nó.
        // Không stash: cây bẩn ở đây là phần đang dở của chính chế độ lần lượt.
        if (await git.mergeInProgress()) {
          await git.abortMerge();
          ctx.progress('đã hủy lần ghép dở trên nhánh chính');
        }
        return runBuildSession({
          ...common,
          dir: khung,
          git,
          finalize: 'main',
          ...(cosmetic ? { cosmetic } : {}),
          note: (s) => ctx.progress(s),
          g4: async (dir) => runG4(dir, rt.shell, { integration, logDir: join(logDir(ctx, p), 'g4'), signal: ctx.signal, ...(await acceptanceFor(p)) }),
        });
      });
  };

  /**
   * Test nghiệm thu trong G4 (S2-83): module chạy lần lượt chạy test của requirement trong module; tích hợp chạy cả bộ.
   * Nền tảng chưa có chức năng; module song song chạy trong worktree cùng lúc nên không bật web (trùng cổng): tích hợp kiểm.
   * S2-93: module chạy thêm bộ hồi quy của các module đã xong (sửa file chung thì chạy hết test của chúng); test trượt được chạy
   * lại một lần trước khi tính là trượt.
   */
  const acceptanceFor = async (p: BuildPart) => {
    if (testsOff || p.key === 'foundation' || !hasAcceptanceSpecs(khung)) return {};
    const channel = rt.pwChannel ?? null;
    if (p.key === 'integration') return { acceptance: { grep: null, channel, rerunFailed: true } };
    const bp = blueprintAt(khung);
    if (!bp || !p.moduleId) return {};
    const done = bp.modules.map((m) => m.id).filter((m) => m !== p.moduleId && existsSync(join(rt.aipsoDir, buildPartPath(m))));
    // Code của phần này chưa commit lúc G4 (AIPSO commit sau khi đạt): diff với HEAD là đúng phần đang build.
    const changed = done.length ? (await git.raw(['diff', '--name-only', 'HEAD']).catch(() => '')).split('\n').map((x) => x.trim()).filter(Boolean) : [];
    const set = regressionSet(bp, readTests(rt.aipsoDir)?.tests ?? [], { done, changed, current: p.moduleId });
    const grep = acceptanceGrep(set);
    return grep ? { acceptance: { grep, channel, rerunFailed: true } } : {};
  };

  /**
   * Hết vòng sửa mà còn test trượt (S2-83): Agent Test xét lại test trượt mới với đặc tả. Test sai thì sửa test, ghi lại vào
   * khung (commit riêng, khóa lại .lock). Test đúng thì Build nhận id + lý do + lỗi và sửa code tiếp, từ lượt thứ 3 dùng model
   * mạnh hơn; lặp tới khi đạt. Chỉ dừng (cả hai cách chạy) khi số test trượt không giảm sau 2 lượt liền hoặc hết
   * TEST_REVIEW_CYCLES lượt: phần build không bao giờ xong khi test còn trượt.
   */
  const withTestReview = (p: BuildPart, run: (ctx: AgentContext, feedback?: string, stronger?: boolean) => Promise<BuildPartResult>) => async (ctx: AgentContext): Promise<BuildPartResult> => {
    let feedback = resumeNote(p);
    const codeWrong = new Map<string, { id: string; reason: string }>();
    let cycle = 0;
    let best = Infinity;
    let stale = 0;
    for (;;) {
      try {
        return await run(ctx, feedback, cycle >= 2);
      } catch (e) {
        if (!(e instanceof AcceptanceFailedError)) throw e;
        const bp = blueprintAt(khung);
        const doc = readTests(rt.aipsoDir);
        if (!bp || !doc) throw e;
        cycle++;
        if (e.failed.length < best) {
          best = e.failed.length;
          stale = 0;
        } else stale++;
        const left = e.failed.filter((f) => codeWrong.has(f.id)).map((f) => codeWrong.get(f.id)!);
        if (stale >= 2 || cycle > TEST_REVIEW_CYCLES) {
          throw new NeedsFixError(`${e.message} Agent Test đã xét lại: test đúng đặc tả, code chưa đúng (${(left.length ? left : [...codeWrong.values()]).map((v) => `${v.id}: ${v.reason}`).join('; ').slice(0, 600)}). Build đã sửa thêm ${cycle - 1} lượt mà test trượt không giảm. Bấm Sửa lỗi để Build sửa tiếp theo các lý do này.`);
        }
        // Chỉ xét lại test trượt chưa được xác nhận đúng đặc tả (test đã xác nhận thì dùng lại lý do cũ, đỡ gọi AI).
        const fresh = e.failed.filter((f) => !codeWrong.has(f.id));
        let wrongIds: string[] = [];
        if (fresh.length) {
          const disputes = readDisputes(rt.aipsoDir);
          ctx.progress(`Agent Test xét lại ${fresh.length} test trượt`);
          const r = await reviewFailingTests(ctx, { bp, tests: applyFixed(doc.tests, disputes.fixed, disputes.disputes), failures: fresh, fixedBefore: disputes.fixed.map((t) => t.id) });
          const at = new Date().toISOString();
          const fixed = disputes.fixed.filter((t) => !r.wrong.some((w) => w.id === t.id)).concat(r.wrong);
          const log = [...disputes.disputes, ...r.verdicts.map((v) => ({ ...v, part: partDir(p), at }))];
          writeDisputes(rt.aipsoDir, { disputes: log, fixed });
          for (const v of r.verdicts) if (v.verdict === 'code-wrong') codeWrong.set(v.id, v);
          wrongIds = r.wrong.map((t) => t.id);
          if (r.wrong.length) await rewriteTests(p, bp, applyFixed(doc.tests, fixed, log), wrongIds);
          // Vượt trần sửa test (S2-93): "Có điểm duyệt" dừng báo người dùng; các test này giữ nguyên, tính là code sai.
          if (r.overCap.length && o.runMode === 'review') {
            throw new NeedsFixError(`Agent Test muốn sửa thêm ${r.overCap.length} test (${r.overCap.join(', ')}) nhưng đã chạm trần sửa test của dự án. Các test này giữ nguyên và được coi là đúng đặc tả. Xem docs/BAO-CAO-DU-AN.md mục 6 (test đã sửa và căn cứ). Bấm Sửa lỗi để Build sửa code theo các test này.`);
          }
        }
        const code = e.failed.filter((f) => codeWrong.has(f.id)).map((f) => codeWrong.get(f.id)!);
        ctx.progress(wrongIds.length ? `Agent Test sửa ${wrongIds.length} test sai đặc tả; Build chạy tiếp` : `Còn ${code.length} test đúng đặc tả trượt; Build sửa code theo lý do (lượt ${cycle})`);
        feedback = [
          'Agent Test đã xét lại test trượt.',
          ...(wrongIds.length ? [`Đã sửa test sai đặc tả: ${wrongIds.join(', ')} (acceptance/ đã cập nhật, không sửa).`] : []),
          ...codeWrongLines(code, e.failed),
          'Chạy lại G4 và làm cho mọi test nghiệm thu đạt.',
        ].join('\n');
      }
    }
  };
  /** Ghi lại spec test đã sửa vào khung, commit riêng, dời mốc kiểm vùng của phiên lên sau commit đó. */
  const rewriteTests = async (p: BuildPart, bp: Blueprint, tests: AcceptanceTest[], ids: string[]) => {
    const paths: string[] = [];
    for (const [rel, content] of testFilesFor(bp, tests, o.packsDir)) {
      const abs = join(khung, rel);
      if (existsSync(abs) && readFileSync(abs, 'utf8') === content) continue;
      mkdirSync(dirname(abs), { recursive: true });
      writeFileSync(abs, content, 'utf8');
      paths.push(rel);
    }
    if (!paths.length) return;
    await git.raw(['add', '--', ...paths]);
    await git.raw(['commit', '-q', '-m', `test(acceptance): sửa test sai đặc tả ${ids.join(', ')}`, '--', ...paths]);
    // File acceptance/ đổi không bị coi là Build sửa (bị hoàn tác).
    await fileProgress(join(rt.aipsoDir, STORE_PATHS.buildProgress(partDir(p)))).update({ base: await git.head() });
  };
  /** Chạy tiếp sau khi dừng vì test đúng mà code sai: phiên nhận lại id + lý do của lần xét gần nhất của phần này. */
  const resumeNote = (p: BuildPart): string | undefined => {
    const all = readDisputes(rt.aipsoDir).disputes.filter((d) => d.part === partDir(p));
    const last = all.at(-1)?.at;
    const code = all.filter((d) => d.at === last && d.verdict === 'code-wrong');
    return code.length ? ['Lần trước dừng vì test nghiệm thu đúng đặc tả mà code chưa đúng.', ...codeWrongLines(code, []), 'Sửa code để các test này đạt.'].join('\n') : undefined;
  };
  const taskIdOf = (p: BuildPart) => (p.key.startsWith('mod:') ? `build-module:${p.moduleId}` : `build-${p.key}`);
  const partTask = (p: BuildPart, inputs: string[]): TeamTask<BuildPartResult> => ({
    id: taskIdOf(p),
    agent: 'build',
    step: 'build',
    ...cr,
    inputs,
    version: sha256(p.taskIds.map((id) => taskBlock(md, id)).join('\n') + JSON.stringify(p.zone)),
    output: { kind: kindOf(p), path: buildPartPath(partDir(p)), schema: BuildPartResult },
    gateId: 'G4',
    stillValid: async (r) => git.isAncestor(r.commit),
    run: testsOff ? runPart(p) : withTestReview(p, runPart(p)),
  });

  const mods = plan.modules;
  // Có yêu cầu bổ sung: mọi phần đọc thêm bước kiểm trước khi build (mang mã CR) để kế hoạch CR quyết từng phần chạy hay
  // giữ; phần giữ trả đúng kết quả cũ nên chuỗi lần lượt không tự kéo phần sau chạy lại. Luồng chính không đổi đầu vào.
  const withCr = (xs: string[]) => (o.changes?.length ? [...xs, 'buildPreflight'] : xs);
  const modTasks = mods.map((m, i) =>
    partTask(m, withCr(parallel ? ['build:foundation', ...m.dependsOn.filter((d) => mods.some((x) => x.moduleId === d)).map((d) => `build:${d}`)] : [i ? kindOf(mods[i - 1]!) : 'build:foundation'])),
  );
  const integrationInputs = withCr(!mods.length ? ['build:foundation'] : parallel ? mods.map(kindOf) : [kindOf(mods.at(-1)!)]);
  const tasks = [preflight, partTask(plan.foundation, ['buildPreflight', 'g3']), ...modTasks, partTask(plan.integration, integrationInputs)] as TeamTask[];
  // So web với mockup (S2-81, tùy chọn ở M1): sau tích hợp; lệch nặng thì một phiên sửa giao diện rồi G4 như mọi phần.
  if (request.compareUi && rt.visual) tasks.push(visualTask(o, plan.integration, runPart) as TeamTask);
  if (o.verify) tasks.push(verifyTask(o, plan.integration, runPart, (run) => withTestReview(plan.integration, run)) as TeamTask);
  return { tasks, parts: new Map([plan.foundation, ...plan.modules, plan.integration].map((p) => [taskIdOf(p), p])), runPart };
}

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findCombo } from '@aipco/blueprint';
import { ARTIFACT_PATHS, G3_STEP_LABEL, G3Report, type G3Fix, type G3Step, type ScaffoldReport } from '@aipco/contracts';
import { loadComposedPack } from '../../packs';
import { sha256, stableJson } from '../../util';
import type { CodeAgent } from '../runtime/code-agent';
import { applyPatch, diffSnapshots, fixViolations, parseFixVerdict, restore, snapshot, type FileChange } from '../runtime/fix-guard';
import { G3Blocked, runG3Checks } from '../runtime/g3-checks';
import type { Shell } from '../runtime/shell';
import { AiUnavailableError, AwaitUserError, type AgentContext, type TeamTask } from '../types';
import type { TeamInput } from './analysis';
import { AIPSO_TEMPLATE_TAG } from './build';

/** Phần chạy thật mà runner tiêm vào (test dùng bản giả). */
export interface G3Runtime {
  shell: Shell;
  /** Không có thì G3 chỉ kiểm, không sửa. */
  codeAgent?: CodeAgent;
  /** Thư mục dự án (khung nằm ở <projectDir>/<scaffold.outDir>). */
  projectDir: string;
  /** Thư mục .aipso của dự án: bản vá, log từng bước. */
  aipsoDir: string;
  fixModel?: string;
  /** Model dùng khi Agent tổng leo thang (FR-43, nấc stronger-model). */
  strongerModel?: string;
}

export const MAX_FIX_ROUNDS = 2;
const FIX_TIMEOUT_MS = 20 * 60_000;
const FIX_ALLOW = ['Read', 'Glob', 'Grep', 'Edit', 'Bash(npm run lint:*)', 'Bash(npm run typecheck:*)', 'Bash(npm run build:*)', 'Bash(npm test:*)'];
const FIX_DENY = [
  'Edit(docs/**)', 'Edit(acceptance/**)', 'Edit(CONSTITUTION.md)', 'Edit(PROMPT.md)', 'Edit(backend/prisma/schema.prisma)',
  'Bash(npm install:*)', 'Bash(npm i:*)', 'Bash(npx prisma migrate reset:*)',
];
const BEGIN = '<!-- G3:BEGIN -->';
const END = '<!-- G3:END -->';

/** Khóa của một bản khung: bản vá lưu theo khóa này, khung dựng lại y hệt thì áp lại được. */
export function scaffoldKey(s: ScaffoldReport): string {
  return sha256(stableJson(s)).slice(0, 8);
}

/** Đường dẫn trong khung lấy từ stack pack (file tĩnh và mẫu .eta): lỗi ở đây là lỗi mẫu của AIPSO. */
export function templatePaths(packsDir?: string): Set<string> {
  const pack = loadComposedPack(findCombo('react', 'nestjs').packId, packsDir);
  return new Set(pack.files.map((f) => (f.path === 'STRUCTURE.md' ? 'docs/STRUCTURE.md' : f.path)));
}

/** Mục "Chạy thử khung (G3)" trong BAO-CAO-KHUNG.md, giữa hai dấu mốc (ghi lại được khi G3 chạy lại). */
export function upsertG3Section(md: string, r: G3Report): string {
  const fixRows = r.fixes.flatMap((f) =>
    f.files.map((x) => `| ${f.round} | \`${x.path}\` | ${x.origin === 'template' ? `${AIPSO_TEMPLATE_TAG} mẫu stack pack` : 'sinh từ thiết kế (đã mở phiếu)'} | ${f.reverted ? `Hoàn tác: ${f.reverted}` : 'Giữ'} |`),
  );
  const section = [
    BEGIN,
    '## Chạy thử khung (G3)',
    '',
    `Kết quả: **${r.status === 'passed' ? 'Đạt' : 'Chưa đạt'}** · ${r.rounds} vòng sửa của Agent sửa khung${r.patchesApplied.length ? ` · áp lại ${r.patchesApplied.length} bản vá đã lưu` : ''}.`,
    '',
    '| Bước | Kết quả | Thời gian |',
    '|---|---|---|',
    ...r.steps.map((s) => `| ${G3_STEP_LABEL[s.id]} | ${s.ok ? 'Đạt' : 'Lỗi'} | ${(s.ms / 1000).toFixed(1)} giây |`),
    ...(fixRows.length ? ['', '| Vòng | File Agent sửa | Nguồn | Xử lý |', '|---|---|---|---|', ...fixRows] : []),
    ...(r.designIssue ? ['', `Lỗi do thiết kế, đã gửi phiếu cho Thiết kế module: ${r.designIssue}`] : []),
    END,
  ].join('\n');
  const start = md.indexOf(BEGIN);
  const stop = md.indexOf(END);
  if (start >= 0 && stop > start) return md.slice(0, start) + section + md.slice(stop + END.length);
  return `${md.trimEnd()}\n\n${section}\n`;
}

function lastLines(file: string, fallback: string, n = 80): string {
  try {
    return readFileSync(file, 'utf8').split(/\r?\n/).slice(-n).join('\n');
  } catch {
    return fallback;
  }
}

function fixPrompt(step: G3Step, log: string): string {
  return [
    'Bạn là Agent sửa khung của AIPSO. Khung project trong thư mục này chưa qua cổng G3.',
    `Bước lỗi: ${G3_STEP_LABEL[step.id]} (lệnh của bước này trong package.json gốc).`,
    'Log lỗi (dòng cuối):',
    '```',
    log,
    '```',
    'Yêu cầu:',
    '- Tìm nguyên nhân gốc và sửa file khung hoặc file cấu hình cho bước này đạt. Sửa ít nhất có thể, không viết chức năng nghiệp vụ.',
    '- KHÔNG sửa docs/, acceptance/, CONSTITUTION.md, PROMPT.md, backend/prisma/schema.prisma. KHÔNG cài thêm gói, KHÔNG đổi phiên bản thư viện trong package.json, KHÔNG chạy db:reset.',
    '- Nếu lỗi nằm ở thiết kế (tài liệu docs/ mâu thuẫn, thiếu endpoint, sai tên) thì không vá, ghi vào designIssue.',
    '- Sửa xong chạy lại đúng lệnh của bước lỗi để kiểm.',
    'Kết thúc câu trả lời bằng MỘT dòng JSON duy nhất: {"fixed":["đường/dẫn"],"designIssue":null} hoặc {"fixed":[],"designIssue":"mô tả lỗi thiết kế"}.',
  ].join('\n');
}

const failed = (steps: G3Step[]) => steps.length < 6 || steps.some((s) => !s.ok);

/**
 * Việc G3 chạy thật (UC-18) và Agent sửa khung (UC-24, FR-57): chạy 6 bước trên khung; lỗi thì Claude Code sửa trong
 * phạm vi quyền, kiểm diff bằng code, tối đa 2 vòng, chạy lại từ lint. Vòng sửa nằm trong việc này nên đồ thị không vòng.
 */
export function g3Task(input: Pick<TeamInput, 'runMode'>, rt: G3Runtime, o: { templatePaths?: Set<string>; packsDir?: string } = {}): TeamTask<G3Report> {
  return {
    id: 'g3',
    agent: 'validator',
    step: 'scaffold',
    userInput: { runMode: input.runMode },
    inputs: ['scaffold'],
    output: { kind: 'g3', path: ARTIFACT_PATHS.g3, schema: G3Report },
    gateId: 'G3',
    gate: (r) => (r.status === 'passed' ? [] : r.steps.filter((s) => !s.ok).map((s) => `[G3] ${G3_STEP_LABEL[s.id]} lỗi: ${s.tail.split('\n').filter(Boolean).at(-1) ?? ''}`)),
    run: async (ctx: AgentContext) => {
      const sc = ctx.inputs.scaffold as ScaffoldReport;
      const khung = join(rt.projectDir, sc.outDir);
      const key = scaffoldKey(sc);
      const fixDir = join(rt.aipsoDir, 'design', 'g3-fixes');
      const logDir = join(rt.aipsoDir, 'runs', ctx.runId, 'g3');
      const templates = o.templatePaths ?? templatePaths(o.packsDir);
      const check = async (from?: 'lint') => {
        try {
          return await runG3Checks(khung, rt.shell, { from, logDir });
        } catch (e) {
          if (e instanceof G3Blocked) throw new AwaitUserError('M3', e.message);
          throw e;
        }
      };

      // Bản vá lưu từ lần trước cho đúng bản khung này: áp trước, chỉ gọi AI khi vẫn lỗi.
      const patchesApplied: string[] = [];
      if (existsSync(fixDir)) {
        for (const f of readdirSync(fixDir).filter((n) => n.startsWith(`${key}-`) && n.endsWith('.json')).sort()) {
          if (applyPatch(khung, JSON.parse(readFileSync(join(fixDir, f), 'utf8')) as FileChange[])) patchesApplied.push(f);
        }
      }

      let steps = await check();
      const fixes: G3Fix[] = [];
      let designIssue: string | null = null;
      let rounds = 0;
      while (failed(steps) && rt.codeAgent && rounds < MAX_FIX_ROUNDS && !designIssue) {
        rounds++;
        const bad = steps.at(-1)!;
        const before = snapshot(khung);
        const res = await rt.codeAgent.run({
          cwd: khung,
          prompt: fixPrompt(bad, lastLines(join(logDir, `${bad.id}.log`), bad.tail)),
          allow: FIX_ALLOW,
          deny: FIX_DENY,
          model: ctx.level === 'stronger-model' ? (rt.strongerModel ?? rt.fixModel) : rt.fixModel,
          timeoutMs: FIX_TIMEOUT_MS,
        });
        if (res.limited) throw new AiUnavailableError('Hết hạn mức gói Claude khi Agent sửa khung đang chạy. Chờ mở lại rồi bấm Chạy tiếp.');
        const changes = diffSnapshots(before, snapshot(khung));
        const files = changes.map((c) => ({ path: c.path, origin: templates.has(c.path) ? ('template' as const) : ('design' as const) }));
        const summary = res.text.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('{'))?.slice(0, 200) ?? '';
        const violations = fixViolations(changes);
        if (violations.length) {
          // Kiểm diff bằng code, không chỉ tin quyền của Claude Code: chạm file cấm thì bỏ cả vòng.
          restore(khung, changes);
          fixes.push({ round: rounds, files, summary, reverted: violations.join('; ') });
          continue;
        }
        fixes.push({ round: rounds, files, summary, reverted: null });
        if (changes.length) {
          mkdirSync(fixDir, { recursive: true });
          writeFileSync(join(fixDir, `${key}-${rounds}.json`), JSON.stringify(changes), 'utf8');
        }
        const verdict = parseFixVerdict(res.text);
        if (verdict.designIssue) {
          designIssue = verdict.designIssue;
          ctx.openTicket({ artifact: 'design', severity: 'critical', title: 'Khung chưa qua G3 vì lỗi thiết kế', detail: `${G3_STEP_LABEL[bad.id]}: ${verdict.designIssue}` });
          break;
        }
        const fromDesign = files.filter((f) => f.origin === 'design');
        if (fromDesign.length) {
          ctx.openTicket({
            artifact: 'design',
            severity: 'major',
            title: 'Agent sửa khung phải sửa file sinh từ thiết kế',
            detail: `Bước ${G3_STEP_LABEL[bad.id]} lỗi; đã sửa tại khung: ${fromDesign.map((f) => f.path).join(', ')}. Sửa tại nguồn để lần dựng khung sau không lỗi lại.`,
          });
        }
        steps = [...steps.filter((s) => s.id === 'install'), ...(await check('lint'))];
      }

      const report: G3Report = { status: failed(steps) ? 'failed' : 'passed', rounds, steps, fixes, patchesApplied, designIssue };
      const bao = join(khung, 'BAO-CAO-KHUNG.md');
      if (existsSync(bao)) writeFileSync(bao, upsertG3Section(readFileSync(bao, 'utf8'), report), 'utf8');
      if (report.status === 'passed' && existsSync(join(khung, '.git'))) {
        await rt.shell.run('git', ['add', '-A'], { cwd: khung, timeoutMs: 60_000 });
        await rt.shell.run('git', ['commit', '-q', '-m', 'chore: khung qua G3'], { cwd: khung, timeoutMs: 60_000 });
      }
      if (report.status === 'failed' && !designIssue && input.runMode === 'review' && rounds >= MAX_FIX_ROUNDS) {
        throw new AwaitUserError('M3', 'Khung chưa qua G3 sau 2 vòng sửa. Xem log ở M4, sửa hoặc bấm Chạy tiếp để thử lại.');
      }
      return report;
    },
  };
}

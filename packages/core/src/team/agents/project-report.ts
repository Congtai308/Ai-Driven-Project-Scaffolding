import { FULL_PROMPT_PATH, renderFullPrompt } from './full-prompt';
import { parseAcceptanceReport } from '../runtime/acceptance';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  ARTIFACT_PATHS,
  COST_EXTRA,
  COST_EXTRA_LABEL,
  EXTRACT_FLAG_LABEL,
  G3_STEP_LABEL,
  STORE_PATHS,
  buildPartPath,
  callUsd,
  freshTokens,
  paidUsd,
  tokenUsd,
  type Acceptance,
  type ArchReview,
  type ArchitectureDoc,
  type BuildPartResult,
  type ChangeRequest,
  type Confirmed,
  type CostPart,
  type CriticReview,
  type DomainModel,
  type Extracted,
  type G3Report,
  type LlmCallRecord,
  type ProjectCost,
  type Proposal,
  type QualityReview,
  type ScaffoldReport,
  type SpecDoc,
  type TestDisputes,
  type TestsDoc,
  type TopicFile,
} from '@aipco/contracts';
import type { Blueprint } from '@aipco/blueprint';
import { buildPlan } from '../../assemble/modules';
import { table } from '../../util';
import { projectCost } from '../project-cost';
import { renderScaffoldReport } from './report';

import { qualityWarnings } from './quality-warnings';
/** Đường dẫn báo cáo dự án và thư mục đầu vào trong khung (S2-91). Build Agent không được sửa (zones.ts). */
export const PROJECT_REPORT_PATH = 'docs/BAO-CAO-DU-AN.md';
export const REPORT_INPUT_DIR = 'docs/input';

/** Cách tính tiền theo chế độ AI (S2-89): gói Claude thì tiền gói theo token chưa cache, API key thì giá API. */
export interface ReportCost {
  vndPerUsd: number;
  plan: { usdPerMonth: number; tokensPerMonth: number } | null;
  /** Model Build đang đặt: phiên Claude Code không ghi model. */
  buildModel: string;
}

export interface ProjectReportOptions {
  /** Chép file SRS gốc vào docs/input/ (Settings aipso.report.copyInputs). Tắt thì chỉ có danh sách nguồn. */
  copyInputs: boolean;
  cost?: ReportCost;
  /** Kết quả G3 vừa chạy (chưa ghi vào .aipso khi G3 trượt). */
  g3?: G3Report;
}

/** Dữ liệu của báo cáo, đọc từ .aipso/ và khung. Thiếu phần nào (chưa tới bước) thì null / rỗng. */
export interface ReportData {
  name: string;
  description: string;
  steps: Record<'analyze' | 'design' | 'scaffold' | 'build', string> | null;
  topic: TopicFile | null;
  docs: { file: string; copied: boolean; textCopied: boolean }[];
  extracted: Extracted | null;
  proposal: Proposal | null;
  confirmed: Confirmed | null;
  spec: SpecDoc | null;
  domain: DomainModel | null;
  acceptance: Acceptance | null;
  review: QualityReview | null;
  criticReview: CriticReview | null;
  architecture: ArchitectureDoc | null;
  archReview: ArchReview | null;
  bp: Blueprint | null;
  scaffold: ScaffoldReport | null;
  scaffoldRunId: string;
  g3: G3Report | null;
  parts: BuildPartResult[];
  tests: TestsDoc | null;
  disputes: TestDisputes | null;
  changes: ChangeRequest[];
  calls: LlmCallRecord[];
  /** Tổng thật và một lần chạy không lỗi (L-50); đọc từ ổ đĩa nên chỉ có khi viết báo cáo thật. */
  spend?: ProjectCost;
  decisions: number;
  hdsd: boolean;
  /** Cảnh báo chất lượng kiểm bằng code (S2-113). */
  warnings?: string[];
  /** Báo cáo Playwright trong khung (acceptance-report/results.json). */
  manual?: ReturnType<typeof parseAcceptanceReport>;
}

/**
 * Bộ đọc dữ liệu của báo cáo: đọc từ ổ đĩa (thật) hoặc từ kho trong bộ nhớ (test chạy cả đội Agent). Đường dẫn tương đối,
 * dấu "/". Thiếu file thì null / rỗng.
 */
export interface ReportReaders {
  /** Nội dung file trong .aipso/. */
  aipso(rel: string): string | null;
  /** Nội dung file trong khung. */
  khung(rel: string): string | null;
  /** Tên thư mục con / file trực tiếp trong một thư mục của .aipso/, đã sắp xếp. */
  list(rel: string, kind: 'dir' | 'file'): string[];
}

const readText = (file: string): string | null => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
};
const parse = <T>(t: string | null): T | null => {
  if (t === null) return null;
  try {
    return JSON.parse(t) as T;
  } catch {
    return null;
  }
};
const readJson = <T>(file: string): T | null => parse<T>(readText(file));
const files = (d: string) => {
  try {
    return readdirSync(d, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name).sort();
  } catch {
    return [];
  }
};

/** Bộ đọc trên ổ đĩa. */
export function fsReaders(aipsoDir: string, khungDir: string): ReportReaders {
  return {
    aipso: (rel) => readText(join(aipsoDir, rel)),
    khung: (rel) => readText(join(khungDir, rel)),
    list: (rel, kind) => {
      try {
        return readdirSync(join(aipsoDir, rel), { withFileTypes: true }).filter((e) => (kind === 'dir' ? e.isDirectory() : e.isFile())).map((e) => e.name).sort();
      } catch {
        return [];
      }
    },
  };
}

/** Bộ đọc trên kho trong bộ nhớ (MemoryStore.files, file khung đã ghi): dùng cho test chạy cả đội Agent. */
export function memoryReaders(aipso: Map<string, string>, khung: Map<string, string>): ReportReaders {
  return {
    aipso: (rel) => aipso.get(rel) ?? null,
    khung: (rel) => khung.get(rel) ?? null,
    list: (rel, kind) => {
      const pre = `${rel}/`;
      const names = [...aipso.keys()].filter((k) => k.startsWith(pre)).map((k) => k.slice(pre.length));
      return [...new Set(names.filter((n) => (kind === 'dir' ? n.includes('/') : !n.includes('/'))).map((n) => n.split('/')[0]!))].sort();
    },
  };
}

const PART_ORDER = (p: string) => (p === '_foundation' ? 0 : p === '_integration' ? 2 : 1);

/** Đọc mọi dữ liệu báo cáo qua bộ đọc; không ném lỗi (thiếu thì để trống). */
export function reportDataFrom(r: ReportReaders, docsCopied: { file: string; copied: boolean; textCopied: boolean }[] = []): ReportData {
  const art = <T>(rel: string): T | null => parse<{ data?: T }>(r.aipso(rel))?.data ?? null;
  const project = parse<{ name?: string; description?: string; steps?: ReportData['steps'] }>(r.aipso(STORE_PATHS.project));
  const topic = parse<TopicFile>(r.aipso(STORE_PATHS.topic));
  const parts = r.list('modules', 'dir')
    .map((p) => art<BuildPartResult>(buildPartPath(p)))
    .filter((x): x is BuildPartResult => !!x)
    .sort((a, b) => PART_ORDER(a.part) - PART_ORDER(b.part) || (a.tasks[0] ?? '').localeCompare(b.tasks[0] ?? ''));
  const changes = r.list('requests', 'file')
    .filter((f) => /^CR-\d+\.json$/.test(f))
    .map((f) => parse<ChangeRequest>(r.aipso(`requests/${f}`)))
    .filter((x): x is ChangeRequest => !!x);
  const calls: LlmCallRecord[] = [];
  for (const run of r.list('runs', 'dir')) {
    for (const line of (r.aipso(STORE_PATHS.calls(run)) ?? '').split('\n')) {
      const rec = line.trim() ? parse<LlmCallRecord>(line) : null;
      if (rec) calls.push(rec);
    }
  }
  return {
    name: project?.name ?? topic?.name ?? 'Dự án',
    description: topic?.description ?? project?.description ?? '',
    steps: project?.steps ?? null,
    topic,
    docs: docsCopied,
    extracted: art(ARTIFACT_PATHS.extracted),
    proposal: art(ARTIFACT_PATHS.proposal),
    confirmed: art(ARTIFACT_PATHS.confirmed),
    spec: art(ARTIFACT_PATHS.spec),
    domain: art(ARTIFACT_PATHS.domain),
    acceptance: art(ARTIFACT_PATHS.acceptance),
    review: art(ARTIFACT_PATHS.review),
    criticReview: art(ARTIFACT_PATHS.criticReview),
    architecture: art(ARTIFACT_PATHS.architecture),
    archReview: art(ARTIFACT_PATHS.archReview),
    bp: parse<Blueprint>(r.khung('blueprint.json')),
    scaffold: art(ARTIFACT_PATHS.scaffold),
    scaffoldRunId: parse<{ meta?: { runId?: string } }>(r.aipso(ARTIFACT_PATHS.scaffold))?.meta?.runId ?? '',
    g3: art(ARTIFACT_PATHS.g3),
    parts,
    tests: art(ARTIFACT_PATHS.tests),
    disputes: parse<TestDisputes>(r.aipso(STORE_PATHS.testDisputes)),
    changes,
    calls,
    decisions: (r.khung('DECISIONS.md')?.match(/^\| D\d+ \|/gm) ?? []).length,
    hdsd: r.khung('docs/HDSD.md') !== null,
    warnings: qualityWarnings(r, parse<Blueprint>(r.khung('blueprint.json')), art<TestsDoc>(ARTIFACT_PATHS.tests)?.tests ?? []),
    manual: parseAcceptanceReport(r.khung('acceptance-report/results.json') ?? ''),
  };
}

/** Đọc mọi dữ liệu báo cáo từ .aipso/ và khung trên ổ đĩa. */
export function loadReportData(aipsoDir: string, khungDir: string, docsCopied: { file: string; copied: boolean; textCopied: boolean }[] = []): ReportData {
  return reportDataFrom(fsReaders(aipsoDir, khungDir), docsCopied);
}

/* ---------------------------------------------------------------- render */

/** NFR có test tự động (test NFR sinh bằng code, tiêu đề bắt đầu bằng mã NFR) và NFR không, kèm lý do (S2-95). */
function nfrRows(d: ReportData): string[][] {
  const nfrs = d.spec?.nonFunctional ?? [];
  if (!nfrs.length) return [];
  const tested = nfrs.filter((n) => (d.tests?.tests ?? []).some((t) => t.title.startsWith(`${n.id} `)));
  const reason = (id: string) => d.bp?.nfrTrace.find((x) => x.id === id);
  const rest = nfrs.filter((n) => !tested.includes(n)).map((n) => {
    const t = reason(n.id);
    return `${n.id}: ${t?.setting ? `đã thành cấu hình ${t.setting}, kiểm khi nghiệm thu` : t?.reason || 'kiểm khi nghiệm thu'}`;
  });
  return [
    ['NFR có test tự động', tested.length ? tested.map((n) => n.id).join(', ') : 'Không có'],
    ...(rest.length ? [['NFR không có test tự động', rest.join('; ')]] : []),
  ];
}

const SOURCE_LABEL = { requirement: 'Requirement', rule: 'Quy tắc', api: 'API', seed: 'Seed' } as const;
/** Kỳ vọng của test (các bước kiểm), gọn một dòng để so trước/sau. */
const expectOf = (t: { steps: Record<string, unknown>[] }) =>
  t.steps.map((s) => (s.do === 'request' ? JSON.stringify(s.expect ?? {}) : 'text' in s ? `${String(s.do)} ${String(s.text)}` : 'count' in s ? `${String(s.do)} ${String(s.count)}` : '')).filter(Boolean).join('; ');

/** Test Agent Test đã sửa lúc build (S2-93): căn cứ trích nguyên văn, kỳ vọng trước và sau. */
function fixedTestsSection(d: TestDisputes | null): string[] {
  const rows = (d?.disputes ?? []).filter((x) => x.verdict === 'test-wrong' && x.basis && x.before && x.after);
  if (!rows.length) return [];
  return ['', '**Test đã sửa và căn cứ** (code kiểm: chỉ đổi kỳ vọng, giá trị mới có trong câu trích nguyên văn):', '', table(
    ['Test', 'Căn cứ', 'Câu trích', 'Kỳ vọng trước', 'Kỳ vọng sau'],
    rows.map((x) => [x.id, `${SOURCE_LABEL[x.basis!.source]} ${x.basis!.ref}`, x.basis!.quote, expectOf(x.before as never), expectOf(x.after as never)]),
  )];
}

const n = (x: number) => x.toLocaleString('vi-VN');
const tok = (x: number) => (x >= 1_000_000 ? `${(x / 1_000_000).toFixed(1).replace('.', ',')} triệu` : n(x));
const vnd = (usd: number, rate: number) => `${n(Math.round((usd * rate) / 500) * 500)} đ`;
/** Nhãn lỗi do mẫu của AIPSO (bằng AIPSO_TEMPLATE_TAG của build.ts; test kiểm khớp): báo nhóm phát triển. */
export const TEMPLATE_TAG = '[lỗi mẫu AIPSO]';
const NOT_YET = (step: string) => `_Chưa tới bước ${step}._`;
const STEP_STATE: Record<string, string> = { done: 'Xong', running: 'Đang chạy', paused: 'Tạm dừng', failed: 'Lỗi', pending: 'Chưa làm' };
const AGENT_LABEL: Record<string, string> = {
  extract: 'Trích xuất', spec: 'Spec', domain: 'Mô hình nghiệp vụ', accept: 'Tiêu chí chấp nhận', critic: 'Phản biện', arch: 'Kiến trúc',
  design: 'Thiết kế module', ux: 'UX/UI', test: 'Agent Test', fix: 'Sửa khung', build: 'Build',
};
const STACK_LABEL: Record<string, string> = { react: 'React', vue: 'Vue', nestjs: 'NestJS', spring: 'Spring Boot', aspnet: 'ASP.NET' };
const partName = (p: string) => (p === '_foundation' ? 'Nền tảng' : p === '_integration' ? 'Tích hợp + HDSD' : `Module ${p}`);
const FR = /\bFR-?(\d{1,3})\b/gi;
const frOf = (s: string) => [...new Set([...s.matchAll(FR)].map((m) => `FR-${m[1]!.padStart(2, '0')}`))];
const freshOf = (p: BuildPartResult) => Math.max(0, p.tokensIn - (p.cacheReadTokens ?? 0)) + p.tokensOut;

/** Nguồn trong SRS của một chức năng: mã FR trong mô tả chức năng khớp yêu cầu trích (mục, câu trích); không có mã thì theo nguồn gốc. */
function featureSources(f: { name: string; description: string; origin?: string }, x: Extracted | null): string[] {
  const codes = frOf(`${f.name} ${f.description}`);
  if (!x || !codes.length) return [];
  const out: string[] = [];
  for (const c of codes) {
    const hit = x.items.find((i) => frOf(`${i.source.section} ${i.quote} ${i.action} ${i.note}`).includes(c));
    out.push(hit ? `${c}: ${hit.source.file}${hit.source.section ? ` · ${hit.source.section}` : ''} · ${hit.source.loc}` : c);
  }
  return out;
}

/** Tiền theo chế độ AI của một lượng token (API: giá theo model; gói: token chưa cache × giá gói ÷ sức chứa). */
function money(cost: ReportCost | undefined, apiUsd: number, fresh: number): string {
  if (!cost) return vnd(apiUsd, 26_000);
  return cost.plan ? vnd((fresh * cost.plan.usdPerMonth) / cost.plan.tokensPerMonth, cost.vndPerUsd) : vnd(apiUsd, cost.vndPerUsd);
}

/** Tổng chi phí: token chưa cache, giá trị API, tiền theo chế độ; theo Agent (lời gọi AI + Build). */
function costRows(d: ReportData, cost?: ReportCost) {
  const by = new Map<string, { calls: number; tokens: number; api: number }>();
  const add = (agent: string, calls: number, tokens: number, api: number) => {
    const c = by.get(agent) ?? { calls: 0, tokens: 0, api: 0 };
    by.set(agent, { calls: c.calls + calls, tokens: c.tokens + tokens, api: c.api + api });
  };
  for (const r of d.calls) add(r.agent, 1, r.tokensIn + r.tokensOut, r.cacheHit ? 0 : callUsd(r));
  for (const p of d.parts) add('build', 1, freshOf(p), tokenUsd(cost?.buildModel ?? 'claude-sonnet-5-6', p.tokensIn, p.tokensOut, p.cacheReadTokens ?? 0) ?? 0);
  const rows = [...by].sort((a, b) => b[1].tokens - a[1].tokens);
  const total = rows.reduce((a, [, v]) => ({ calls: a.calls + v.calls, tokens: a.tokens + v.tokens, api: a.api + v.api }), { calls: 0, tokens: 0, api: 0 });
  return { rows, total };
}

/** Báo cáo khung (BAO-CAO-KHUNG.md cũ) nhúng vào mục Thiết kế và khung: bỏ tiêu đề, hạ cấp tiêu đề, đánh số lại 5.x. */
function embeddedScaffold(d: ReportData): string | null {
  const { proposal, confirmed, spec, domain, acceptance, review, architecture, bp, scaffold } = d;
  if (!proposal || !confirmed || !spec || !domain || !review || !architecture || !bp || !scaffold) return null;
  let md: string;
  try {
    md = renderScaffoldReport({
      proposal, confirmed, spec, domain, review, architecture, bp, report: scaffold, runId: d.scaffoldRunId,
      acceptance: acceptance ?? { scenarios: [], flows: [] } as unknown as Acceptance,
      hasAcceptance: !!acceptance?.scenarios.length,
      criticReview: d.criticReview, archReview: d.archReview,
    });
  } catch {
    return null;
  }
  const body = md.split('\n');
  const start = body.findIndex((l) => l.startsWith('## 1.'));
  const stop = body.findIndex((l) => l.startsWith('## 7.'));
  // Cảnh báo lỗi mẫu AIPSO đứng trước mục 1 của báo cáo khung: giữ lại (bỏ dòng có mã lần chạy).
  const warn = body.slice(0, start).filter((l) => l.startsWith('> **Có lỗi mẫu AIPSO**') || (l.startsWith('> - ') && l.includes(TEMPLATE_TAG)));
  return [...warn, ...(warn.length ? [''] : []), ...body.slice(start, stop > start ? stop : undefined)]
    .map((l) => l.replace(/^## (\d)\. /, '### 5.$1. ').replace(/^### (?!5\.)/, '#### '))
    .join('\n')
    .trim();
}

/**
 * docs/BAO-CAO-DU-AN.md (S2-91): báo cáo chi tiết dự án từ đầu vào (SRS) tới đầu ra (khung, build, test, chi phí), kèm ma trận
 * truy vết SRS → chức năng → requirement → module → API/trang → test → commit. Tất định theo dữ liệu (không ghi thời điểm),
 * không dùng AI. Mục chưa tới bước ghi rõ là chưa tới.
 */
export function renderProjectReport(d: ReportData, cost?: ReportCost, g3Override?: G3Report): string {
  const g3 = g3Override ?? d.g3;
  const reqs = d.spec?.requirements ?? [];
  const features = d.confirmed?.features ?? d.proposal?.features ?? [];
  const testsOf = (r: string) => (d.tests?.tests ?? []).filter((t) => t.scope === r);
  const built = d.parts.map((p) => p.g4.acceptance).filter((a): a is NonNullable<typeof a> => !!a);
  // AIPSO chưa chạy bộ test nhưng khung có báo cáo Playwright (người dùng tự chạy): dùng báo cáo đó thay vì ghi "chưa chạy".
  const byHand = !built.length && !!d.manual?.total;
  const accs = byHand ? [d.manual!] : built;
  const accPassed = accs.reduce((a, x) => a + x.passed, 0);
  const accTotal = accs.reduce((a, x) => a + x.total, 0);
  const failedIds = accs.flatMap((a) => a.failed.map((f) => f.id));
  const { rows: costByAgent, total } = costRows(d, cost);
  const modeNote = !cost ? 'theo giá API (chưa có cấu hình chế độ AI)' : cost.plan ? `theo gói Claude ${cost.plan.usdPerMonth} USD/tháng, sức chứa ước tính ${tok(cost.plan.tokensPerMonth)} token chưa cache` : 'theo giá API (dùng API key)';
  const docKind = d.topic?.source.kind ?? (d.docs.length ? 'docs' : 'knowledge');

  const summary = table(['Mục', 'Giá trị'], [
    ['Đề tài', d.name],
    ['Mô tả', d.description],
    ['Nguồn yêu cầu', docKind === 'docs' ? `${d.docs.length || (d.topic?.source.kind === 'docs' ? d.topic.source.files.length : 0)} tài liệu (mục 2)` : `Bộ tri thức: ${d.topic?.source.kind === 'knowledge' ? d.topic.source.system : '—'}`],
    ['Stack', `${STACK_LABEL[d.bp?.stack.frontend ?? 'react'] ?? d.bp?.stack.frontend} · ${STACK_LABEL[d.bp?.stack.backend ?? 'nestjs'] ?? d.bp?.stack.backend} · Prisma · PostgreSQL${d.bp?.stack.locked ? ' (đã khóa)' : ''}`],
    ['Tiến độ 4 bước', d.steps ? (['analyze', 'design', 'scaffold', 'build'] as const).map((s, i) => `${['Phân tích', 'Kiến trúc', 'Dựng khung', 'Build'][i]}: ${STEP_STATE[d.steps![s]] ?? d.steps![s]}`).join(' · ') : '—'],
    ['Chức năng · requirement', `${n(features.length)} chức năng · ${n(reqs.length)} requirement`],
    ['Chất lượng requirement (G1)', d.review ? `${Math.round(d.review.score)}/100` : '—'],
    ['Khung chạy được (G3)', g3 ? `${g3.status === 'passed' ? 'Đạt' : 'Chưa đạt'} (${g3.rounds} vòng sửa)` : '—'],
    ['Build (G4)', d.parts.length ? `${d.parts.filter((p) => p.g4.passed).length}/${d.parts.length} phần đạt` : '—'],
    ['Test nghiệm thu', accTotal ? `${n(accPassed)}/${n(accTotal)} đạt${byHand ? ' (chạy tay)' : ''}` : d.tests ? `${n(d.tests.tests.length)} test đã sinh, chưa chạy` : '—'],
    ['Token · chi phí', `${tok(total.tokens)} token · ${money(cost, total.api, total.tokens)} (${modeNote})`],
  ]);

  const inputs: string[] = [];
  if (docKind === 'docs') {
    const listed = d.topic?.source.kind === 'docs' ? d.topic.source.files : d.docs.map((x) => x.file);
    const srcInfo = (f: string) => d.extracted?.sources.find((s) => s.file === f);
    inputs.push(
      table(['Tài liệu', 'Bản gốc trong khung', 'Bản văn bản có số dòng', 'Khối văn bản', 'Ghi chú'], listed.map((f) => {
        const c = d.docs.find((x) => x.file === f);
        const s = srcInfo(f);
        return [f, c?.copied ? `[input/${f}](input/${encodeURI(f)})` : 'không chép', c?.textCopied ? `[input/${f}.md](input/${encodeURI(f)}.md)` : '—', s ? n(s.blocks) : '—', s?.problem ?? (s?.skipped?.length ? `Bỏ qua: ${s.skipped.join(', ')}` : '')];
      })),
    );
    if (d.extracted) {
      const flags = (k: keyof typeof EXTRACT_FLAG_LABEL) => d.extracted!.items.filter((i) => i.flags.includes(k)).length;
      inputs.push('', `Agent Trích xuất đọc được **${n(d.extracted.items.length)} yêu cầu** (mã X01…): ${EXTRACT_FLAG_LABEL.ambiguous} ${flags('ambiguous')} · ${EXTRACT_FLAG_LABEL.conflict} ${flags('conflict')} · ${EXTRACT_FLAG_LABEL.missing} ${flags('missing')}.`);
      if (d.extracted.conflicts.length) inputs.push('', '**Mâu thuẫn trong tài liệu:**', '', table(['Yêu cầu', 'Ghi chú'], d.extracted.conflicts.map((c) => [c.items.join(', '), c.note])));
    } else inputs.push('', NOT_YET('Trích xuất'));
  } else {
    inputs.push(`Đề tạo từ bộ tri thức **${d.topic?.source.kind === 'knowledge' ? d.topic.source.system : '—'}**, không có file SRS. Mô tả đề: ${d.description || '—'}`);
  }

  const answers = d.confirmed?.answers ?? [];
  const clarify = answers.length
    ? table(['Câu hỏi', 'Trả lời', 'Gợi ý của Spec', 'Ai quyết'], answers.map((a) => [a.question, a.answer, a.suggested, a.decidedBy === 'user' ? 'Người dùng' : 'Agent (mặc định)']))
    : d.confirmed ? '_Không có câu hỏi cần làm rõ._' : NOT_YET('Làm rõ yêu cầu');

  const reqsOf = (f: string) => reqs.filter((r) => r.featureId === f).map((r) => r.id);
  const analysis = features.length
    ? [
        table(['Mã', 'Chức năng', 'Module', 'Ưu tiên', 'Nguồn', 'Requirement'], features.map((f) => [
          f.id, f.name, f.module, f.priority,
          f.origin === 'extra' ? 'Bổ trợ (Spec đề xuất)' : f.origin === 'cr' ? 'Yêu cầu bổ sung' : featureSources(f, d.extracted).join('; ') || (docKind === 'docs' ? 'Tài liệu (không có mã FR)' : 'Bộ tri thức'),
          reqsOf(f.id).join(', ') || '—',
        ])),
        ...(d.spec?.nonFunctional.length ? ['', '**Yêu cầu phi chức năng:**', '', table(['Mã', 'Loại', 'Yêu cầu', 'Số đo'], d.spec.nonFunctional.map((x) => [x.id, x.category, x.statement, x.metric]))] : []),
        ...(d.domain ? ['', `Mô hình nghiệp vụ: ${d.domain.roles.length} vai trò, ${d.domain.entities.length} thực thể, ${d.domain.rules.length} quy tắc BR, ${d.domain.states.length} vòng đời trạng thái.`] : []),
      ].join('\n')
    : NOT_YET('Phân tích');

  const scaffoldMd = embeddedScaffold(d);
  const g3Md = g3
    ? [
        `**Chạy thử khung (G3): ${g3.status === 'passed' ? 'Đạt' : 'Chưa đạt'}** · ${g3.rounds} vòng sửa của Agent sửa khung${g3.patchesApplied.length ? ` · áp lại ${g3.patchesApplied.length} bản vá đã lưu` : ''}.`,
        '',
        table(['Bước', 'Kết quả', 'Thời gian'], g3.steps.map((s) => [G3_STEP_LABEL[s.id], s.ok ? 'Đạt' : 'Lỗi', `${(s.ms / 1000).toFixed(1).replace('.', ',')} giây`])),
        ...(g3.fixes.length ? ['', table(['Vòng', 'File Agent sửa', 'Nguồn', 'Xử lý'], g3.fixes.flatMap((f) => f.files.map((x) => [String(f.round), `\`${x.path}\``, x.origin === 'template' ? `${TEMPLATE_TAG} mẫu stack pack` : 'sinh từ thiết kế (đã mở phiếu)', f.reverted ? `Hoàn tác: ${f.reverted}` : 'Giữ'])))] : []),
        ...(g3.designIssue ? ['', `Lỗi do thiết kế, đã gửi phiếu cho Thiết kế module: ${g3.designIssue}`] : []),
      ].join('\n')
    : NOT_YET('Dựng khung (G3)');

  const build = d.parts.length
    ? [
        table(['Phần', 'Task', 'Commit', 'G4', 'Test nghiệm thu', 'Vòng sửa', 'Token mới'], d.parts.map((p) => [
          partName(p.part), p.tasks.join(', '), `\`${p.commit.slice(0, 7)}\``, p.g4.passed ? 'Đạt' : 'Trượt',
          p.g4.acceptance ? `${p.g4.acceptance.passed}/${p.g4.acceptance.total}${p.g4.acceptance.failed.length ? ` (trượt ${p.g4.acceptance.failed.map((f) => f.id).join(', ')})` : ''}` : '—',
          String(p.rounds), tok(freshOf(p)),
        ])),
        ...(d.disputes?.disputes.length
          ? ['', '**Agent Test xét lại test trượt:**', '', table(['Test', 'Phần', 'Kết luận', 'Lý do'], d.disputes.disputes.map((x) => [x.id, partName(x.part), x.verdict === 'test-wrong' ? 'Test sai đặc tả, đã sửa test' : 'Test đúng, Build sửa code', x.reason]))]
          : []),
        ...fixedTestsSection(d.disputes),
        '',
        d.hdsd ? 'Hướng dẫn sử dụng: [HDSD.md](HDSD.md).' : '_Chưa có hướng dẫn sử dụng (viết ở phần Tích hợp)._',
      ].join('\n')
    : NOT_YET('Build');

  const uncovered = reqs.filter((r) => !testsOf(r.id).length).map((r) => r.id);
  const flaky = [...new Set(d.parts.flatMap((p) => p.g4.acceptance?.flaky ?? []))].sort();
  const pending = [
    ['Requirement chưa có test nghiệm thu', d.tests ? (uncovered.length > 30 ? `${uncovered.length}: ${uncovered.slice(0, 30).join(', ')} và ${uncovered.length - 30} requirement khác` : uncovered.join(', ') || 'Không có') : 'Chưa sinh test'],
    ['Test bị bỏ khi sinh (sai thiết kế)', d.tests?.dropped.length ? d.tests.dropped.map((x) => `${x.id}: ${x.reason}`).join('; ') : 'Không có'],
    ['Test nghiệm thu còn trượt', failedIds.length ? failedIds.join(', ') : accTotal ? 'Không có' : 'Chưa chạy'],
    ...nfrRows(d),
    ...(flaky.length ? [['Test chập chờn (trượt lần đầu, đạt khi chạy lại)', flaky.join(', ')]] : []),
    ['Giả định Agent tự chọn', d.decisions ? `${d.decisions} giả định, xem [DECISIONS.md](../DECISIONS.md)` : 'Không có'],
  ];

  const spendPart = (p: CostPart) => [n(p.calls), tok(freshTokens(p)), vnd(paidUsd(p, cost?.plan ?? null, d.spend?.quota), cost?.vndPerUsd ?? 26_000)];
  const costMd = costByAgent.length
    ? [
        ...(d.spend?.total.calls ? [
          table(['Cả dự án', 'Lời gọi / phiên', 'Token chưa cache', 'Tiền'], [
            ['**Một lần chạy không lỗi**', ...spendPart(d.spend.clean)],
            ...COST_EXTRA.filter((k) => d.spend!.extra[k]?.calls).map((k) => [`Tốn thêm: ${COST_EXTRA_LABEL[k].toLowerCase()}`, ...spendPart(d.spend!.extra[k]!)]),
            ['**Tổng thực tế**', ...spendPart(d.spend.total)],
          ]),
          '',
          ...(d.spend.unfinished.length ? [`Số của một lần chạy không lỗi còn thiếu phần của: ${d.spend.unfinished.join(', ')} (chưa xong).`, ''] : []),
        ] : []),
        `Tiền ${modeNote}.`,
        '',
        table(['Agent', 'Lời gọi / phiên', 'Token chưa cache', 'Tiền'], [
          ...costByAgent.map(([a, v]) => [AGENT_LABEL[a] ?? a, n(v.calls), tok(v.tokens), money(cost, v.api, v.tokens)]),
          ['**Tổng**', n(total.calls), tok(total.tokens), money(cost, total.api, total.tokens)],
        ]),
      ].join('\n')
    : '_Chưa có lời gọi AI._';

  const crMd = d.changes.length
    ? table(['Mã', 'Nội dung', 'Trạng thái'], d.changes.map((c) => [c.id, c.text.length > 160 ? `${c.text.slice(0, 157)}…` : c.text, { queued: 'Chờ', running: 'Đang chạy', paused: 'Tạm dừng', done: 'Xong', failed: 'Lỗi', cancelled: 'Đã hủy' }[c.status]]))
    : '_Chưa có yêu cầu bổ sung._';

  // Phần build chứa module (theo kế hoạch build của khung: nền tảng giữ module đăng nhập, module gắn kèm nằm trong phần của module cha).
  let plan: ReturnType<typeof buildPlan> | null = null;
  try {
    plan = d.bp ? buildPlan(d.bp) : null;
  } catch {
    plan = null;
  }
  const partOfModule = (m: string | undefined): BuildPartResult | undefined => {
    if (!m) return d.parts.find((p) => p.part === '_integration');
    const own = plan ? [plan.foundation, ...plan.modules].find((x) => x.moduleId === m || x.zone.includes(`backend/src/modules/${m}/**`)) : undefined;
    const key = own ? (own.key === 'foundation' ? '_foundation' : own.moduleId!) : m;
    return d.parts.find((p) => p.part === key);
  };
  const trace = reqs.length
    ? table(['Requirement', 'Chức năng', 'Nguồn trong SRS', 'Module', 'API', 'Trang', 'Test', 'Commit'], reqs.map((r) => {
        const f = features.find((x) => x.id === r.featureId);
        const mod = d.bp?.modules.find((m) => m.requirements.includes(r.id))?.id;
        const eps = (d.bp?.endpoints ?? []).filter((e) => e.requirements.includes(r.id));
        const pages = (d.bp?.pages ?? []).filter((p) => p.requirements.includes(r.id));
        const ts = testsOf(r.id);
        const commit = partOfModule(mod)?.commit ?? null;
        return [
          `${r.id} ${r.title}`, f ? `${f.id} ${f.name}` : r.featureId,
          f ? featureSources(f, d.extracted).join('; ') || '—' : '—',
          mod ?? '—',
          eps.length ? `${eps.length}: ${eps.slice(0, 2).map((e) => `\`${e.method} ${e.path}\``).join(', ')}${eps.length > 2 ? '…' : ''}` : '—',
          pages.length ? pages.slice(0, 3).map((p) => `\`${p.route}\``).join(', ') + (pages.length > 3 ? '…' : '') : '—',
          ts.length ? `${ts.length}${ts.some((t) => failedIds.includes(t.id)) ? ' (có trượt)' : ''}` : '—',
          d.parts.length && commit ? `\`${commit.slice(0, 7)}\`` : '—',
        ];
      }))
    : NOT_YET('Phân tích');

  return [
    `# Báo cáo dự án: ${d.name}`,
    '',
    '> AIPSO tự viết và cập nhật báo cáo này sau mỗi bước (dựng khung, build, yêu cầu bổ sung). Không sửa tay: lần cập nhật sau sẽ ghi đè. Số liệu lấy từ `.aipso/` của dự án.',
    '',
    '**Mục lục:** 1. Tóm tắt · 2. Đầu vào · 3. Làm rõ yêu cầu · 4. Phân tích · 5. Thiết kế và khung · 6. Build · 7. Nghiệm thu và tồn đọng · 8. Chi phí · 9. Yêu cầu bổ sung · Phụ lục A. Ma trận truy vết · Phụ lục B. Tài liệu trong khung',
    '',
    '## 1. Tóm tắt',
    '',
    summary,
    '',
    '## 2. Đầu vào',
    '',
    ...inputs,
    '',
    '## 3. Làm rõ yêu cầu',
    '',
    clarify,
    '',
    '## 4. Phân tích',
    '',
    analysis,
    '',
    '## 5. Thiết kế và khung',
    '',
    scaffoldMd ?? NOT_YET('Dựng khung'),
    '',
    '### Chạy thử khung',
    '',
    g3Md,
    '',
    '## 6. Build',
    '',
    build,
    '',
    '## 7. Nghiệm thu và tồn đọng',
    '',
    table(['Mục', 'Tình trạng'], pending),
    '',
    ...(d.warnings?.length ? ['**Cảnh báo chất lượng** (kiểm bằng code, không chặn):', '', ...d.warnings.map((w) => `- ${w}`), ''] : []),
    '## 8. Chi phí',
    '',
    costMd,
    '',
    '## 9. Yêu cầu bổ sung',
    '',
    crMd,
    '',
    '## Phụ lục A. Ma trận truy vết',
    '',
    'Mỗi requirement đi từ nguồn trong tài liệu yêu cầu tới chức năng, module, API, trang, test nghiệm thu và commit đã build.',
    '',
    trace,
    '',
    '## Phụ lục B. Tài liệu trong khung',
    '',
    table(['Tài liệu', 'Nội dung'], [
      ['[REQUIREMENTS.md](REQUIREMENTS.md)', 'Requirement chi tiết: luồng, lỗi nguyên văn, ràng buộc'],
      ['[ARCHITECTURE.md](ARCHITECTURE.md)', 'Kiến trúc, module, yêu cầu phi chức năng'],
      ['[DATABASE.md](DATABASE.md) · [API.md](API.md) · [FRONTEND.md](FRONTEND.md)', 'Dữ liệu, API, trang'],
      ['[DESIGN.md](DESIGN.md)', 'Giao diện đã duyệt'],
      ['[TESTING.md](TESTING.md)', 'Test nghiệm thu'],
      ['[TASKS.md](TASKS.md)', 'Kế hoạch build theo task'],
      ['[../DECISIONS.md](../DECISIONS.md)', 'Quyết định kiến trúc (ADR) và giả định'],
      ...(d.hdsd ? [['[HDSD.md](HDSD.md)', 'Hướng dẫn sử dụng']] : []),
      ['[input/](input/README.md)', 'Tài liệu yêu cầu đầu vào'],
    ]),
    '',
  ].join('\n');
}

/** docs/input/README.md: danh sách nguồn yêu cầu. */
function inputReadme(d: ReportData, copyInputs: boolean): string {
  const t = d.topic;
  if (t?.source.kind === 'knowledge') return `# Đầu vào\n\nĐề tạo từ bộ tri thức **${t.source.system}**, không có tài liệu yêu cầu.\n\nMô tả đề: ${t.description}\n`;
  const rows = d.docs.map((x) => [x.file, x.copied ? `[${x.file}](${encodeURI(x.file)})` : 'không chép', x.textCopied ? `[${x.file}.md](${encodeURI(x.file)}.md)` : '—']);
  return [
    '# Đầu vào',
    '',
    copyInputs ? 'Tài liệu yêu cầu người dùng đưa vào AIPSO, kèm bản văn bản có số dòng (⟦dòng n⟧) để đối chiếu nguồn trong báo cáo.' : 'Theo cài đặt, AIPSO không chép tài liệu yêu cầu vào khung (Settings `aipso.report.copyInputs`). Bản gốc nằm trong `.aipso/input/` của dự án.',
    '',
    table(['Tài liệu', 'Bản gốc', 'Bản văn bản'], rows),
    '',
    'Báo cáo dự án: [../BAO-CAO-DU-AN.md](../BAO-CAO-DU-AN.md).',
    '',
  ].join('\n');
}

const sameFile = (a: string, b: string) => {
  try {
    const sa = statSync(a);
    const sb = statSync(b);
    return sa.size === sb.size && readFileSync(a).equals(readFileSync(b));
  } catch {
    return false;
  }
};
const writeIfChanged = (file: string, text: string): boolean => {
  try {
    if (readFileSync(file, 'utf8') === text) return false;
  } catch {
    /* chưa có */
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text, 'utf8');
  return true;
};

/**
 * Ghi docs/BAO-CAO-DU-AN.md và docs/input/ vào khung (S2-91). Chỉ ghi file đổi nội dung; trả về đường dẫn tương đối (trong khung)
 * đã ghi để người gọi commit riêng. Không có khung thì không làm gì.
 */
export function writeProjectReport(aipsoDir: string, khungDir: string, o: ProjectReportOptions): string[] {
  if (!existsSync(khungDir)) return [];
  const changed: string[] = [];
  const topic = readJson<TopicFile>(join(aipsoDir, STORE_PATHS.topic));
  const listed = topic?.source.kind === 'docs' ? topic.source.files : files(join(aipsoDir, STORE_PATHS.docs));
  const docs = listed.map((file) => {
    const src = join(aipsoDir, STORE_PATHS.docs, file);
    const text = join(aipsoDir, 'input', 'sources', `${file}.md`);
    const dst = join(khungDir, REPORT_INPUT_DIR, file);
    const dstText = join(khungDir, REPORT_INPUT_DIR, `${file}.md`);
    let copied = false;
    let textCopied = false;
    if (o.copyInputs && existsSync(src)) {
      if (!sameFile(src, dst)) {
        mkdirSync(dirname(dst), { recursive: true });
        copyFileSync(src, dst);
        changed.push(`${REPORT_INPUT_DIR}/${file}`);
      }
      copied = true;
    }
    if (o.copyInputs && existsSync(text)) {
      if (writeIfChanged(dstText, readFileSync(text, 'utf8'))) changed.push(`${REPORT_INPUT_DIR}/${file}.md`);
      textCopied = true;
    }
    return { file, copied, textCopied };
  });
  const loaded = loadReportData(aipsoDir, khungDir, docs);
  const d: ReportData = { ...loaded, spend: projectCost(aipsoDir, loaded.parts) };
  if (writeIfChanged(join(khungDir, REPORT_INPUT_DIR, 'README.md'), inputReadme(d, o.copyInputs))) changed.push(`${REPORT_INPUT_DIR}/README.md`);
  if (writeIfChanged(join(khungDir, PROJECT_REPORT_PATH), renderProjectReport(d, o.cost, o.g3))) changed.push(PROJECT_REPORT_PATH);
  const full = renderFullPrompt(khungDir);
  if (full !== null && writeIfChanged(join(khungDir, FULL_PROMPT_PATH), full)) changed.push(FULL_PROMPT_PATH);
  return changed;
}

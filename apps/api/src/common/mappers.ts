import { STACK_CATALOG, type ProjectInput, type StackCombo } from '@aipco/blueprint';
import type { AnalysisSummaryDto, BuildInfoDto, ProjectDto, ProjectListItemDto, RunDto, StackDto } from '@aipco/contracts';
import type { projects, runs } from '@aipco/db';

type ProjectRow = typeof projects.$inferSelect;
type RunRow = typeof runs.$inferSelect;

export function stackDto(c: StackCombo): StackDto {
  return { id: c.id, label: c.label, tier: c.tier, packId: c.packId, frontend: c.frontend, backend: c.backend, available: c.available };
}

export function comboOf(packId: string): StackCombo {
  return STACK_CATALOG.find((c) => c.packId === packId) ?? STACK_CATALOG[0]!;
}

interface RawBuildReport {
  step?: BuildInfoDto['step'];
  appUrl?: string | null;
  acceptance?: { passed: number; total: number } | null;
  tasks?: { done: number; total: number };
  costUsd?: number | null;
  numTurns?: number | null;
  warnings?: string[];
}

/** Run build: chỉ đưa số liệu cần hiển thị – không lộ đường dẫn thư mục build hay pid. */
function buildInfo(r: RunRow): BuildInfoDto {
  const b = (r.report ?? {}) as RawBuildReport;
  return {
    step: b.step ?? 'prepare',
    appUrl: b.appUrl ?? null,
    acceptance: b.acceptance ? { passed: b.acceptance.passed, total: b.acceptance.total } : null,
    tasks: b.tasks ? { done: b.tasks.done, total: b.tasks.total } : { done: 0, total: 0 },
    costUsd: b.costUsd ?? null,
    numTurns: b.numTurns ?? null,
    resumable: (r.status === 'CANCELLED' || r.status === 'FAILED') && Boolean(r.outDir),
    warnings: Array.isArray(b.warnings) ? b.warnings.map(String) : [],
  };
}

export function runDto(r: RunRow): RunDto {
  const isBuild = r.kind === 'build';
  return {
    id: r.id,
    projectId: r.projectId,
    kind: r.kind as RunDto['kind'],
    status: r.status as RunDto['status'],
    provider: r.provider,
    model: r.model,
    packVersion: r.packVersion,
    report: isBuild ? null : ((r.report as RunDto['report']) ?? null),
    build: isBuild ? buildInfo(r) : null,
    tokensIn: r.tokensIn,
    tokensOut: r.tokensOut,
    durationMs: r.durationMs,
    error: r.error,
    createdAt: r.createdAt.toISOString(),
    finishedAt: r.finishedAt?.toISOString() ?? null,
  };
}

interface RawAnalysis {
  project?: { summary?: string };
  requirements?: Array<{ id: string; title: string; priority: string; description: string }>;
  modules?: Array<{ id: string; name: string }>;
  clarifications?: Array<{ id: string; question: string; options: string[]; default: string }>;
}

export function analysisDto(raw: unknown): AnalysisSummaryDto | null {
  if (!raw) return null;
  const a = raw as RawAnalysis;
  return {
    summary: a.project?.summary ?? '',
    requirements: (a.requirements ?? []).map((r) => ({ id: r.id, title: r.title, priority: r.priority, description: r.description })),
    modules: (a.modules ?? []).map((m) => ({ id: m.id, name: m.name })),
    clarifications: (a.clarifications ?? []).map((c) => ({ id: c.id, question: c.question, options: c.options, default: c.default })),
  };
}

export function projectDto(p: ProjectRow, projectRuns: RunRow[]): ProjectDto {
  return {
    id: p.id,
    name: p.name,
    status: p.status as ProjectDto['status'],
    input: p.input as ProjectInput,
    stack: stackDto(comboOf(p.stackPackId)),
    stackLocked: p.stackLocked,
    analysis: analysisDto(p.analysis),
    answers: (p.answers as Record<string, string> | null) ?? null,
    error: p.error,
    runs: projectRuns.map(runDto),
    createdAt: p.createdAt.toISOString(),
  };
}

export function projectListItem(p: ProjectRow): ProjectListItemDto {
  return { id: p.id, name: p.name, status: p.status as ProjectListItemDto['status'], stackLocked: p.stackLocked, createdAt: p.createdAt.toISOString(), stackLabel: comboOf(p.stackPackId).label };
}

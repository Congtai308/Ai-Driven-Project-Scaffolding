import { agentSteps, buildReports, desc, eq, projects, runs, type Db } from '@aipco/db';
import type { AgentMetricDto, BuildReportBody, BuildReportDto, GenerationMetricDto, MetricsSummaryDto } from '@aipco/contracts';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CONFIG, DB, type AppConfig, type Price } from '../config';

type Tok = { input: number; output: number; cacheRead?: number; cacheWrite?: number };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const dayOf = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class MetricsService {
  constructor(@Inject(DB) private readonly db: Db, @Inject(CONFIG) private readonly cfg: AppConfig) {}

  /** Giá theo tiền tố model dài nhất khớp; không có → null (không đoán giá). */
  private price(model: string): Price | undefined {
    const key = Object.keys(this.cfg.PRICES).filter((k) => model.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    return key ? this.cfg.PRICES[key] : undefined;
  }

  private cost(model: string, t: Tok): number | null {
    if (model === 'mock-fixture') return 0;
    const p = this.price(model);
    if (!p) return null;
    return round(((t.input * p.input) + (t.output * p.output) + ((t.cacheRead ?? 0) * (p.cacheRead ?? p.input)) + ((t.cacheWrite ?? 0) * (p.cacheWrite ?? p.input))) / 1e6, 4);
  }

  private buildCost(r: BuildReportBody): number | null {
    let sum = 0;
    for (const [model, t] of Object.entries(r.tokens.byModel)) {
      const c = this.cost(model, t);
      if (c === null) return null;
      sum += c;
    }
    return round(sum, 4);
  }

  async addBuildReport(projectId: string, body: BuildReportBody) {
    const [p] = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, projectId));
    if (!p) throw new NotFoundException('Dự án không tồn tại');
    const runId = body.project.aipcoRunId;
    const [run] = runId ? await this.db.select({ id: runs.id }).from(runs).where(eq(runs.id, runId)) : [];
    const [row] = await this.db.insert(buildReports).values({
      projectId,
      runId: run?.id ?? null,
      wallMs: body.session.wallMs,
      activeMs: body.session.activeMs,
      tokensTotal: body.tokens.total,
      tasksDone: body.tasks.done,
      tasksTotal: body.tasks.total,
      acceptancePassed: body.acceptance?.passed ?? null,
      acceptanceTotal: body.acceptance?.total ?? null,
      interventions: body.session.interventions + body.session.askUser,
      data: body,
    }).returning();
    return { id: row!.id };
  }

  async buildReportsOf(projectId: string): Promise<BuildReportDto[]> {
    const rows = await this.db.select({ r: buildReports, name: projects.name }).from(buildReports).innerJoin(projects, eq(projects.id, buildReports.projectId))
      .where(eq(buildReports.projectId, projectId)).orderBy(desc(buildReports.createdAt)).limit(50);
    return rows.map(({ r, name }) => this.buildDto(r, name));
  }

  private buildDto(r: typeof buildReports.$inferSelect, name: string): BuildReportDto {
    const report = r.data as BuildReportBody;
    return { id: r.id, projectId: r.projectId, projectName: name, createdAt: r.createdAt.toISOString(), costUsd: this.buildCost(report), report };
  }

  async summary(): Promise<MetricsSummaryDto> {
    const projectRows = await this.db.select({ id: projects.id, name: projects.name }).from(projects);
    const names = new Map(projectRows.map((p) => [p.id, p.name]));
    const gens = await this.db.select().from(runs).where(eq(runs.kind, 'generate')).orderBy(desc(runs.createdAt)).limit(500);
    const steps = await this.db.select().from(agentSteps).orderBy(desc(agentSteps.id)).limit(5000);
    const builds = await this.db.select().from(buildReports).orderBy(desc(buildReports.createdAt)).limit(200);

    /* --- sinh gói (AIPCO) */
    const done = gens.filter((g) => g.status === 'DONE');
    const stepsByRun = new Map<string, typeof steps>();
    for (const s of steps) stepsByRun.set(s.runId, [...(stepsByRun.get(s.runId) ?? []), s]);
    const runCost = (runId: string, model: string, tin: number, tout: number) => {
      const ss = stepsByRun.get(runId);
      if (!ss?.length) return this.cost(model, { input: tin, output: tout });
      let sum = 0;
      for (const s of ss) {
        const c = this.cost(s.model, { input: s.inputTokens, output: s.outputTokens });
        if (c === null) return null;
        sum += c;
      }
      return round(sum, 4);
    };
    const generations: GenerationMetricDto[] = gens.slice(0, 30).map((g) => {
      const rep = g.report as { errors?: number; warnings?: number; stats?: Record<string, number> } | null;
      return {
        runId: g.id, projectId: g.projectId, projectName: names.get(g.projectId) ?? '—', createdAt: g.createdAt.toISOString(), status: g.status, model: g.model,
        durationMs: g.durationMs, tokensIn: g.tokensIn, tokensOut: g.tokensOut, costUsd: runCost(g.id, g.model, g.tokensIn, g.tokensOut),
        requirements: rep?.stats?.requirements ?? 0, tests: rep?.stats?.tests ?? 0, files: rep?.stats?.files ?? 0,
        validatorErrors: rep?.errors ?? 0, validatorWarnings: rep?.warnings ?? 0,
      };
    });
    const doneCosts = done.map((g) => runCost(g.id, g.model, g.tokensIn, g.tokensOut));

    /* --- theo agent (gộp lô test "test:R01,…" thành "test") */
    const byAgent = new Map<string, typeof steps>();
    for (const s of steps) {
      const key = s.agent.split(':')[0]!;
      byAgent.set(key, [...(byAgent.get(key) ?? []), s]);
    }
    const agents: AgentMetricDto[] = [...byAgent].map(([agent, ss]) => ({
      agent, calls: ss.length, avgMs: Math.round(avg(ss.map((s) => s.durationMs))),
      inputTokens: ss.reduce((a, s) => a + s.inputTokens, 0), outputTokens: ss.reduce((a, s) => a + s.outputTokens, 0),
      cacheHitRate: round(ss.filter((s) => s.cached).length / ss.length, 3), avgAttempts: round(avg(ss.map((s) => s.attempts))),
      failures: ss.filter((s) => s.status !== 'ok').length,
    })).sort((a, b) => b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens));

    /* --- build (Claude Code) */
    const buildDtos = builds.map((b) => this.buildDto(b, names.get(b.projectId) ?? '—'));
    const reps = buildDtos.map((b) => b.report);
    const withAcc = reps.filter((r) => r.acceptance && r.acceptance.total > 0);
    const withReq = reps.filter((r) => r.scope.requirements > 0);

    /* --- theo ngày (30 ngày) */
    const since = Date.now() - 30 * 86400000;
    const daily = new Map<string, { generations: number; tokens: number; builds: number }>();
    const slot = (d: Date) => { const k = dayOf(d); if (!daily.has(k)) daily.set(k, { generations: 0, tokens: 0, builds: 0 }); return daily.get(k)!; };
    for (const g of gens) if (g.createdAt.getTime() >= since) { const s = slot(g.createdAt); s.generations += 1; s.tokens += g.tokensIn + g.tokensOut; }
    for (const b of builds) if (b.createdAt.getTime() >= since) slot(b.createdAt).builds += 1;

    const allCostsKnown = doneCosts.every((c) => c !== null);
    return {
      kpi: {
        projects: projectRows.length,
        generations: gens.length,
        generationSuccessRate: gens.length ? round(done.length / gens.length, 3) : 0,
        avgGenerationMs: Math.round(avg(done.map((g) => g.durationMs ?? 0))),
        avgGenerationTokens: Math.round(avg(done.map((g) => g.tokensIn + g.tokensOut))),
        totalGenerationTokens: gens.reduce((a, g) => a + g.tokensIn + g.tokensOut, 0),
        generationCostUsd: allCostsKnown ? round(doneCosts.reduce<number>((a, c) => a + (c ?? 0), 0), 4) : null,
        cacheHitRate: steps.length ? round(steps.filter((s) => s.cached).length / steps.length, 3) : 0,
        validatorCleanRate: done.length ? round(done.filter((g) => (g.report as { errors?: number } | null)?.errors === 0).length / done.length, 3) : 0,
        builds: reps.length,
        avgBuildMs: Math.round(avg(reps.map((r) => r.session.wallMs))),
        avgBuildActiveMs: Math.round(avg(reps.map((r) => r.session.activeMs))),
        avgBuildTokens: Math.round(avg(reps.map((r) => r.tokens.total))),
        avgAcceptanceRate: withAcc.length ? round(avg(withAcc.map((r) => r.acceptance!.passed / r.acceptance!.total)), 3) : null,
        zeroQuestionRate: reps.length ? round(reps.filter((r) => r.session.interventions === 0 && r.session.askUser === 0).length / reps.length, 3) : null,
        avgTasksDoneRate: reps.length ? round(avg(reps.map((r) => (r.tasks.total ? r.tasks.done / r.tasks.total : 0))), 3) : null,
        avgMinutesPerRequirement: withReq.length ? round(avg(withReq.map((r) => r.session.activeMs / 60000 / r.scope.requirements)), 1) : null,
        avgTokensPerRequirement: withReq.length ? Math.round(avg(withReq.map((r) => r.tokens.total / r.scope.requirements))) : null,
      },
      agents,
      generations,
      builds: buildDtos.slice(0, 30),
      daily: [...daily].sort((a, b) => a[0].localeCompare(b[0])).map(([day, v]) => ({ day, ...v })),
      pricesConfigured: Object.keys(this.cfg.PRICES).length > 0,
    };
  }
}

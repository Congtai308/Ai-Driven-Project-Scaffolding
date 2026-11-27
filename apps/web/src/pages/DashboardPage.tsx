import type { BuildReportDto, MetricsSummaryDto } from '@aipco/contracts';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { BarChart, Meter, Stat } from '../components/charts';
import { Card, ErrorBox, Spinner } from '../components/ui';
import { api } from '../lib/api';
import { fmtDate, fmtInt, fmtMs, fmtMsShort, fmtPct, fmtTok, fmtUsd } from '../lib/format';

const th = 'px-3 py-2 text-left text-xs font-medium text-muted';
const td = 'px-3 py-2 text-sm tabular-nums';

export function DashboardPage() {
  const q = useQuery({ queryKey: ['metrics'], queryFn: api.metrics, refetchInterval: 10000 });
  if (q.isLoading) return <Spinner />;
  if (q.isError) return <ErrorBox message={(q.error as Error).message} />;
  const m = q.data!;
  const k = m.kpi;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard chỉ số</h1>
        <p className="mt-1 text-sm text-muted">
          Hai chặng: <b>AIPCO sinh gói</b> (Agent thiết kế) và <b>Claude Code build web</b> (báo cáo gửi từ <code className="font-mono text-xs">npm run aipco:report -- --upload</code>).
        </p>
      </div>

      <section aria-label="Chặng 1 – sinh gói">
        <h2 className="mb-2 text-sm font-semibold text-muted">Chặng 1 · AIPCO sinh gói ngữ cảnh</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Số lần sinh gói" value={fmtInt(k.generations)} hint={`${fmtInt(k.projects)} dự án · thành công ${fmtPct(k.generationSuccessRate)}`} testid="kpi-generations" />
          <Stat label="Thời gian sinh TB" value={fmtMs(k.avgGenerationMs)} hint="từ xác nhận stack đến có ZIP" testid="kpi-gen-time" />
          <Stat label="Token TB / lần sinh" value={fmtTok(k.avgGenerationTokens)} hint={`tổng ${fmtTok(k.totalGenerationTokens)} · cache ${fmtPct(k.cacheHitRate)}`} testid="kpi-gen-tokens" />
          <Stat label="Validator sạch" value={fmtPct(k.validatorCleanRate)} hint={`chi phí ước tính ${fmtUsd(k.generationCostUsd)}`} testid="kpi-validator" />
        </div>
      </section>

      <section aria-label="Chặng 2 – build">
        <h2 className="mb-2 text-sm font-semibold text-muted">Chặng 2 · Claude Code build web từ 1 prompt</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Thời gian build TB" value={fmtMs(k.avgBuildMs)} hint={`làm việc thực ${fmtMs(k.avgBuildActiveMs)} · ${fmtInt(k.builds)} báo cáo`} testid="kpi-build-time" />
          <Stat label="Token Claude Code TB" value={fmtTok(k.avgBuildTokens)} hint={k.avgTokensPerRequirement !== null ? `${fmtTok(k.avgTokensPerRequirement)} / chức năng` : 'gồm cache + subagent'} testid="kpi-build-tokens" />
          <Stat label="Nghiệm thu pass TB" value={fmtPct(k.avgAcceptanceRate)} hint={`task xong ${fmtPct(k.avgTasksDoneRate)}`} testid="kpi-acceptance" />
          <Stat label="Không phải hỏi lại" value={fmtPct(k.zeroQuestionRate)} hint={k.avgMinutesPerRequirement !== null ? `${k.avgMinutesPerRequirement} phút / chức năng` : 'tỉ lệ build 0 lần can thiệp'} testid="kpi-zero-question" />
        </div>
      </section>

      {!m.pricesConfigured && (
        <p className="text-xs text-muted">Chi phí hiện "—" vì chưa cấu hình <code className="font-mono">LLM_PRICES</code> (đơn giá USD / 1 triệu token theo model) trong <code className="font-mono">.env</code>.</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Token mỗi lần sinh gói (30 lần gần nhất)">
          <BarChart
            data={[...m.generations].reverse().map((g) => ({ label: `${g.projectName} · ${fmtDate(g.createdAt)}`, value: g.tokensIn + g.tokensOut, detail: `${g.requirements} chức năng · ${fmtMs(g.durationMs)}` }))}
            format={fmtTok}
          />
        </Card>
        <Card title="Thời gian build mỗi lần (báo cáo Claude Code)">
          <BarChart
            data={[...m.builds].reverse().map((b) => ({ label: `${b.projectName} · ${fmtDate(b.createdAt)}`, value: b.report.session.wallMs, detail: `${b.report.scope.requirements} chức năng · ${fmtTok(b.report.tokens.total)} token` }))}
            format={fmtMs}
            axisFormat={fmtMsShort}
            empty="Chưa có báo cáo build – chạy npm run aipco:report -- --upload trong gói đã build"
          />
        </Card>
      </div>

      <BuildTable builds={m.builds} />
      <AgentTable agents={m.agents} />
      <GenerationTable gens={m.generations} />
      <DailyCard daily={m.daily} />
    </div>
  );
}

function BuildTable({ builds }: { builds: BuildReportDto[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card title={`Báo cáo build (${builds.length})`}>
      {!builds.length ? (
        <p className="text-sm text-muted">Chưa có. Sau khi Claude Code làm xong: <code className="font-mono text-xs">npm run acceptance && npm run aipco:report -- --checks --upload http://localhost:4100</code>, hoặc tải file <code className="font-mono text-xs">.aipco/build-report.json</code> ở trang dự án.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead className="border-b border-line"><tr>
              <th className={th}>Dự án</th><th className={th}>Thời gian</th><th className={th}>Làm việc thực</th><th className={th}>Token</th>
              <th className={th}>Subagent</th><th className={th}>Task</th><th className={th}>Nghiệm thu</th><th className={th}>Can thiệp</th><th className={th}>Chi phí</th>
            </tr></thead>
            <tbody>
              {builds.map((b) => {
                const r = b.report;
                const acc = r.acceptance;
                return [
                  <tr key={b.id} className="cursor-pointer border-b border-line/60 hover:bg-panel" onClick={() => setOpen(open === b.id ? null : b.id)} data-testid="build-row">
                    <td className={td}><Link className="text-brand hover:underline" to={`/projects/${b.projectId}`} onClick={(e) => e.stopPropagation()}>{b.projectName}</Link><div className="text-xs text-muted">{fmtDate(b.createdAt)} · {r.scope.requirements} chức năng</div></td>
                    <td className={td}>{fmtMs(r.session.wallMs)}</td>
                    <td className={td}>{fmtMs(r.session.activeMs)}</td>
                    <td className={td} title={`vào ${fmtInt(r.tokens.input)} · ra ${fmtInt(r.tokens.output)} · cache đọc ${fmtInt(r.tokens.cacheRead)} · cache ghi ${fmtInt(r.tokens.cacheWrite)}`}>{fmtTok(r.tokens.total)}<div className="text-xs text-muted">ra {fmtTok(r.tokens.output)}</div></td>
                    <td className={td}>{r.subagents.length}</td>
                    <td className={td}>{r.tasks.done}/{r.tasks.total}</td>
                    <td className={td}>{acc ? <Meter value={acc.total ? acc.passed / acc.total : 0} label={`${acc.passed}/${acc.total}`} /> : '—'}</td>
                    <td className={td}>{r.session.interventions + r.session.askUser === 0 ? <span>0 ✓</span> : `${r.session.interventions} nhắn · ${r.session.askUser} hỏi`}</td>
                    <td className={td}>{fmtUsd(b.costUsd)}</td>
                  </tr>,
                  open === b.id && (
                    <tr key={`${b.id}-d`} className="border-b border-line/60 bg-panel/60">
                      <td colSpan={9} className="px-3 py-3 text-xs"><BuildDetail b={b} /></td>
                    </tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function BuildDetail({ b }: { b: BuildReportDto }) {
  const r = b.report;
  const tools = Object.entries(r.tools.byName).sort((a, c) => c[1] - a[1]).slice(0, 8);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <div>
        <div className="mb-1 font-semibold">Token theo nguồn</div>
        <div>Agent chính: {fmtTok(r.tokens.main.total)}</div>
        {r.subagents.map((s, i) => <div key={i}>Subagent {s.type}: {fmtTok(s.tokens.total)} · {fmtMs(s.durationMs)} · {s.toolCalls} lệnh</div>)}
        {Object.entries(r.tokens.byModel).map(([model, t]) => <div key={model} className="text-muted">{model}: {fmtTok(t.total)}</div>)}
      </div>
      <div>
        <div className="mb-1 font-semibold">Công cụ ({r.tools.total} lần gọi)</div>
        {tools.map(([n, c]) => <div key={n}>{n}: {c}</div>)}
        <div className="mt-2 font-semibold">Code</div>
        <div>{r.code.commits} commit · {r.code.filesChanged} file · +{fmtInt(r.code.insertions)} / −{fmtInt(r.code.deletions)}</div>
      </div>
      <div>
        <div className="mb-1 font-semibold">Kiểm tra</div>
        {r.checks ? Object.entries(r.checks).map(([n, c]) => <div key={n}>{c.ok ? '✓' : '✗'} {n} ({fmtMs(c.ms)})</div>) : <div className="text-muted">Chưa chạy (--checks)</div>}
        {r.acceptance?.failedIds.length ? <div className="mt-2">Test fail: {r.acceptance.failedIds.slice(0, 12).join(', ')}</div> : null}
        {r.tasks.perTask.length > 0 && (
          <>
            <div className="mt-2 font-semibold">Phút / task (theo commit)</div>
            <div className="flex flex-wrap gap-x-3">{r.tasks.perTask.map((t) => <span key={t.id}>{t.id}: {t.minutes}</span>)}</div>
          </>
        )}
      </div>
    </div>
  );
}

function AgentTable({ agents }: { agents: MetricsSummaryDto['agents'] }) {
  return (
    <Card title="Theo Agent (chặng sinh gói)">
      {!agents.length ? <p className="text-sm text-muted">Chưa có lượt gọi Agent.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-line"><tr>
              <th className={th}>Agent</th><th className={th}>Số lượt</th><th className={th}>Thời gian TB</th><th className={th}>Token vào</th><th className={th}>Token ra</th><th className={th}>Cache</th><th className={th}>Số lần thử TB</th><th className={th}>Lỗi</th>
            </tr></thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.agent} className="border-b border-line/60" data-testid="agent-row">
                  <td className={`${td} font-mono text-xs`}>{a.agent}</td><td className={td}>{a.calls}</td><td className={td}>{fmtMs(a.avgMs)}</td>
                  <td className={td}>{fmtTok(a.inputTokens)}</td><td className={td}>{fmtTok(a.outputTokens)}</td><td className={td}>{fmtPct(a.cacheHitRate)}</td>
                  <td className={td}>{a.avgAttempts}</td><td className={td}>{a.failures}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function GenerationTable({ gens }: { gens: MetricsSummaryDto['generations'] }) {
  return (
    <Card title="Các lần sinh gói gần nhất">
      {!gens.length ? <p className="text-sm text-muted">Chưa có.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="border-b border-line"><tr>
              <th className={th}>Dự án</th><th className={th}>Model</th><th className={th}>Thời gian</th><th className={th}>Token vào / ra</th><th className={th}>Chức năng</th><th className={th}>Test</th><th className={th}>File</th><th className={th}>Validator</th><th className={th}>Chi phí</th>
            </tr></thead>
            <tbody>
              {gens.map((g) => (
                <tr key={g.runId} className="border-b border-line/60" data-testid="generation-row">
                  <td className={td}><Link className="text-brand hover:underline" to={`/projects/${g.projectId}`}>{g.projectName}</Link><div className="text-xs text-muted">{fmtDate(g.createdAt)} · {g.status}</div></td>
                  <td className={`${td} font-mono text-xs`}>{g.model}</td><td className={td}>{fmtMs(g.durationMs)}</td>
                  <td className={td}>{fmtTok(g.tokensIn)} / {fmtTok(g.tokensOut)}</td><td className={td}>{g.requirements}</td><td className={td}>{g.tests}</td><td className={td}>{g.files}</td>
                  <td className={td}>{g.validatorErrors === 0 ? `0 lỗi · ${g.validatorWarnings} cảnh báo` : `${g.validatorErrors} lỗi`}</td><td className={td}>{fmtUsd(g.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function DailyCard({ daily }: { daily: MetricsSummaryDto['daily'] }) {
  return (
    <Card title="Token sinh gói theo ngày (30 ngày)">
      <BarChart data={daily.map((d) => ({ label: d.day, value: d.tokens, detail: `${d.generations} lần sinh · ${d.builds} báo cáo build` }))} format={fmtTok} height={120} />
    </Card>
  );
}

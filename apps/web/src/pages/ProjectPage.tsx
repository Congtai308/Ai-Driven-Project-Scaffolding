import type { ProjectDto } from '@aipco/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { BuildCard, StartBuildCard } from '../components/BuildCard';
import { BuildReportsCard } from '../components/BuildReportsCard';
import { RunView } from '../components/RunView';
import { Button, Card, ErrorBox, Spinner, StatusBadge, TierBadge } from '../components/ui';
import { api } from '../lib/api';

export function ProjectPage() {
  const { id = '' } = useParams();
  const q = useQuery({
    queryKey: ['project', id],
    queryFn: () => api.project(id),
    refetchInterval: (query) => (['ANALYZING', 'GENERATING', 'BUILDING'].includes(query.state.data?.status ?? '') || query.state.data?.runs.some((r) => r.kind === 'build' && ['QUEUED', 'RUNNING', 'CANCELLING'].includes(r.status)) ? 2000 : false),
  });
  if (q.isLoading) return <Spinner />;
  if (q.isError) return <ErrorBox message={(q.error as Error).message} />;
  const p = q.data!;
  const analyzeRun = p.runs.find((r) => r.kind === 'analyze');
  const genRun = [...p.runs].reverse().find((r) => r.kind === 'generate');
  const buildRun = [...p.runs].reverse().find((r) => r.kind === 'build');
  const packReady = genRun?.status === 'DONE' && genRun.report?.ok === true;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{p.name}</h1>
          <div className="mt-1 flex items-center gap-2 text-sm text-muted">
            <span>{p.stack.label}</span><TierBadge tier={p.stack.tier} />
            {p.stackLocked && <span title="Stack đã khóa (R-LOCK)">🔒 đã khóa</span>}
          </div>
        </div>
        <StatusBadge status={p.status} />
      </div>

      {p.status === 'FAILED' && <ErrorBox message={p.error ?? 'Có lỗi xảy ra'} />}
      {p.status === 'ANALYZING' && (
        <Card title="Requirement Agent đang phân tích">
          <div className="flex items-center gap-3 text-sm"><Spinner /> Đang chuẩn hóa yêu cầu và chuẩn bị câu hỏi làm rõ…</div>
        </Card>
      )}
      {buildRun && <BuildCard key={buildRun.id} projectId={p.id} run={buildRun} />}
      {!buildRun && packReady && <StartBuildCard projectId={p.id} />}
      {p.analysis && <AnalysisCard project={p} />}
      {p.status === 'ANALYZED' && <ConfirmCard project={p} />}
      {genRun && <RunView runId={genRun.id} />}
      {['READY', 'BUILT', 'BUILD_FAILED'].includes(p.status) && <BuildReportsCard projectId={p.id} />}
      {analyzeRun && analyzeRun.status === 'DONE' && (
        <p className="text-xs text-muted">Phân tích: {analyzeRun.tokensIn + analyzeRun.tokensOut} token · {analyzeRun.durationMs} ms · {analyzeRun.provider} ({analyzeRun.model})</p>
      )}
    </div>
  );
}

function AnalysisCard({ project }: { project: ProjectDto }) {
  const a = project.analysis!;
  return (
    <Card title={`Yêu cầu đã chuẩn hóa (${a.requirements.length})`}>
      <p className="mb-4 text-sm text-muted">{a.summary}</p>
      <ul className="divide-y divide-line text-sm">
        {a.requirements.map((r) => (
          <li key={r.id} className="flex gap-3 py-2">
            <span className="w-10 shrink-0 font-mono text-xs text-brand">{r.id}</span>
            <span className="w-14 shrink-0 text-xs text-muted">{r.priority}</span>
            <span><span className="font-medium">{r.title}</span> – {r.description}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">Module: {a.modules.map((m) => m.id).join(' · ')}</p>
    </Card>
  );
}

function ConfirmCard({ project }: { project: ProjectDto }) {
  const qc = useQueryClient();
  const qs = project.analysis!.clarifications;
  const [answers, setAnswers] = useState<Record<string, string>>(() => Object.fromEntries(qs.map((c) => [c.id, c.default])));
  const [ack, setAck] = useState(false);
  const confirm = useMutation({
    mutationFn: () => api.confirm(project.id, { answers, confirmStackLock: true }),
    onSuccess: (p) => qc.setQueryData(['project', project.id], p),
  });
  return (
    <Card title="Câu hỏi làm rõ & xác nhận khóa stack">
      <div className="space-y-5">
        {qs.map((c) => (
          <fieldset key={c.id} className="space-y-2">
            <legend className="text-sm font-medium"><span className="mr-2 font-mono text-xs text-muted">{c.id}</span>{c.question}</legend>
            <div className="flex flex-wrap gap-2">
              {c.options.map((o) => (
                <label key={o} className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${answers[c.id] === o ? 'border-brand bg-indigo-50 text-brand' : 'border-line'}`}>
                  <input type="radio" className="sr-only" name={c.id} checked={answers[c.id] === o} onChange={() => setAnswers({ ...answers, [c.id]: o })} />
                  {o}{o === c.default && <span className="ml-1 text-xs text-muted">(mặc định)</span>}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
          <p className="font-medium">Stack sẽ được khóa: {project.stack.label}</p>
          <p className="mt-1 text-muted">Không thể đổi stack sau khi tạo. Muốn stack khác, hãy tạo dự án mới từ cùng yêu cầu.</p>
          <label className="mt-3 flex items-center gap-2">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            Tôi hiểu stack không thể đổi sau khi tạo
          </label>
        </div>
        {confirm.isError && <ErrorBox message={(confirm.error as Error).message} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => setAnswers(Object.fromEntries(qs.map((c) => [c.id, c.default])))}>Dùng mặc định</Button>
          <Button type="button" disabled={!ack || confirm.isPending} onClick={() => confirm.mutate()}>{confirm.isPending ? 'Đang gửi…' : 'Khóa stack & sinh gói →'}</Button>
        </div>
      </div>
    </Card>
  );
}

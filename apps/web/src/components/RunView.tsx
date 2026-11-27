import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { Button, Card, ErrorBox, Spinner, StatusBadge } from './ui';

interface Ev { id: number; type: string; data: Record<string, unknown>; createdAt: string }

const AGENT_LABEL: Record<string, string> = {
  requirement: 'Requirement Agent', data: 'Database Agent', interface: 'API & Frontend Agent', test: 'Test Agent',
};

function describe(e: Ev): string {
  const d = e.data;
  switch (e.type) {
    case 'agent-start': return `▶ ${AGENT_LABEL[String(d.agent)] ?? d.agent} bắt đầu`;
    case 'agent-done': return `✓ ${AGENT_LABEL[String(d.agent)] ?? d.agent} xong (${d.ms} ms)`;
    case 'correction': return `↻ Tự sửa ${d.agent} – vòng ${d.round} (${d.issues} lỗi)`;
    case 'phase': return `■ ${d.message}`;
    case 'validate': return `☑ Validator: ${d.errors} lỗi, ${d.warnings} cảnh báo`;
    case 'status': return `● Trạng thái: ${d.status}${d.error ? ` – ${d.error}` : ''}`;
    default: return String(d.message ?? e.type);
  }
}

export function RunView({ runId }: { runId: string }) {
  const qc = useQueryClient();
  const [events, setEvents] = useState<Ev[]>([]);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    setEvents([]);
    setEnded(false);
    const es = new EventSource(api.eventsUrl(runId));
    es.addEventListener('progress', (m) => {
      const ev = JSON.parse((m as MessageEvent).data) as Ev;
      setEvents((prev) => (prev.some((x) => x.id === ev.id) ? prev : [...prev, ev]));
    });
    es.addEventListener('end', () => {
      setEnded(true);
      es.close();
      void qc.invalidateQueries({ queryKey: ['run', runId] });
      void qc.invalidateQueries({ queryKey: ['project'] });
    });
    return () => es.close();
  }, [runId, qc]);

  const run = useQuery({ queryKey: ['run', runId], queryFn: () => api.run(runId), refetchInterval: ended ? false : 2000 });
  const done = run.data?.status === 'DONE';

  return (
    <div className="space-y-6">
      <Card title="Tiến độ sinh gói" actions={run.data && <StatusBadge status={run.data.status} />}>
        <ol className="space-y-1 font-mono text-xs">
          {events.map((e) => <li key={e.id} className="text-ink">{describe(e)}</li>)}
          {!ended && !done && <li className="flex items-center gap-2 text-muted"><Spinner /> đang chạy…</li>}
        </ol>
        {run.data?.error && <div className="mt-3"><ErrorBox message={run.data.error} /></div>}
      </Card>
      {done && <ResultView runId={runId} />}
    </div>
  );
}

function ResultView({ runId }: { runId: string }) {
  const run = useQuery({ queryKey: ['run', runId], queryFn: () => api.run(runId) });
  const files = useQuery({ queryKey: ['files', runId], queryFn: () => api.files(runId) });
  const steps = useQuery({ queryKey: ['steps', runId], queryFn: () => api.steps(runId) });
  const [selected, setSelected] = useState('PROMPT.md');
  const file = useQuery({ queryKey: ['file', runId, selected], queryFn: () => api.file(runId, selected), enabled: !!selected });
  const r = run.data;
  const report = r?.report;

  const tree = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const f of files.data ?? []) {
      const top = f.path.includes('/') ? f.path.split('/')[0]! : '·';
      groups.set(top, [...(groups.get(top) ?? []), f.path]);
    }
    return [...groups.entries()].sort(([a], [b]) => (a === '·' ? -1 : b === '·' ? 1 : a.localeCompare(b)));
  }, [files.data]);

  if (!r || !report) return null;
  const stat = (k: string) => report.stats[k] ?? 0;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ['Validator', report.ok ? `✅ ${report.errors} lỗi` : `❌ ${report.errors} lỗi`],
          ['Yêu cầu / test', `${stat('requirements')} / ${stat('tests')}`],
          ['Task', String(stat('tasks'))],
          ['PROMPT.md', `~${stat('promptTokensApprox')} token`],
          ['Token AIPCO', `${(r.tokensIn + r.tokensOut).toLocaleString('vi-VN')} · ${r.durationMs} ms`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line p-4">
            <p className="text-xs text-muted">{k}</p>
            <p className="mt-1 text-lg font-semibold">{v}</p>
          </div>
        ))}
      </div>

      {report.issues.length > 0 && (
        <Card title={`Validator – ${report.errors} lỗi, ${report.warnings} cảnh báo`}>
          <ul className="space-y-1 text-sm">
            {report.issues.map((i, n) => <li key={n} className={i.severity === 'error' ? 'text-bad' : 'text-warn'}>[{i.check}] {i.message}</li>)}
          </ul>
        </Card>
      )}

      <Card title={`Gói ngữ cảnh (${files.data?.length ?? 0} file)`} actions={<a href={api.downloadUrl(runId)}><Button>Tải ZIP</Button></a>}>
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <nav className="max-h-[560px] overflow-auto text-xs">
            {tree.map(([group, paths]) => (
              <div key={group} className="mb-2">
                {group !== '·' && <p className="mb-1 font-semibold text-muted">{group}/</p>}
                {paths.map((p) => (
                  <button key={p} type="button" onClick={() => setSelected(p)} className={`block w-full truncate rounded px-2 py-1 text-left font-mono ${selected === p ? 'bg-indigo-50 text-brand' : 'hover:bg-panel'}`}>
                    {group === '·' ? p : p.slice(group.length + 1)}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="min-w-0 rounded-lg border border-line bg-panel">
            <p className="border-b border-line px-3 py-2 font-mono text-xs text-muted">{selected}</p>
            <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed">{file.isLoading ? 'Đang tải…' : file.data?.content}</pre>
          </div>
        </div>
      </Card>

      {steps.data && steps.data.length > 0 && (
        <Card title="Trace Agent (agent_steps)">
          <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs uppercase text-muted [&_th]:px-2 [&_th]:pb-2"><tr><th>Agent</th><th>Model</th><th>Prompt</th><th className="text-right">Token vào</th><th className="text-right">Token ra</th><th className="text-right">ms</th><th>Cache</th></tr></thead>
            <tbody>
              {steps.data.map((s, n) => (
                <tr key={n} className="border-t border-line [&_td]:px-2">
                  <td className="py-1.5">{AGENT_LABEL[s.agent] ?? s.agent}</td><td className="font-mono text-xs">{s.model}</td><td className="font-mono text-xs">{s.promptVersion}</td>
                  <td className="text-right">{s.inputTokens.toLocaleString('vi-VN')}</td><td className="text-right">{s.outputTokens.toLocaleString('vi-VN')}</td>
                  <td className="text-right">{s.durationMs}</td><td>{s.cached ? 'có' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </Card>
      )}
    </>
  );
}

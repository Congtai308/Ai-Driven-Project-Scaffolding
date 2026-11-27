import type { BuildInfoDto, RunDto } from '@aipco/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { Button, Card, ErrorBox, Spinner, StatusBadge } from './ui';

interface Ev { id: number; type: string; data: Record<string, unknown>; createdAt: string }

const STEPS: { id: BuildInfoDto['step']; label: string }[] = [
  { id: 'prepare', label: 'Chuẩn bị' },
  { id: 'preflight', label: 'Kiểm tra' },
  { id: 'code', label: 'Code' },
  { id: 'verify', label: 'Chấm điểm' },
  { id: 'start', label: 'Chạy web' },
];
const ACTIVE = new Set(['QUEUED', 'RUNNING', 'CANCELLING']);

/** Gợi ý cách sửa cho lỗi bước Kiểm tra (Docker / cổng bận). */
function hint(error: string): string | null {
  if (/Docker/i.test(error)) return 'Mở Docker Desktop, chờ biểu tượng cá voi đứng yên rồi bấm Build lại.';
  if (/Cổng/i.test(error)) return 'Tắt ứng dụng đang dùng cổng đó (hoặc bấm Dừng web của dự án khác) rồi bấm Build lại.';
  return null;
}

function useBuildEvents(runId: string, live: boolean) {
  const [events, setEvents] = useState<Ev[]>([]);
  const qc = useQueryClient();
  useEffect(() => {
    setEvents([]);
    const es = new EventSource(api.eventsUrl(runId));
    es.addEventListener('progress', (m) => {
      const ev = JSON.parse((m as MessageEvent).data) as Ev;
      setEvents((prev) => (prev.some((x) => x.id === ev.id) ? prev : [...prev, ev]));
    });
    es.addEventListener('end', () => {
      es.close();
      void qc.invalidateQueries({ queryKey: ['project'] });
    });
    return () => es.close();
  }, [runId, live, qc]);
  return events;
}

export function BuildCard({ projectId, run }: { projectId: string; run: RunDto }) {
  const qc = useQueryClient();
  const live = ACTIVE.has(run.status);
  const events = useBuildEvents(run.id, live);
  const [appStopped, setAppStopped] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['project', projectId] });

  const view = useMemo(() => {
    let step: BuildInfoDto['step'] = run.build?.step ?? 'prepare';
    let tasks = run.build?.tasks ?? { done: 0, total: 0 };
    const agents = new Set<string>();
    const logs: string[] = [];
    for (const e of events) {
      if (e.type === 'build-step') step = e.data.step as BuildInfoDto['step'];
      else if (e.type === 'tasks') tasks = e.data as { done: number; total: number };
      else if (e.type === 'agent-start') agents.add(String(e.data.agent));
      else if (e.type === 'agent-done') agents.delete(String(e.data.agent));
      else if (e.type === 'log') logs.push(String(e.data.message));
    }
    return { step, tasks, agents: [...agents], logs: logs.slice(-6) };
  }, [events, run.build]);

  const start = useMutation({ mutationFn: (resume: boolean) => api.startBuild(projectId, { resume }), onSuccess: (p) => { setAppStopped(false); qc.setQueryData(['project', projectId], p); } });
  const cancel = useMutation({ mutationFn: () => api.cancelRun(run.id), onSuccess: refresh });
  const stop = useMutation({ mutationFn: () => api.stopApp(projectId), onSuccess: () => setAppStopped(true) });

  const stepIndex = STEPS.findIndex((s) => s.id === view.step);
  const acc = run.build?.acceptance;
  const accFull = acc ? acc.passed === acc.total : false;
  const error = run.error ?? start.error?.message ?? cancel.error?.message ?? stop.error?.message;

  return (
    <Card title="Build Agent" actions={<StatusBadge status={run.status} />}>
      <p className="mb-3 text-xs text-muted">Code xong toàn bộ chức năng (backend ∥ frontend), tự chấm nghiệm thu rồi chạy web tại máy.</p>
      <ol className="flex flex-wrap gap-1.5 text-xs sm:grid sm:grid-cols-5 sm:gap-2" aria-label="Các bước build">
        {STEPS.map((s, i) => {
          const failedHere = run.status === 'FAILED' && i === stepIndex;
          const doneStep = run.status === 'DONE' || i < stepIndex;
          const current = live && i === stepIndex;
          const tone = failedHere ? 'border-red-200 bg-red-50 text-bad' : doneStep ? 'border-green-200 bg-green-50 text-ok' : current ? 'border-amber-200 bg-amber-50 text-warn' : 'border-line text-muted';
          return (
            <li key={s.id} className={`flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-2 text-center font-medium ${tone}`} aria-current={current ? 'step' : undefined}>
              {current && <span className="inline-flex shrink-0"><Spinner /></span>}
              <span>{doneStep && !failedHere ? '✓ ' : failedHere ? '✕ ' : ''}{s.label}</span>
            </li>
          );
        })}
      </ol>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><dt className="text-xs text-muted">Task</dt><dd className="font-semibold tabular-nums">{view.tasks.done}/{view.tasks.total}</dd></div>
        <div>
          <dt className="text-xs text-muted">Nghiệm thu</dt>
          <dd className={`font-semibold tabular-nums ${acc ? (accFull ? 'text-ok' : 'text-warn') : ''}`}>{acc ? `${acc.passed}/${acc.total}` : '–'}</dd>
        </div>
        <div><dt className="text-xs text-muted">Chi phí</dt><dd className="font-semibold tabular-nums">{run.build?.costUsd != null ? `≈ ${run.build.costUsd.toFixed(2)} USD` : '–'}</dd></div>
        <div><dt className="text-xs text-muted">Thời gian</dt><dd className="font-semibold tabular-nums">{run.durationMs != null ? `${Math.round(run.durationMs / 60000)} phút` : '–'}</dd></div>
      </dl>

      {live && view.agents.length > 0 && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Đang chạy song song:</span>
          {view.agents.map((a) => <span key={a} className="rounded-full bg-indigo-50 px-2 py-0.5 font-mono text-brand">{a}</span>)}
        </p>
      )}
      {live && view.logs.length > 0 && (
        <ol className="mt-3 max-h-40 space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-3 font-mono text-xs text-ink" aria-live="polite">
          {view.logs.map((l, i) => <li key={i}>{l}</li>)}
        </ol>
      )}

      {run.status === 'DONE' && (run.build?.warnings ?? []).map((w) => (
        <p key={w} className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-warn">{w}</p>
      ))}
      {acc && !accFull && run.status === 'DONE' && (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-warn">Nghiệm thu chưa đạt 100% ({acc.passed}/{acc.total}). Web vẫn chạy được; xem chi tiết test trượt trong Dashboard.</p>
      )}
      {error && (
        <div className="mt-3 space-y-1">
          <ErrorBox message={error} />
          {run.status === 'FAILED' && run.build?.step === 'preflight' && hint(error) && <p className="text-xs text-muted">{hint(error)}</p>}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {run.status === 'DONE' && run.build?.appUrl && !appStopped && (
          <>
            <Button type="button" variant="secondary" disabled={stop.isPending} onClick={() => stop.mutate()}>{stop.isPending ? 'Đang dừng…' : 'Dừng web'}</Button>
            <a href={run.build.appUrl} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90">Mở web ↗</a>
          </>
        )}
        {appStopped && <span className="text-xs text-muted">Đã gửi lệnh dừng web.</span>}
        {live && run.status !== 'CANCELLING' && (
          <Button type="button" variant="secondary" disabled={cancel.isPending} onClick={() => cancel.mutate()}>{cancel.isPending ? 'Đang dừng…' : 'Dừng build'}</Button>
        )}
        {!live && run.build?.resumable && (
          <Button type="button" disabled={start.isPending} onClick={() => start.mutate(true)}>Tiếp tục build</Button>
        )}
        {!live && (
          <Button type="button" variant={run.build?.resumable || (run.status === 'DONE' && !appStopped) ? 'secondary' : 'primary'} disabled={start.isPending} onClick={() => start.mutate(false)}>Build lại từ đầu</Button>
        )}
      </div>
    </Card>
  );
}

/** Dự án đã có gói nhưng chưa build (vd BUILD_ENABLED=false). */
export function StartBuildCard({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const start = useMutation({ mutationFn: () => api.startBuild(projectId, {}), onSuccess: (p) => qc.setQueryData(['project', projectId], p) });
  return (
    <Card title="Build Agent">
      <p className="text-sm text-muted">Gói đã sẵn sàng. Build Agent sẽ mở Claude Code trong gói, code xong toàn bộ chức năng (backend và frontend song song), chấm nghiệm thu rồi chạy web tại máy.</p>
      {start.isError && <div className="mt-3"><ErrorBox message={(start.error as Error).message} /></div>}
      <div className="mt-4 flex justify-end"><Button type="button" disabled={start.isPending} onClick={() => start.mutate()}>{start.isPending ? 'Đang xếp hàng…' : 'Build ngay →'}</Button></div>
    </Card>
  );
}

import { BuildReportBody } from '@aipco/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api';
import { fmtDate, fmtMs, fmtTok } from '../lib/format';
import { Meter } from './charts';
import { Card, ErrorBox } from './ui';

/** Chỉ số build của 1 dự án + tải lên .aipco/build-report.json. */
export function BuildReportsCard({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['build-reports', projectId], queryFn: () => api.buildReports(projectId) });
  const [error, setError] = useState<string | null>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const parsed = BuildReportBody.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) throw new Error('File không đúng định dạng .aipco/build-report.json');
      return api.uploadBuildReport(projectId, parsed.data);
    },
    onSuccess: () => { setError(null); void qc.invalidateQueries({ queryKey: ['build-reports', projectId] }); void qc.invalidateQueries({ queryKey: ['metrics'] }); },
    onError: (e) => setError(e instanceof SyntaxError ? 'File không phải JSON' : (e as Error).message),
  });
  return (
    <Card
      title="Chỉ số build (Claude Code)"
      actions={
        <label className="cursor-pointer rounded-lg border border-line px-3 py-1.5 text-xs font-medium hover:bg-panel">
          {upload.isPending ? 'Đang tải…' : 'Tải build-report.json'}
          <input type="file" accept="application/json,.json" className="hidden" data-testid="build-report-input"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ''; }} />
        </label>
      }
    >
      {error && <div className="mb-3"><ErrorBox message={error} /></div>}
      {!q.data?.length ? (
        <div className="space-y-1 text-sm text-muted">
          <p>Sau khi Claude Code build xong, chạy trong thư mục gói:</p>
          <pre className="overflow-x-auto rounded-lg bg-panel p-3 font-mono text-xs text-ink">npm run acceptance{'\n'}npm run aipco:report -- --checks --upload http://localhost:4100</pre>
          <p>hoặc tải file <code className="font-mono text-xs">.aipco/build-report.json</code> lên bằng nút bên phải.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {q.data.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-2 text-sm">
              <span className="text-xs text-muted">{fmtDate(b.createdAt)}</span>
              <span>⏱ {fmtMs(b.report.session.wallMs)}</span>
              <span>🔢 {fmtTok(b.report.tokens.total)} token</span>
              <span>✅ task {b.report.tasks.done}/{b.report.tasks.total}</span>
              {b.report.acceptance && <Meter value={b.report.acceptance.total ? b.report.acceptance.passed / b.report.acceptance.total : 0} label={`${b.report.acceptance.passed}/${b.report.acceptance.total} test`} />}
              <span>{b.report.session.interventions + b.report.session.askUser === 0 ? 'Không phải hỏi lại' : `${b.report.session.interventions + b.report.session.askUser} lần can thiệp`}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

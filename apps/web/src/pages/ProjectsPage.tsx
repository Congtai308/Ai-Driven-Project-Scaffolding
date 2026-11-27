import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button, Card, ErrorBox, Spinner, StatusBadge } from '../components/ui';
import { api } from '../lib/api';

export function ProjectsPage() {
  const q = useQuery({ queryKey: ['projects'], queryFn: api.projects, refetchInterval: 5000 });
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Dự án</h1>
          <p className="text-sm text-muted">Mỗi dự án sinh ra một gói ngữ cảnh để Coding Agent xây web bằng 1 prompt.</p>
        </div>
        <Link to="/new"><Button>+ Dự án mới</Button></Link>
      </div>
      <Card>
        {q.isLoading && <Spinner />}
        {q.isError && <ErrorBox message={(q.error as Error).message} />}
        {q.data && q.data.length === 0 && (
          <div className="py-10 text-center text-sm text-muted">
            Chưa có dự án. <Link className="text-brand underline" to="/new">Tạo dự án đầu tiên</Link>
          </div>
        )}
        {q.data && q.data.length > 0 && (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-muted">
              <tr><th className="pb-2">Tên</th><th className="pb-2">Stack</th><th className="pb-2">Trạng thái</th><th className="pb-2">Tạo lúc</th></tr>
            </thead>
            <tbody>
              {q.data.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="py-2.5"><Link className="font-medium text-brand hover:underline" to={`/projects/${p.id}`}>{p.name}</Link></td>
                  <td className="py-2.5">{p.stackLabel}{p.stackLocked && <span className="ml-1 text-xs text-muted">🔒</span>}</td>
                  <td className="py-2.5"><StatusBadge status={p.status} /></td>
                  <td className="py-2.5 text-muted">{new Date(p.createdAt).toLocaleString('vi-VN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

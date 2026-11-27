import type { ButtonHTMLAttributes, ReactNode } from 'react';

export function Button({ variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' }) {
  const styles = {
    primary: 'bg-brand text-white hover:bg-brand-strong disabled:opacity-50',
    secondary: 'border border-line bg-white hover:bg-panel disabled:opacity-50',
    ghost: 'hover:bg-panel',
  }[variant];
  return <button className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${styles} ${className}`} {...props} />;
}

export function Card({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-white ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          {actions}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

const STATUS: Record<string, { label: string; tone: string }> = {
  ANALYZING: { label: 'Đang phân tích', tone: 'bg-amber-50 text-warn' },
  ANALYZED: { label: 'Chờ xác nhận', tone: 'bg-indigo-50 text-brand' },
  GENERATING: { label: 'Đang sinh gói', tone: 'bg-amber-50 text-warn' },
  READY: { label: 'Sẵn sàng', tone: 'bg-green-50 text-ok' },
  FAILED: { label: 'Lỗi', tone: 'bg-red-50 text-bad' },
  QUEUED: { label: 'Trong hàng đợi', tone: 'bg-slate-100 text-muted' },
  RUNNING: { label: 'Đang chạy', tone: 'bg-amber-50 text-warn' },
  DONE: { label: 'Hoàn tất', tone: 'bg-green-50 text-ok' },
  BUDGET_EXCEEDED: { label: 'Vượt ngân sách token', tone: 'bg-red-50 text-bad' },
  BUILDING: { label: 'Đang build', tone: 'bg-amber-50 text-warn' },
  BUILT: { label: 'Web đã chạy', tone: 'bg-green-50 text-ok' },
  BUILD_FAILED: { label: 'Build lỗi', tone: 'bg-red-50 text-bad' },
  CANCELLING: { label: 'Đang dừng', tone: 'bg-amber-50 text-warn' },
  CANCELLED: { label: 'Đã dừng', tone: 'bg-slate-100 text-muted' },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: 'bg-slate-100 text-muted' };
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${s.tone}`}>{s.label}</span>;
}

export function TierBadge({ tier }: { tier: number }) {
  return tier === 1
    ? <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-ok">✅ Tier 1</span>
    : <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-warn">🟡 Tier 2</span>;
}

export function Spinner() {
  return <span className="inline-block size-4 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-label="Đang tải" />;
}

export function ErrorBox({ message }: { message: string }) {
  return <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-bad">{message}</div>;
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && !error && <span className="block text-xs text-muted">{hint}</span>}
      {error && <span className="block text-xs text-bad">{error}</span>}
    </label>
  );
}

export const inputClass = 'w-full rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-indigo-100';

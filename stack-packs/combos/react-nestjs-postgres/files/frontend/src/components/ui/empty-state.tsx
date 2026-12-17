import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** Danh sách trống: lời như người thật (nguyên văn FRONTEND.md) và nút dẫn tới việc tiếp theo. */
export function EmptyState({ icon, title, description, action, className, ...props }: { icon?: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string; 'data-testid'?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-3 rounded-card border border-dashed border-border px-6 py-12 text-center', className)} {...props}>
      {icon ? <div className="text-muted [&_svg]:size-8">{icon}</div> : null}
      <p className="text-base font-medium text-text">{title}</p>
      {description ? <p className="max-w-prose text-sm text-muted">{description}</p> : null}
      {action}
    </div>
  );
}

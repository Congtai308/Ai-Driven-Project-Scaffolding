import type { ReactNode } from 'react';
import { Label } from './label';

/** Một ô form: nhãn, ô nhập, gợi ý, lỗi đọc được bằng trình đọc màn hình (thông báo nguyên văn FRONTEND.md). */
export function Field({ id, label, hint, error, children }: { id: string; label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error ? <p className="text-sm text-muted">{hint}</p> : null}
      {error ? (
        <p role="alert" id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

/** Nhãn trạng thái: màu theo nghĩa (thành công, chờ, lỗi), chữ nguyên văn theo FRONTEND.md. */
export const badgeVariants = cva('inline-flex items-center gap-1 rounded-control border px-2 py-0.5 text-xs font-medium', {
  variants: {
    tone: {
      neutral: 'border-border bg-surface text-text',
      primary: 'border-transparent bg-primary text-on-primary',
      success: 'border-transparent bg-success/15 text-success',
      warning: 'border-transparent bg-warning/15 text-warning',
      danger: 'border-transparent bg-danger/15 text-danger',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export function Badge({ className, tone, ...props }: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

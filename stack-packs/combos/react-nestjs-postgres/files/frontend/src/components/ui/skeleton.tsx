import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

/** Khung chờ khi tải dữ liệu (không dùng spinner toàn trang). */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-control bg-surface', className)} {...props} />;
}

import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';
import { fieldClass } from './input';

/** Ô chọn dùng thẻ select gốc (bàn phím, điện thoại, trình đọc màn hình chạy sẵn). */
export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(fieldClass, 'min-h-11 pr-8', className)} {...props} />;
}

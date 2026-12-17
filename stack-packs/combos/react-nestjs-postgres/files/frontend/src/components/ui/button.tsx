import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

/** Nút dùng chung: một màu nhấn cho nút chính, nút phụ dạng viền, nút nguy hiểm cho xóa/hủy (DESIGN.md). */
export const buttonVariants = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-control px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-on-primary hover:bg-primary-hover',
        secondary: 'border border-border bg-bg text-text hover:bg-surface',
        ghost: 'text-text hover:bg-surface',
        danger: 'bg-danger text-white hover:opacity-90',
        link: 'min-h-0 px-0 text-primary underline-offset-4 hover:underline',
      },
      size: { sm: 'min-h-9 px-3 text-sm', md: '', lg: 'min-h-12 px-6 text-base', icon: 'size-11 px-0' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export function Button({ className, variant, size, type = 'button', ...props }: ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

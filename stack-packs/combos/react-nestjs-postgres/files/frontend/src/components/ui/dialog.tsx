import { X } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

/** Hộp thoại: khóa focus bên trong, Esc để đóng, có nút đóng đọc được ("Đóng"). */
export function DialogContent({ className, children, ...props }: ComponentProps<typeof D.Content>) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-40 bg-black/40" />
      <D.Content
        className={cn('fixed top-1/2 left-1/2 z-50 w-[min(92vw,32rem)] -translate-x-1/2 -translate-y-1/2 rounded-modal border border-border bg-bg p-6 shadow-lg focus:outline-none', className)}
        {...props}
      >
        {children}
        <D.Close className="absolute top-3 right-3 rounded-control p-2 text-muted hover:bg-surface focus-visible:outline-2 focus-visible:outline-primary" aria-label="Đóng">
          <X className="size-4" />
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof D.Title>) {
  return <D.Title className={cn('pr-8 text-lg font-semibold text-text', className)} {...props} />;
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof D.Description>) {
  return <D.Description className={cn('mt-1 text-sm text-muted', className)} {...props} />;
}

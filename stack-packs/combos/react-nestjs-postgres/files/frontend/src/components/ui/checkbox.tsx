import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn';

export function Checkbox({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return <input type="checkbox" className={cn('size-5 rounded-control border-border accent-primary focus-visible:outline-2 focus-visible:outline-primary', className)} {...props} />;
}

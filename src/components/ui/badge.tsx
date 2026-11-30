import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors focus:outline-none',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-zinc-900 text-zinc-50 hover:bg-zinc-900/80',
        secondary: 'border-transparent bg-zinc-100 text-zinc-800 hover:bg-zinc-200/80',
        outline: 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
        emerald: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        indigo: 'border-indigo-200 bg-indigo-50 text-indigo-800'
      }
    },
    defaultVariants: {
      variant: 'default'
    }
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-zinc-950 disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default: 'bg-zinc-900 text-zinc-50 shadow-xs hover:bg-zinc-800',
        destructive: 'bg-red-600 text-zinc-50 shadow-xs hover:bg-red-700',
        outline:
          'border border-zinc-200 bg-white text-zinc-800 shadow-2xs hover:bg-zinc-100 hover:text-zinc-950',
        secondary: 'bg-zinc-100 text-zinc-900 shadow-2xs hover:bg-zinc-200/80',
        ghost: 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950',
        link: 'text-zinc-900 underline-offset-4 hover:underline'
      },
      size: {
        default: 'h-8 px-3 py-1.5 text-xs',
        sm: 'h-7 rounded-md px-2.5 text-xs',
        xs: 'h-6 rounded px-2 text-[11px]',
        lg: 'h-9 rounded-md px-4 text-sm',
        icon: 'h-7 w-7 rounded-md p-0'
      }
    },
    defaultVariants: {
      variant: 'default',
      size: 'default'
    }
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        type={type}
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva(
  'relative w-full rounded-xl border px-4 py-3 text-sm flex items-start gap-3',
  {
    variants: {
      variant: {
        default: 'border-border bg-card text-foreground',
        destructive:
          'border-red-200 bg-red-50/90 text-red-900 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200',
        warning:
          'border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200',
        success:
          'border-emerald-200 bg-emerald-50/90 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200',
        info: 'border-sky-200 bg-sky-50/90 text-sky-950 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-sky-200',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

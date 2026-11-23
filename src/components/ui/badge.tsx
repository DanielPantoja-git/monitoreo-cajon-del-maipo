import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '@/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold [&_svg]:size-3.5',
  {
    variants: {
      tone: {
        neutral: 'border-line bg-surface text-muted',
        rain: 'border-rain-100 bg-rain-50 text-rain-700',
        temp: 'border-temp-100 bg-temp-50 text-temp-600',
        ok: 'border-ok-500/20 bg-ok-50 text-ok-600',
        sim: 'border-sim-100 bg-sim-50 text-sim-700',
        warn: 'border-warn-100 bg-warn-50 text-warn-700',
        navy: 'border-navy-800 bg-navy-900 text-white',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

import { ChevronDown } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/utils/cn';

/**
 * Select nativo con estilo. Se prefiere al combobox de Radix porque en
 * móviles abre el selector del sistema (más fácil para adultos mayores).
 */
export function Select({
  label,
  className,
  children,
  ...props
}: ComponentProps<'select'> & { label: string }) {
  return (
    <label className={cn('flex flex-col gap-1 text-sm font-medium text-muted', className)}>
      {label}
      <span className="relative">
        <select
          className="min-h-11 w-full appearance-none rounded-lg border border-line bg-white pl-3 pr-9 text-[0.95rem] font-medium text-ink hover:border-rain-500/50"
          {...props}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      </span>
    </label>
  );
}

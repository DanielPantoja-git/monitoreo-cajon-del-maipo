import { forwardRef, useId, type ComponentProps } from 'react';
import { cn } from '@/utils/cn';

export const TextareaField = forwardRef<HTMLTextAreaElement, ComponentProps<'textarea'> & { label: string; error?: string; hint?: string }>(
  function TextareaField({ label, error, hint, className, id, ...props }, ref) {
    const autoId = useId();
    const fid = id ?? autoId;
    return (
      <div className={cn('flex flex-col gap-1.5', className)}>
        <label htmlFor={fid} className="text-sm font-semibold">{label}</label>
        <textarea
          ref={ref}
          id={fid}
          rows={3}
          aria-invalid={Boolean(error)}
          className={cn('w-full rounded-lg border bg-white p-3 text-base', error ? 'border-red-600' : 'border-line')}
          {...props}
        />
        {hint && !error && <p className="text-xs text-muted">{hint}</p>}
        {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      </div>
    );
  },
);

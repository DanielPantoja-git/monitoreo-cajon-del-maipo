import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

const TONES = {
  error: { cls: 'border-red-200 bg-red-50 text-red-800', Icon: AlertTriangle, role: 'alert' },
  success: { cls: 'border-ok-500/30 bg-ok-50 text-ok-600', Icon: CheckCircle2, role: 'status' },
  info: { cls: 'border-rain-100 bg-rain-50 text-navy-900', Icon: Info, role: 'status' },
  warn: { cls: 'border-warn-100 bg-warn-50 text-warn-700', Icon: AlertTriangle, role: 'status' },
} as const;

export function Alert({ tone, children, className }: { tone: keyof typeof TONES; children: ReactNode; className?: string }) {
  const { cls, Icon, role } = TONES[tone];
  return (
    <div role={role} className={cn('flex gap-3 rounded-lg border p-3 text-sm', cls, className)}>
      <Icon className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

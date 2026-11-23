import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/utils/cn';

const TONES = {
  rain: 'bg-rain-50 text-rain-500',
  temp: 'bg-temp-50 text-temp-500',
  ok: 'bg-ok-50 text-ok-500',
  navy: 'bg-navy-900/8 text-navy-800',
} as const;

export function StatCard({
  icon: Icon,
  tone,
  value,
  label,
  detail,
}: {
  icon: LucideIcon;
  tone: keyof typeof TONES;
  value: ReactNode;
  label: string;
  detail?: ReactNode;
}) {
  return (
    <Card className="flex items-start gap-3 p-4">
      <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-xl', TONES[tone])}>
        <Icon className="size-6" />
      </span>
      <div className="min-w-0">
        <p className="text-xl font-bold leading-tight text-ink">{value}</p>
        <p className="text-sm font-medium text-muted">{label}</p>
        {detail && <div className="mt-1 text-xs text-muted">{detail}</div>}
      </div>
    </Card>
  );
}

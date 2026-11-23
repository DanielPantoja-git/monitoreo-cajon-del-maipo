import type { ReactNode } from 'react';

export function TooltipBox({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="max-w-64 rounded-lg border border-line bg-white px-3 py-2 text-sm shadow-lg">
      <p className="mb-1 font-semibold text-ink">{title}</p>
      <div className="space-y-0.5 text-muted">{children}</div>
    </div>
  );
}

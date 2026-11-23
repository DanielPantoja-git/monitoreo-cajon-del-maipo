import { Construction } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

/** Marcador honesto de funcionalidad aún no implementada (no simula formularios). */
export function PhasePlaceholder({ phase, items }: { phase: string; items: string[] }) {
  return (
    <Card>
      <EmptyState icon={Construction} title={`Se implementará en la ${phase}`}>
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-left">
          {items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </EmptyState>
    </Card>
  );
}

import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

export function NotFoundPage() {
  return (
    <Card>
      <EmptyState icon={Compass} title="Página no encontrada">
        <Button asChild className="mt-3">
          <Link to="/">Volver al inicio</Link>
        </Button>
      </EmptyState>
    </Card>
  );
}

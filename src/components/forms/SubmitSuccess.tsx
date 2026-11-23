import { CheckCircle2, ClipboardList, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function SubmitSuccess({
  title,
  detail,
  note,
  onAnother,
}: {
  title: string;
  detail: string;
  note?: string | null;
  onAnother: () => void;
}) {
  return (
    <Card className="mx-auto flex w-full max-w-lg flex-col items-center gap-3 p-6 text-center">
      <CheckCircle2 className="size-14 text-ok-500" />
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-muted">{detail}</p>
      {note && <Alert tone="warn" className="text-left">{note}</Alert>}
      <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
        <Button onClick={onAnother} className="min-h-12"><Plus /> Registrar otro</Button>
        <Button asChild variant="outline" className="min-h-12">
          <Link to="/mis-estaciones"><ClipboardList /> Ver mis registros</Link>
        </Button>
      </div>
    </Card>
  );
}

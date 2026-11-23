import { CheckCircle2, CircleAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { MODERATION_LABELS } from '@/constants/labels';
import type { ModerationStatus } from '@/types/domain';

export function ModerationBadge({ status }: { status: ModerationStatus }) {
  if (status === 'verified')
    return (
      <Badge tone="ok">
        <CheckCircle2 /> {MODERATION_LABELS.verified}
      </Badge>
    );
  return (
    <Badge tone="warn">
      <CircleAlert /> {MODERATION_LABELS[status]}
    </Badge>
  );
}

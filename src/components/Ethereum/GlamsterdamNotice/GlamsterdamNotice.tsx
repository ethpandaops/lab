import type { JSX } from 'react';

import { Alert } from '@/components/Feedback/Alert';
import type { GlamsterdamStatus } from '@/hooks/useGlamsterdam';
import { firstForkDay, type GlamsterdamActivation } from '@/utils/glamsterdam';
import { formatDayLabel } from '@/utils/time';

export interface GlamsterdamNoticeProps {
  status: GlamsterdamStatus;
  networkName: string;
  activation: GlamsterdamActivation | null;
  /** What the page shows from the fork on, for a network that hasn't scheduled it */
  unscheduled: string;
  /** Title and description for a scheduled fork whose tables have no rows yet */
  pending: { title: string; description: string };
}

const forkTime = (timestamp: number): string =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(
    timestamp * 1000
  );

/**
 * Why a Glamsterdam page has nothing to show yet: the network doesn't schedule the fork, the fork has no complete day
 * after it, or the page's tables have no rows. Renders nothing once the page is ready or still loading.
 */
export function GlamsterdamNotice({
  status,
  networkName,
  activation,
  unscheduled,
  pending,
}: GlamsterdamNoticeProps): JSX.Element | null {
  if (status === 'unscheduled') {
    return <Alert variant="info" title={`Glamsterdam isn't scheduled on ${networkName}`} description={unscheduled} />;
  }
  if (status === 'scheduled' && activation) {
    return (
      <Alert
        variant="info"
        title={`Glamsterdam forks ${networkName} on ${forkTime(activation.timestamp)} UTC`}
        description={`This page starts with ${formatDayLabel(firstForkDay(activation))}, the first full day after the fork.`}
      />
    );
  }
  if (status === 'pending') return <Alert variant="info" title={pending.title} description={pending.description} />;
  return null;
}

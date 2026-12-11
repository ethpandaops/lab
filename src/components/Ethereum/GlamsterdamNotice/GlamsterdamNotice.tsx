import type { JSX, ReactNode } from 'react';
import { Link, useLocation } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import type { GlamsterdamStatus } from '@/hooks/useGlamsterdam';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import {
  firstForkDay,
  glamsterdamActivation,
  type GlamsterdamActivation,
  type GlamsterdamGrain,
} from '@/utils/glamsterdam';
import { currentUtcDate, formatDayLabel } from '@/utils/time';

export interface GlamsterdamNoticeProps {
  status: GlamsterdamStatus;
  networkName: string;
  activation: GlamsterdamActivation | null;
  /** The grain the page charts, which sets when its charts start */
  grain: GlamsterdamGrain;
  /** What the page shows from the fork on, for a network that hasn't scheduled it */
  unscheduled: string;
  /** Title and description for a scheduled fork whose tables have no rows yet */
  pending: { title: string; description: string };
}

const forkTime = (timestamp: number): string =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(
    timestamp * 1000
  );

const linkClass = 'font-medium text-primary hover:underline';

/** Networks to point to first, ahead of devnets */
const PUBLIC_NETWORKS = ['mainnet', 'hoodi', 'sepolia'];

/**
 * Where to look meanwhile: this page on a network that has had a full day of Glamsterdam, and the fork's countdown
 * when this network schedules it.
 */
function Elsewhere({ countdown }: { countdown: boolean }): JSX.Element | null {
  const { networks, currentNetwork } = useNetwork();
  const { pathname } = useLocation();
  const nowMs = useNow(60_000);
  const today = currentUtcDate(nowMs);
  const forked = networks.filter(network => {
    const activation = glamsterdamActivation(network);
    return network.name !== currentNetwork?.name && activation && firstForkDay(activation) < today;
  });
  const live = PUBLIC_NETWORKS.map(name => forked.find(network => network.name === name)).find(Boolean) ?? forked[0];
  if (!live && !countdown) return null;

  return (
    <span className="mt-1 flex flex-wrap gap-x-4">
      {live && (
        <Link to={pathname} search={prev => ({ ...prev, network: live.name })} className={linkClass}>
          See it on {live.display_name}
        </Link>
      )}
      {countdown && (
        <Link to="/ethereum/forks/$fork" params={{ fork: 'glamsterdam' }} className={linkClass}>
          Fork countdown
        </Link>
      )}
    </span>
  );
}

const withLinks = (text: string, countdown: boolean): ReactNode => (
  <span className="flex flex-col">
    <span>{text}</span>
    <Elsewhere countdown={countdown} />
  </span>
);

/**
 * Why a Glamsterdam page has nothing to show yet: the network doesn't schedule the fork, the fork has no complete day
 * after it, or the page's tables have no rows. Before the fork it links to the page on a network that already forked.
 * Renders nothing once the page is ready or still loading.
 */
export function GlamsterdamNotice({
  status,
  networkName,
  activation,
  grain,
  unscheduled,
  pending,
}: GlamsterdamNoticeProps): JSX.Element | null {
  if (status === 'unscheduled') {
    return (
      <Alert
        variant="info"
        title={`Glamsterdam isn't scheduled on ${networkName} yet`}
        description={withLinks(unscheduled, false)}
      />
    );
  }
  if (status === 'scheduled' && activation) {
    return (
      <Alert
        variant="info"
        title={`Glamsterdam forks ${networkName} on ${forkTime(activation.timestamp)} UTC`}
        description={withLinks(
          grain === 'hour'
            ? `Hourly charts start at ${forkTime(Math.ceil(activation.timestamp / 3600) * 3600)} UTC, when the fork's hour ends.`
            : `Charts start ${formatDayLabel(firstForkDay(activation))}, the first full day after the fork.`,
          true
        )}
      />
    );
  }
  if (status === 'pending') return <Alert variant="info" title={pending.title} description={pending.description} />;
  return null;
}

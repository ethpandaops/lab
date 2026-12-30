import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { Epoch } from '@/components/Ethereum/Epoch';
import { Card } from '@/components/Layout/Card';
import type { Network } from '@/hooks/useConfig';
import { ForkStatusBadge } from '@/pages/ethereum/forks/components/ForkShared';
import { getRequiredReleases } from '@/pages/ethereum/forks/utils/required-releases';
import { epochToTimestamp } from '@/utils/beacon';

export interface RequiredReleasesCardProps {
  network: Network;
  currentEpoch: number;
}

/**
 * The network's required client releases outside the fork schedule, each linking to its page. Renders nothing on a
 * network without one.
 */
export function RequiredReleasesCard({ network, currentEpoch }: RequiredReleasesCardProps): JSX.Element | null {
  const releases = getRequiredReleases(network);
  if (releases.length === 0) return null;

  return (
    <Card title="Required client updates">
      <ul className="space-y-6">
        {releases.map(release => (
          <li key={release.slug} className="flex items-start gap-x-4">
            <div className="flex size-14 flex-none items-center justify-center rounded-sm border border-border bg-surface">
              <release.icon className="size-7 text-foreground" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-y-3 sm:flex-row sm:items-start sm:justify-between sm:gap-x-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link
                    to="/ethereum/forks/$fork"
                    params={{ fork: release.slug }}
                    className="text-lg font-semibold text-foreground hover:underline"
                  >
                    {release.displayName}
                  </Link>
                  <ForkStatusBadge isActive={currentEpoch >= release.epoch} isCurrent={false} />
                </div>
                <p className="text-sm text-muted">
                  {release.description} {release.goal}
                </p>
              </div>
              <div className="flex flex-none flex-col items-start gap-y-2 sm:items-end">
                <div className="flex items-center gap-x-2">
                  <span className="text-xs text-muted">Epoch</span>
                  <Epoch epoch={release.epoch} />
                </div>
                <div className="text-xs text-muted">
                  <Timestamp timestamp={epochToTimestamp(release.epoch, network.genesis_time)} format="relative" />
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

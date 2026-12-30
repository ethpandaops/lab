import type { JSX } from 'react';
import clsx from 'clsx';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useBeaconClock } from '@/hooks/useBeaconClock';
import { useNetwork } from '@/hooks/useNetwork';
import { ForksSkeleton } from './components/ForksSkeleton';
import { ForksTimeline } from './components/ForksTimeline';
import { LiveFork } from './components/LiveFork';
import { NextChanges } from './components/NextChanges';
import { getNetworkChanges, type BlobChange, type ForkChange } from './utils/fork-timeline';

/**
 * The network's forks: what comes next and what is live now, then every fork, blob limit and required client release.
 */
export function IndexPage(): JSX.Element {
  const { currentNetwork } = useNetwork();
  const { epoch } = useBeaconClock();
  const changes = currentNetwork ? getNetworkChanges(currentNetwork, epoch) : [];
  const upcoming = changes.filter(change => change.isUpcoming);
  const live = changes.find((change): change is ForkChange => change.kind === 'fork' && change.isLive);
  const blobs = changes.find((change): change is BlobChange => change.kind === 'blobs' && change.isLive);

  return (
    <Container>
      <Header title="Forks" description="Consensus layer upgrades, past and upcoming" />
      {!currentNetwork ? (
        <ForksSkeleton />
      ) : (
        <div className="flex flex-col gap-4">
          <div className={clsx('grid gap-4', upcoming.length > 0 && live && 'lg:grid-cols-2')}>
            {upcoming.length > 0 && <NextChanges changes={upcoming} />}
            {live && <LiveFork change={live} blobs={blobs} />}
          </div>
          <ForksTimeline changes={changes} />
        </div>
      )}
    </Container>
  );
}

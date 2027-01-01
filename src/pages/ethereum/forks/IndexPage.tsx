import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ChevronRightIcon } from '@heroicons/react/16/solid';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useBeaconClock } from '@/hooks/useBeaconClock';
import { useNetwork } from '@/hooks/useNetwork';
import { ForksSkeleton } from './components/ForksSkeleton';
import { ForksTimeline } from './components/ForksTimeline';
import { LiveFork } from './components/LiveFork';
import { NextChanges } from './components/NextChanges';
import { tracksBlsValidators } from './utils/bls-validators';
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
          {tracksBlsValidators(currentNetwork) && (
            <Link
              to="/ethereum/forks/0x00-validators"
              className="flex items-center justify-between gap-4 rounded-sm bg-surface px-4 py-3 outline -outline-offset-1 outline-border hover:bg-foreground-3 focus-visible:outline-2 focus-visible:outline-foreground sm:px-5"
            >
              <span className="min-w-0">
                <span className="block text-sm/6 font-semibold text-foreground">0x00 validators</span>
                <span className="block text-sm/5 text-foreground-70">
                  Who still has no withdrawal address, and how many will be left at Izar.
                </span>
              </span>
              <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-foreground-60" />
            </Link>
          )}
          <ForksTimeline changes={changes} />
        </div>
      )}
    </Container>
  );
}

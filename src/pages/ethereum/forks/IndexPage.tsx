import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';
import { ChevronRightIcon } from '@heroicons/react/16/solid';
import { NoSymbolIcon } from '@heroicons/react/24/outline';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useBeaconClock } from '@/hooks/useBeaconClock';
import { useNetwork } from '@/hooks/useNetwork';
import { ForksSkeleton } from './components/ForksSkeleton';
import { ForksTimeline } from './components/ForksTimeline';
import { LiveFork } from './components/LiveFork';
import { NextChanges } from './components/NextChanges';
import { BLS_VALIDATORS_NAME, BLS_VALIDATORS_SLUG, tracksBlsValidators } from './utils/bls-validators';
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
              to="/ethereum/forks/$fork"
              params={{ fork: BLS_VALIDATORS_SLUG }}
              className="flex items-center gap-4 rounded-sm bg-surface px-4 py-3 outline -outline-offset-1 outline-border hover:bg-foreground-3 focus-visible:outline-2 focus-visible:outline-foreground sm:px-5"
            >
              <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-sm border border-dashed border-foreground-25 bg-surface"
              >
                <NoSymbolIcon className="size-5 text-foreground-70" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm/6 font-semibold text-foreground">{BLS_VALIDATORS_NAME}</span>
                <span className="block text-sm/5 text-foreground-70">
                  <span className="whitespace-nowrap">EIP-8365</span> stops new ones at Heze. See who is still on 0x00.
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

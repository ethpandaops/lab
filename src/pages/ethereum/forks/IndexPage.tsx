import type { JSX } from 'react';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { ForkRoad } from './components/ForkRoad';
import { ForksSkeleton } from './components/ForksSkeleton';
import { ForksTimeline } from './components/ForksTimeline';
import { getNetworkChanges, getRoad } from './utils/fork-timeline';

/**
 * The network's forks: the road from the one that is live to the last one planned, then every fork, blob limit and
 * required client release so far.
 */
export function IndexPage(): JSX.Element {
  const { currentNetwork } = useNetwork();
  const now = Math.floor(useNow(10_000) / 1000);
  const changes = currentNetwork ? getNetworkChanges(currentNetwork, now) : [];

  return (
    <Container>
      <Header title="Forks" description="Consensus layer upgrades, past and upcoming" />
      {!currentNetwork ? (
        <ForksSkeleton />
      ) : (
        <div className="flex flex-col gap-4">
          <ForkRoad stops={getRoad(currentNetwork, changes)} now={now} />
          <ForksTimeline changes={changes.filter(({ standing }) => standing === 'live' || standing === 'past')} />
        </div>
      )}
    </Container>
  );
}

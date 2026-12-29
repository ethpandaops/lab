import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useForks } from '@/hooks/useForks';
import { useBeaconClock } from '@/hooks/useBeaconClock';
import { useNetwork } from '@/hooks/useNetwork';
import { ForksTimeline } from './components/ForksTimeline';
import { ForksHeader } from './components/ForksHeader';
import { RequiredReleasesCard } from './components/RequiredReleasesCard';

/**
 * Forks landing page - displays Ethereum consensus layer fork information.
 *
 * Shows:
 * - Currently active fork and next upcoming fork
 * - Client updates required outside the fork schedule
 * - Timeline of all forks
 * - Blob schedule changes
 */
export function IndexPage(): React.JSX.Element {
  const { allForks, activeFork, nextFork, isLoading } = useForks();
  const { epoch: currentEpoch } = useBeaconClock();
  const { currentNetwork } = useNetwork();

  if (isLoading) {
    return (
      <Container>
        <Header title="Forks" description="Consensus layer fork history and upcoming upgrades" />
        <LoadingContainer className="h-96" />
      </Container>
    );
  }

  return (
    <Container>
      <Header title="Forks" description="Consensus layer fork history and upcoming upgrades" />

      <div className="space-y-6">
        {/* Header with current and next fork */}
        <ForksHeader activeFork={activeFork} nextFork={nextFork} currentEpoch={currentEpoch} allForks={allForks} />

        {currentNetwork && <RequiredReleasesCard network={currentNetwork} currentEpoch={currentEpoch} />}

        {/* Timeline of all forks and blob schedule */}
        <ForksTimeline
          forks={allForks}
          currentEpoch={currentEpoch}
          blobSchedule={currentNetwork?.blob_schedule}
          genesisTime={currentNetwork?.genesis_time}
          network={currentNetwork ?? undefined}
        />
      </div>
    </Container>
  );
}

import { useMemo } from 'react';
import type { ConsensusFork, ExecutionForks } from '@/hooks/useConfig/useConfig.types';
import { useNetwork } from '@/hooks/useNetwork';
import { FORK_METADATA, type ForkVersion } from '@/utils/beacon';
import { normalizeClientName } from '@/utils/ethereum';
import type { ForkMinVersions } from '@/pages/ethereum/forks/utils/entity-readiness';

/**
 * The fork's minimum versions from the network config: consensus from the fork, execution from its execution fork.
 */
export function useForkMinVersions(fork: string): ForkMinVersions {
  const { currentNetwork } = useNetwork();
  return useMemo(() => {
    const consensus = (currentNetwork?.forks.consensus as Record<string, ConsensusFork | undefined> | undefined)?.[fork]
      ?.min_client_versions;
    const executionFork = FORK_METADATA[fork as ForkVersion]?.executionName as keyof ExecutionForks | undefined;
    const execution = executionFork ? currentNetwork?.forks.execution?.[executionFork]?.min_client_versions : undefined;
    const toMap = (versions: Record<string, unknown> | undefined): Map<string, string> =>
      new Map(
        Object.entries(versions ?? {}).flatMap(([client, version]) =>
          typeof version === 'string' ? [[normalizeClientName(client), version] as const] : []
        )
      );
    return { consensus: toMap(consensus), execution: toMap(execution) };
  }, [currentNetwork, fork]);
}

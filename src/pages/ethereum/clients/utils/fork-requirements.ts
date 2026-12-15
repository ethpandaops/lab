import type { ExecutionForks, Network } from '@/hooks/useConfig/useConfig.types';
import { FORK_METADATA, type ForkVersion } from '@/utils/beacon';

/** A fork's minimum version for one client, from the network config */
export interface ForkRequirement {
  fork: string;
  epoch: number;
  minVersion: string;
}

/**
 * Forks that set a minimum version for the client, newest first. An execution client's minimum sits on the execution
 * fork paired with the consensus fork.
 */
export function forkRequirements(network: Network | null | undefined, client: string): ForkRequirement[] {
  if (!network) return [];
  return Object.entries(network.forks.consensus ?? {})
    .flatMap(([fork, config]) => {
      const executionFork = FORK_METADATA[fork as ForkVersion]?.executionName as keyof ExecutionForks | undefined;
      const minVersion =
        (config?.min_client_versions as Record<string, string | undefined> | undefined)?.[client] ??
        (
          (executionFork && network.forks.execution?.[executionFork]?.min_client_versions) as
            | Record<string, string | undefined>
            | undefined
        )?.[client];
      return config && minVersion ? [{ fork, epoch: config.epoch, minVersion }] : [];
    })
    .sort((a, b) => b.epoch - a.epoch);
}

import { useNetwork } from '@/hooks/useNetwork';
import { slotToEpoch } from '@/utils/beacon';
import { isForkActive } from '@/utils/forks';
import { useBlockSlot } from './useBlockSlot';

/**
 * Whether an execution block was charged Glamsterdam's gas prices. False until its slot is found, and on a network
 * with no Glamsterdam date.
 */
export function useIsGlamsterdamBlock(blockNumber: number | null): boolean {
  const { currentNetwork } = useNetwork();
  const slot = useBlockSlot(blockNumber);

  return currentNetwork !== null && slot !== undefined && isForkActive(currentNetwork, 'gloas', slotToEpoch(slot));
}

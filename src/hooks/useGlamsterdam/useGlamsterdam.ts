import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { glamsterdamActivation, type GlamsterdamActivation } from '@/utils/glamsterdam';

/**
 * - `loading`: the network or its bounds are still loading
 * - `unscheduled`: the network's config does not schedule Glamsterdam
 * - `pending`: Glamsterdam is scheduled, but a table the page reads has no rows on this network yet
 * - `ready`: every table has rows
 */
export type GlamsterdamStatus = 'loading' | 'unscheduled' | 'pending' | 'ready';

/**
 * The current network's Glamsterdam activation, and whether the tables a Glamsterdam page reads have rows on it.
 * A table has rows once CBT has processed an interval of it, which is when the bounds list it.
 */
export function useGlamsterdam(tables: string[]): {
  network: ReturnType<typeof useNetwork>['currentNetwork'];
  activation: GlamsterdamActivation | null;
  status: GlamsterdamStatus;
} {
  const { currentNetwork } = useNetwork();
  const bounds = useBounds();
  const activation = glamsterdamActivation(currentNetwork);

  let status: GlamsterdamStatus;
  if (!currentNetwork || (bounds.isPending && !bounds.isError)) status = 'loading';
  else if (!activation) status = 'unscheduled';
  else status = tables.every(table => bounds.data?.[table]) ? 'ready' : 'pending';

  return { network: currentNetwork, activation, status };
}

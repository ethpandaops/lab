import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { firstForkDay, glamsterdamActivation, type GlamsterdamActivation } from '@/utils/glamsterdam';
import { currentUtcDate } from '@/utils/time';

/**
 * - `loading`: the network or its bounds are still loading
 * - `unscheduled`: the network's config does not schedule Glamsterdam
 * - `scheduled`: Glamsterdam is scheduled, but no complete day after the fork has ended yet
 * - `pending`: a table the page reads has no rows on this network yet
 * - `ready`: every table has rows
 */
export type GlamsterdamStatus = 'loading' | 'unscheduled' | 'scheduled' | 'pending' | 'ready';

/**
 * The current network's Glamsterdam activation, and whether the tables a Glamsterdam page reads have rows on it.
 * A table has rows once CBT has processed an interval of it, which is when the bounds list it. `nowMs` moves every
 * minute, for the page's day spans.
 */
export function useGlamsterdam(tables: string[]): {
  network: ReturnType<typeof useNetwork>['currentNetwork'];
  activation: GlamsterdamActivation | null;
  status: GlamsterdamStatus;
  nowMs: number;
} {
  const { currentNetwork } = useNetwork();
  const bounds = useBounds();
  const nowMs = useNow(60_000);
  const activation = glamsterdamActivation(currentNetwork);

  let status: GlamsterdamStatus;
  if (!currentNetwork || (bounds.isPending && !bounds.isError)) status = 'loading';
  else if (!activation) status = 'unscheduled';
  else if (firstForkDay(activation) >= currentUtcDate(nowMs)) status = 'scheduled';
  else status = tables.every(table => bounds.data?.[table]) ? 'ready' : 'pending';

  return { network: currentNetwork, activation, status, nowMs };
}

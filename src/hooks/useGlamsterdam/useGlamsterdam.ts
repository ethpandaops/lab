import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import {
  firstForkDay,
  forkThisWeek,
  glamsterdamActivation,
  glamsterdamHourSpan,
  glamsterdamSpan,
  hourlyWindow,
  type BucketSpan,
  type GlamsterdamActivation,
  type GlamsterdamGrain,
  type GlamsterdamWindow,
} from '@/utils/glamsterdam';
import { currentUtcDate } from '@/utils/time';

/**
 * - `loading`: the network or its bounds are still loading
 * - `unscheduled`: the network's config does not schedule Glamsterdam
 * - `scheduled`: Glamsterdam is scheduled, but no complete day after the fork has ended yet, or by the hour, the
 *   fork's hour hasn't ended
 * - `pending`: a table the page reads has no rows on this network yet
 * - `ready`: every table has rows
 */
export type GlamsterdamStatus = 'loading' | 'unscheduled' | 'scheduled' | 'pending' | 'ready';

/**
 * The current network's Glamsterdam activation, the grain a page charts, and whether the tables it reads at that grain
 * have rows on the network. Hours are offered where the window can chart them (see `hourlyWindow`) and the hourly
 * tables have rows; the page charts the grain asked for there, by default hours for the week after the fork, when a
 * fork is best watched hour by hour and days are few, and days anywhere else. A table has rows once CBT has processed an interval of it,
 * which is when the bounds list it. `span` is what the page charts once it is ready: the window's complete days from
 * the day after the fork, or its complete hours from the fork's hour. `hourly` says whether the window can chart
 * hours, to offer the choice. `nowMs` moves every minute.
 */
export function useGlamsterdam(
  tables: Record<GlamsterdamGrain, string[]>,
  window: GlamsterdamWindow,
  asked?: GlamsterdamGrain
): {
  network: ReturnType<typeof useNetwork>['currentNetwork'];
  activation: GlamsterdamActivation | null;
  grain: GlamsterdamGrain;
  hourly: boolean;
  status: GlamsterdamStatus;
  span: BucketSpan | null;
  nowMs: number;
} {
  const { currentNetwork } = useNetwork();
  const bounds = useBounds();
  const nowMs = useNow(60_000);
  const activation = glamsterdamActivation(currentNetwork);
  const hourly =
    !!activation && hourlyWindow(window, activation, nowMs) && tables.hour.every(table => bounds.data?.[table]);
  const grain: GlamsterdamGrain = hourly ? (asked ?? (forkThisWeek(activation, nowMs) ? 'hour' : 'day')) : 'day';
  const forked =
    activation &&
    (grain === 'hour'
      ? glamsterdamHourSpan(activation, nowMs) !== null
      : firstForkDay(activation) < currentUtcDate(nowMs));

  let status: GlamsterdamStatus;
  if (!currentNetwork || (bounds.isPending && !bounds.isError)) status = 'loading';
  else if (!activation) status = 'unscheduled';
  else if (!forked) status = 'scheduled';
  else status = tables[grain].every(table => bounds.data?.[table]) ? 'ready' : 'pending';

  const span =
    activation && status === 'ready'
      ? grain === 'hour'
        ? glamsterdamHourSpan(activation, nowMs)
        : glamsterdamSpan(window, activation, nowMs)
      : null;
  return { network: currentNetwork, activation, grain, hourly, status, span, nowMs };
}

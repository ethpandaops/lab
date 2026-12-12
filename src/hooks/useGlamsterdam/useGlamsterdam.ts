import { useBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import {
  firstForkDay,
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
 * have rows on the network. A page charts hours where its window covers a week or less (see `hourlyWindow`) and the
 * hourly tables have rows, and days anywhere else. A table has rows once CBT has processed an interval of it, which
 * is when the bounds list it. `span` is what the page charts once it is ready: the window's complete days from the day
 * after the fork, or its complete hours from the fork's hour. `nowMs` moves every minute.
 */
export function useGlamsterdam(
  tables: Record<GlamsterdamGrain, string[]>,
  window: GlamsterdamWindow
): {
  network: ReturnType<typeof useNetwork>['currentNetwork'];
  activation: GlamsterdamActivation | null;
  grain: GlamsterdamGrain;
  status: GlamsterdamStatus;
  span: BucketSpan | null;
  nowMs: number;
} {
  const { currentNetwork } = useNetwork();
  const bounds = useBounds();
  const nowMs = useNow(60_000);
  const activation = glamsterdamActivation(currentNetwork);
  const grain: GlamsterdamGrain =
    !!activation && hourlyWindow(window, activation, nowMs) && tables.hour.every(table => bounds.data?.[table])
      ? 'hour'
      : 'day';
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
  return { network: currentNetwork, activation, grain, status, span, nowMs };
}

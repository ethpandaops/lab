import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  fctValidatorCountByCredentialTypeDailyServiceListOptions,
  fctValidatorCountByCredentialTypeWeeklyServiceListOptions,
  fctValidatorQueueDailyServiceListOptions,
  fctValidatorQueueWeeklyServiceListOptions,
  fctValidatorOperationDailyServiceListOptions,
  fctValidatorOperationWeeklyServiceListOptions,
  fctValidatorRewardTotalDailyServiceListOptions,
  fctValidatorRewardTotalWeeklyServiceListOptions,
  fctValidatorEffectiveBalanceByCredentialTypeDailyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type {
  FctValidatorCountByCredentialTypeDaily,
  FctValidatorQueueDaily,
  FctValidatorOperationDaily,
  FctValidatorRewardTotalDaily,
  FctValidatorEffectiveBalanceByCredentialTypeDaily,
} from '@/api/types.gen';
import { CREDENTIAL_TYPES, type CredentialType, type OverviewWindow } from '@/pages/ethereum/validators/utils/overview';
import { weekStartOf } from '@/pages/ethereum/validators/utils/week';
import { completeBucketEnd, completeUtcDays, currentUtcDate, currentUtcWeek, toUtcDate } from '@/utils/time';

const GWEI = 1e9;
const DAY = 86_400;
const PAGE = 10_000;
const SLOTS_PER_DAY = 7_200;

export interface OverviewPeriod {
  /** First day of the period (YYYY-MM-DD): the day, or the week's Monday */
  day: string;
  /** Validator counts at the period's last complete epoch */
  status: { pending: number; active: number; exiting: number; exited: number };
  /** Active validators and their effective balance (ETH) per credential type, at the period's last epoch */
  credential: Record<CredentialType, { count: number; effectiveBalanceEth: number }>;
  /**
   * ETH waiting to activate (activation queue plus pending deposits), to exit, and to leave as partial withdrawals, at
   * the period's last epoch
   */
  activationQueueEth: number | null;
  exitQueueEth: number | null;
  partialWithdrawalQueueEth: number | null;
  /** Operations included on chain during the period */
  ops: Record<string, { count: number; amountEth: number }>;
  /**
   * Consensus rewards paid during the period, in ETH, and the days of blocks they cover (blocks / 7200), so
   * a period still in progress or at the start of the data isn't read as a whole one
   */
  rewards: {
    attestationEth: number;
    syncEth: number;
    proposerEth: number;
    penaltiesEth: number;
    dayCount: number;
  } | null;
}

export interface OverviewSnapshot {
  day: string;
  /** Active validators per week across all history, for "lowest since"; null until loaded */
  activeHistory: { day: string; active: number }[] | null;
  epoch: number;
  byType: Record<CredentialType, { count: number; stake: number }>;
  queue: FctValidatorQueueDaily | null;
  histogram: FctValidatorEffectiveBalanceByCredentialTypeDaily[];
}

/** Windows of at most this many days load daily rows; longer ones load weekly rows */
const DAILY_WINDOW_DAYS: Partial<Record<OverviewWindow, number>> = { '30d': 30, '90d': 90 };
const WEEKLY_WINDOW_DAYS: Partial<Record<OverviewWindow, number>> = { '1y': 365, '2y': 730 };

/** Mondays of the last `n` complete weeks, oldest first */
function lastWeeks(n: number): string[] {
  const end = completeBucketEnd('week');
  return Array.from({ length: n }, (_, i) => toUtcDate(end - (n - i) * 7 * DAY));
}

type WeekRow<T> = Omit<T, 'day_start_date'> & { week_start_date?: string };
const asDaily = <T>(rows: WeekRow<T>[] | undefined): T[] =>
  (rows ?? []).map(({ week_start_date, ...rest }) => ({ ...rest, day_start_date: week_start_date }) as T);

const emptyCredential = (): OverviewPeriod['credential'] =>
  Object.fromEntries(
    CREDENTIAL_TYPES.map(ct => [ct, { count: 0, effectiveBalanceEth: 0 }])
  ) as OverviewPeriod['credential'];

const emptyPeriod = (day: string): OverviewPeriod => ({
  day,
  status: { pending: 0, active: 0, exiting: 0, exited: 0 },
  credential: emptyCredential(),
  activationQueueEth: null,
  exitQueueEth: null,
  partialWithdrawalQueueEth: null,
  ops: {},
  rewards: null,
});

function addCounts(p: OverviewPeriod, r: FctValidatorCountByCredentialTypeDaily): void {
  const ct = r.credential_type as CredentialType;
  p.status.pending += r.pending_validator_count ?? 0;
  p.status.active += r.active_validator_count ?? 0;
  p.status.exiting += r.exiting_validator_count ?? 0;
  p.status.exited += r.exited_validator_count ?? 0;
  if (p.credential[ct]) {
    p.credential[ct].count += r.active_validator_count ?? 0;
    p.credential[ct].effectiveBalanceEth += (r.active_effective_balance ?? 0) / GWEI;
  }
}

function addQueue(p: OverviewPeriod, q: FctValidatorQueueDaily): void {
  p.activationQueueEth = ((q.activation_queue_effective_balance ?? 0) + (q.pending_deposit_amount ?? 0)) / GWEI;
  p.exitQueueEth = (q.exit_queue_effective_balance ?? 0) / GWEI;
  p.partialWithdrawalQueueEth = (q.pending_partial_withdrawal_amount ?? 0) / GWEI;
}

/**
 * Network validator series for the overview, one row per day (30d, 90d) or per week (longer windows),
 * plus the latest snapshot. Every value comes from the xatu-cbt validator tables.
 */
export function useOverviewData(window: OverviewWindow): {
  period: 'day' | 'week';
  periods: OverviewPeriod[];
  /**
   * The week in progress, as of the snapshot day, when the weekly periods end before it. Counts and queues only, so
   * the per-week totals don't show a partial week.
   */
  current: OverviewPeriod | null;
  snapshot: OverviewSnapshot | null;
  isLoading: boolean;
  error: Error | null;
} {
  const dailyDays = DAILY_WINDOW_DAYS[window];
  const period = dailyDays !== undefined ? 'day' : 'week';
  const weeklyDays = WEEKLY_WINDOW_DAYS[window];
  const thisWeek = currentUtcWeek();
  const dayFilter = dailyDays !== undefined ? { day_start_date_in_values: completeUtcDays(dailyDays).join(',') } : {};
  const weekFilter =
    weeklyDays !== undefined
      ? { week_start_date_in_values: lastWeeks(Math.round(weeklyDays / 7)).join(',') }
      : { week_start_date_ne: thisWeek };
  const daily = { ...dayFilter, page_size: PAGE, order_by: 'day_start_date' };
  const weekly = { ...weekFilter, page_size: PAGE, order_by: 'week_start_date' };

  // The period series keep the last window's rows on screen while the next loads, so the page keeps its height
  const counts = useQuery({
    ...(period === 'day'
      ? fctValidatorCountByCredentialTypeDailyServiceListOptions({ query: daily })
      : fctValidatorCountByCredentialTypeWeeklyServiceListOptions({ query: weekly })),
    placeholderData: keepPreviousData,
  });
  const queues = useQuery({
    ...(period === 'day'
      ? fctValidatorQueueDailyServiceListOptions({ query: daily })
      : fctValidatorQueueWeeklyServiceListOptions({ query: weekly })),
    placeholderData: keepPreviousData,
  });
  const operations = useQuery({
    ...(period === 'day'
      ? fctValidatorOperationDailyServiceListOptions({ query: daily })
      : fctValidatorOperationWeeklyServiceListOptions({ query: weekly })),
    placeholderData: keepPreviousData,
  });
  const rewards = useQuery({
    ...(period === 'day'
      ? fctValidatorRewardTotalDailyServiceListOptions({ query: daily })
      : fctValidatorRewardTotalWeeklyServiceListOptions({ query: weekly })),
    placeholderData: keepPreviousData,
  });

  // Every week, whatever the window, so the snapshot's "lowest since" doesn't depend on it
  const history = useQuery(
    fctValidatorCountByCredentialTypeWeeklyServiceListOptions({
      query: { week_start_date_ne: thisWeek, page_size: PAGE, order_by: 'week_start_date' },
    })
  );

  // Snapshot tables: the newest complete day only
  const latestCounts = useQuery(
    fctValidatorCountByCredentialTypeDailyServiceListOptions({
      query: {
        day_start_date_ne: currentUtcDate(),
        order_by: 'day_start_date desc',
        // A day can hold more credential types than Lab charts (hoodi has 0x03 and 0xb0 rows), so read a
        // margin and keep only the newest day's rows below
        page_size: 50,
      },
    })
  );
  const latestDay = latestCounts.data?.fct_validator_count_by_credential_type_daily?.[0]?.day_start_date;
  const latestQueue = useQuery({
    ...fctValidatorQueueDailyServiceListOptions({ query: { day_start_date_eq: latestDay } }),
    enabled: !!latestDay,
  });
  const histogram = useQuery({
    ...fctValidatorEffectiveBalanceByCredentialTypeDailyServiceListOptions({
      query: { day_start_date_eq: latestDay, page_size: PAGE },
    }),
    enabled: !!latestDay,
  });
  const countRows: FctValidatorCountByCredentialTypeDaily[] =
    counts.data && 'fct_validator_count_by_credential_type_daily' in counts.data
      ? (counts.data.fct_validator_count_by_credential_type_daily ?? [])
      : asDaily(
          (
            counts.data as {
              fct_validator_count_by_credential_type_weekly?: WeekRow<FctValidatorCountByCredentialTypeDaily>[];
            }
          )?.fct_validator_count_by_credential_type_weekly
        );
  const queueRows: FctValidatorQueueDaily[] =
    queues.data && 'fct_validator_queue_daily' in queues.data
      ? (queues.data.fct_validator_queue_daily ?? [])
      : asDaily(
          (queues.data as { fct_validator_queue_weekly?: WeekRow<FctValidatorQueueDaily>[] })
            ?.fct_validator_queue_weekly
        );
  const operationRows: FctValidatorOperationDaily[] =
    operations.data && 'fct_validator_operation_daily' in operations.data
      ? (operations.data.fct_validator_operation_daily ?? [])
      : asDaily(
          (operations.data as { fct_validator_operation_weekly?: WeekRow<FctValidatorOperationDaily>[] })
            ?.fct_validator_operation_weekly
        );
  const rewardRows: FctValidatorRewardTotalDaily[] =
    rewards.data && 'fct_validator_reward_total_daily' in rewards.data
      ? (rewards.data.fct_validator_reward_total_daily ?? [])
      : asDaily(
          (rewards.data as { fct_validator_reward_total_weekly?: WeekRow<FctValidatorRewardTotalDaily>[] })
            ?.fct_validator_reward_total_weekly
        );

  // The count snapshots define which periods exist; other series join onto them
  const byDay = new Map<string, OverviewPeriod>();
  for (const r of countRows) {
    const day = r.day_start_date ?? '';
    const p = byDay.get(day) ?? emptyPeriod(day);
    addCounts(p, r);
    byDay.set(day, p);
  }
  for (const q of queueRows) {
    const p = byDay.get(q.day_start_date ?? '');
    if (p) addQueue(p, q);
  }
  for (const o of operationRows) {
    const p = byDay.get(o.day_start_date ?? '');
    if (!p || !o.operation) continue;
    p.ops[o.operation] = { count: o.operation_count ?? 0, amountEth: (o.amount ?? 0) / GWEI };
  }
  for (const r of rewardRows) {
    const p = byDay.get(r.day_start_date ?? '');
    if (!p) continue;
    // Penalties are stored as negative gwei and `attestation_total` is net of them
    const attestationPenalty = -(r.attestation_penalty ?? 0);
    const syncPenalty = -(r.sync_committee_penalty ?? 0);
    p.rewards = {
      attestationEth: ((r.attestation_total ?? 0) + attestationPenalty) / GWEI,
      syncEth: (r.sync_committee_reward ?? 0) / GWEI,
      proposerEth: (r.proposer_total ?? 0) / GWEI,
      penaltiesEth: (attestationPenalty + syncPenalty) / GWEI,
      dayCount: (r.block_count ?? 0) / SLOTS_PER_DAY,
    };
  }
  const periods = [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));

  const activeByWeek = new Map<string, number>();
  for (const r of history.data?.fct_validator_count_by_credential_type_weekly ?? []) {
    const week = r.week_start_date ?? '';
    activeByWeek.set(week, (activeByWeek.get(week) ?? 0) + (r.active_validator_count ?? 0));
  }
  const latestRows = (latestCounts.data?.fct_validator_count_by_credential_type_daily ?? []).filter(
    r => r.day_start_date === latestDay
  );
  const snapshot: OverviewSnapshot | null = latestDay
    ? {
        day: latestDay,
        activeHistory: history.data ? [...activeByWeek].map(([day, active]) => ({ day, active })) : null,
        epoch: latestRows[0]?.epoch ?? 0,
        byType: Object.fromEntries(
          CREDENTIAL_TYPES.map(ct => {
            const row = latestRows.find(r => r.credential_type === ct);
            return [
              ct,
              { count: row?.active_validator_count ?? 0, stake: (row?.active_effective_balance ?? 0) / GWEI },
            ];
          })
        ) as OverviewSnapshot['byType'],
        queue: latestQueue.data?.fct_validator_queue_daily?.[0] ?? null,
        histogram: histogram.data?.fct_validator_effective_balance_by_credential_type_daily ?? [],
      }
    : null;

  const latestWeek = latestDay ? weekStartOf(latestDay) : '';
  let current: OverviewPeriod | null = null;
  if (period === 'week' && latestRows.length > 0 && latestWeek > (periods.at(-1)?.day ?? '')) {
    current = emptyPeriod(latestWeek);
    for (const r of latestRows) addCounts(current, r);
    if (snapshot?.queue) addQueue(current, snapshot.queue);
  }

  const all = [counts, queues, operations, rewards, latestCounts, latestQueue, histogram];
  return {
    period,
    periods,
    current,
    snapshot,
    isLoading: all.some(q => q.isLoading),
    error: (all.find(q => q.error)?.error ?? null) as Error | null,
  };
}

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  fctValidatorBlsCredentialByEntityDailyServiceListOptions,
  fctValidatorBlsCredentialDepositServiceListOptions,
  fctValidatorCountByCredentialTypeDailyServiceListOptions,
  fctValidatorOperationDailyServiceListOptions,
  fctValidatorQueueDailyServiceListOptions,
  fctValidatorStakeByEntityDailyServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type {
  FctValidatorBlsCredentialByEntityDaily,
  FctValidatorBlsCredentialDeposit,
  FctValidatorOperationDaily,
  FctValidatorStakeByEntityDaily,
} from '@/api/types.gen';
import {
  conversionPace,
  groupHolders,
  holderOf,
  PACE_DAYS,
  type Holder,
  type Pace,
} from '@/pages/ethereum/forks/utils/bls-validators';
import { toUtcDate } from '@/utils/time';

const DAY = 86_400;
const GWEI = 1e9;
const REFRESH_MS = 10 * 60_000;
/** Days of the count the chart shows before now */
const CHART_DAYS = 90;
/** Months of conversions shown, the one in progress included */
const MONTHS = 24;
/** Months of new validators shown, the one in progress included */
const NEW_MONTHS = 12;
/** When deposits became execution requests. Seconds */
const ELECTRA = 1_746_612_311;

export interface CountPoint {
  /** Unix seconds: the epoch the day's validators were counted at */
  time: number;
  /** Validators with 0x00 credentials, exited ones included */
  count: number;
  /** Balance of the active ones in ETH */
  activeEth: number;
}

export interface Conversions {
  /** Complete UTC days, oldest first */
  days: { day: string; count: number }[];
  /** Calendar months, oldest first, the last one in progress */
  months: { month: string; count: number }[];
  pace: Pace | null;
}

export interface NewValidators {
  /** Validators created with 0x00 credentials in each of the last calendar months, oldest first */
  months: { month: string; count: number }[];
  created: number;
  /** Of those, the ones that have converted since */
  converted: number;
  /** Deposits waiting in the queue that would create one */
  pending: number;
  /** Deposits since Electra that were processed and created no validator */
  lost: number;
  /** Those made from `hezeAt` on, and their ETH */
  lostSinceHeze: number;
  lostSinceHezeEth: number;
}

interface Section<T> {
  data: T | undefined;
  isLoading: boolean;
  error: unknown;
  retry: () => void;
}

const section = <T>(data: T | undefined, queries: readonly ReturnType<typeof asState>[]): Section<T> => ({
  data,
  isLoading: data === undefined && queries.some(query => query.isPending && !query.failureReason),
  error: queries.map(query => query.error ?? query.failureReason).find(Boolean) ?? null,
  retry: () => queries.forEach(query => void query.refetch()),
});
const asState = (query: {
  isPending: boolean;
  error: unknown;
  failureReason: unknown;
  refetch: () => unknown;
}): typeof query => query;

const daySeconds = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 1000;
const dayOf = (row: { day_start_date?: string }): string => row.day_start_date ?? '';
const newestDay = (rows: readonly { day_start_date?: string }[] | undefined): string | undefined =>
  rows?.reduce<string | undefined>((last, row) => (!last || dayOf(row) > last ? dayOf(row) : last), undefined);

/** "2026-12" and the months before it, oldest first */
function lastMonths(count: number, now: number): string[] {
  const date = new Date(now * 1000);
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - (count - 1 - i), 1)).toISOString().slice(0, 7)
  );
}

/** Conversions by day up to `lastWhole`, the last whole day, and by month up to `today`. `rows` are oldest first */
function conversionsOf(
  rows: readonly FctValidatorOperationDaily[],
  today: string,
  lastWhole: string
): Conversions | undefined {
  if (rows.length === 0) return undefined;
  const byDay = [...new Map(rows.map(row => [dayOf(row), row.validator_count ?? 0]))];
  const days = byDay.filter(([day]) => day <= lastWhole).map(([day, count]) => ({ day, count }));
  const months = lastMonths(MONTHS, daySeconds(today)).map(month => ({
    month,
    count: byDay.reduce((sum, [day, count]) => (day.startsWith(month) ? sum + count : sum), 0),
  }));
  return { days, months, pace: conversionPace(days.slice(-365).map(({ count }) => count)) };
}

/** Validators by who holds them. `fell` is how many fewer of a holder's are active than `PACE_DAYS` ago, when known */
export interface Holders {
  day: string;
  groups: (Holder & { fell?: number })[];
}

/** The newest day's validators by holder, with the fall of each holder's active ones between two days of `stake` */
function holdersOf(
  rows: readonly FctValidatorBlsCredentialByEntityDaily[],
  stake: readonly FctValidatorStakeByEntityDaily[],
  [first, last]: readonly [string, string]
): Holders | undefined {
  const day = newestDay(rows);
  if (!day) return undefined;
  const hasBothDays = [first, last].every(edge => stake.some(row => dayOf(row) === edge));
  const change = new Map<string | undefined, number>();
  for (const row of stake) {
    const id = holderOf(row);
    const sign = dayOf(row) === first ? 1 : -1;
    change.set(id, (change.get(id) ?? 0) + sign * (row.active_validator_count ?? 0));
  }
  return {
    day,
    groups: groupHolders(rows.filter(row => dayOf(row) === day)).map(group => ({
      ...group,
      fell: hasBothDays
        ? Math.max(
            0,
            (group.others ?? [group.id]).reduce((sum, id) => sum + (change.get(id) ?? 0), 0)
          )
        : undefined,
    })),
  };
}

function newValidatorsOf(
  rows: readonly FctValidatorBlsCredentialDeposit[],
  today: string,
  hezeAt: number | undefined
): NewValidators {
  const monthOf = (row: FctValidatorBlsCredentialDeposit): string =>
    toUtcDate(row.validator_created_date_time ?? 0).slice(0, 7);
  const shown = lastMonths(NEW_MONTHS, daySeconds(today));
  const created = rows.filter(row => row.status === 'created' && monthOf(row) >= shown[0]!);
  const lost = rows.filter(row => row.status === 'skipped');
  const lostSinceHeze = lost.filter(row => hezeAt !== undefined && (row.slot_start_date_time ?? 0) >= hezeAt);
  return {
    months: shown.map(month => ({ month, count: created.filter(row => monthOf(row) === month).length })),
    created: created.length,
    converted: created.filter(row => row.validator_credential_type !== '0x00').length,
    pending: rows.filter(row => row.status === 'pending').length,
    lost: lost.length,
    lostSinceHeze: lostSinceHeze.length,
    lostSinceHezeEth: lostSinceHeze.reduce((sum, row) => sum + (row.amount ?? 0), 0) / GWEI,
  };
}

/**
 * The validators that still have 0x00 credentials: how many there are, how fast they convert, who holds them, and the
 * deposits that make new ones. `now` is in Unix seconds. Once conversions end, `endsAt` holds everything at the last
 * whole day before it.
 */
export function useBlsValidators({
  now,
  endsAt,
  hezeAt,
}: {
  now: number;
  endsAt: number | undefined;
  hezeAt: number | undefined;
}): {
  counts: Section<CountPoint[]>;
  conversions: Section<Conversions>;
  holders: Section<Holders>;
  fresh: Section<NewValidators>;
  /** Deposits of every kind in the queue */
  queue: Section<number>;
} {
  // The day in progress, or the last whole one before conversions ended
  const today = toUtcDate(endsAt === undefined ? now : Math.floor(endsAt / DAY) * DAY - 1);
  const before = (days: number): string => toUtcDate(daySeconds(today) - days * DAY);
  /** The `days` up to today and, once conversions ended, the days since, as daily tables can't be read up to a day */
  const newest = (
    days: number,
    rowsPerDay = 1
  ): { day_start_date_ne: string; order_by: string; page_size: number } => ({
    day_start_date_ne: '1970-01-01',
    order_by: 'day_start_date desc',
    page_size: Math.min(10_000, (days + Math.floor((now - daySeconds(today)) / DAY)) * rowsPerDay),
  });
  const shared = { placeholderData: keepPreviousData, refetchInterval: REFRESH_MS } as const;

  const countQuery = useQuery({
    ...fctValidatorCountByCredentialTypeDailyServiceListOptions({
      query: {
        credential_type_eq: '0x00',
        ...newest(CHART_DAYS),
      },
    }),
    ...shared,
  });
  const operationQuery = useQuery({
    ...fctValidatorOperationDailyServiceListOptions({
      query: {
        operation_eq: 'bls_to_execution_change',
        ...newest(MONTHS * 31),
      },
    }),
    ...shared,
  });
  const holderQuery = useQuery({
    ...fctValidatorBlsCredentialByEntityDailyServiceListOptions({
      query: { day_start_date_in_values: [today, before(1), before(2)].join(','), page_size: 1000 },
    }),
    ...shared,
  });
  const stakeQuery = useQuery({
    ...fctValidatorStakeByEntityDailyServiceListOptions({
      query: {
        credential_type_eq: '0x00',
        day_start_date_in_values: [before(PACE_DAYS + 1), before(1)].join(','),
        page_size: 10_000,
      },
    }),
    ...shared,
  });
  const depositQuery = useQuery({
    ...fctValidatorBlsCredentialDepositServiceListOptions({
      query: { slot_start_date_time_gte: ELECTRA, status_ne: 'top_up', page_size: 10_000 },
    }),
    ...shared,
  });
  const queueQuery = useQuery({
    ...fctValidatorQueueDailyServiceListOptions({
      query: { day_start_date_in_values: [today, before(1)].join(','), order_by: 'day_start_date desc', page_size: 1 },
    }),
    ...shared,
  });

  const counts = (countQuery.data?.fct_validator_count_by_credential_type_daily ?? [])
    .filter(row => dayOf(row) <= today)
    .map(row => ({
      time: row.epoch_start_date_time ?? 0,
      count: row.validator_count ?? 0,
      activeEth: (row.active_balance ?? 0) / GWEI,
    }))
    .reverse();

  return {
    counts: section(counts.length > 0 ? counts : undefined, [asState(countQuery)]),
    conversions: section(
      conversionsOf(
        (operationQuery.data?.fct_validator_operation_daily ?? []).filter(row => dayOf(row) <= today).reverse(),
        today,
        endsAt === undefined ? before(1) : today
      ),
      [asState(operationQuery)]
    ),
    holders: section(
      stakeQuery.isPending && !stakeQuery.failureReason
        ? undefined
        : holdersOf(
            holderQuery.data?.fct_validator_bls_credential_by_entity_daily ?? [],
            stakeQuery.data?.fct_validator_stake_by_entity_daily ?? [],
            [before(PACE_DAYS + 1), before(1)]
          ),
      [asState(holderQuery), asState(stakeQuery)]
    ),
    fresh: section(
      depositQuery.data && newValidatorsOf(depositQuery.data.fct_validator_bls_credential_deposit ?? [], today, hezeAt),
      [asState(depositQuery)]
    ),
    queue: section(queueQuery.data?.fct_validator_queue_daily?.[0]?.pending_deposit_count, [asState(queueQuery)]),
  };
}

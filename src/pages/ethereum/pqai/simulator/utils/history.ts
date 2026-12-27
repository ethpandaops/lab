import type {
  AdminCbtIncremental,
  FctValidatorConsolidationByEntityDaily,
  FctValidatorConsolidationUptakeByEntityDaily,
  FctValidatorStakeMovementDaily,
} from '@/api/types.gen';

import { depositFlow, exitFlow } from './flows';
import { mergedByFork, positions, STRETCH_DAYS, type MergeHistory, type Position, type Staker } from './merging';
import { label, pairKey, SMALLEST_STAKER_ETH, type Flow, type Strays } from './simulation';

const GWEI = 1e9;
const DAY_MS = 86_400_000;
/**
 * The first day the past is cut at, once validators could hold more than 32 ETH and merge, and days between two. The
 * others follow from it whatever the last day is, so an older link opens on the same past later
 */
const FIRST_DAY = '2025-05-14';
const STEP_DAYS = 14;
/** Electra, when a withdrawal address could first start an exit. Exits from before then would count another behaviour */
const EXITS_FROM = '2025-05-07';
/** Days ahead of the forecasts that the runs are sized on, and how many must be over for that */
export const HORIZONS = [56, 126];
const ENOUGH = 10;
/** Runs averaged for how much merging was expected */
const EXPECTED_RUNS = 100;
/** Days of activations that say in what sizes new stake comes in */
const NEW_STAKE_DAYS = 90;

/** What was recorded of what stakers did: each table's rows, in any order, and maybe past the day asked for */
export interface HistoryRows {
  uptake: FctValidatorConsolidationUptakeByEntityDaily[];
  movement: FctValidatorStakeMovementDaily[];
  /** What each entity merged, on every day since it became possible */
  consolidations: FctValidatorConsolidationByEntityDaily[];
  /** The stretches of time `consolidations` was filled for, since a day on which nobody merged has no row */
  filled: AdminCbtIncremental[];
}

/** What a forecast from a past day needs to be made again, and how far off its deposits and exits were */
export interface PastForecast {
  stakers: Staker[];
  mergeHistory: MergeHistory;
  days: number;
  /** ETH that small validators asked to merge in the meantime */
  merged: number;
  /** By how much of all stake a day more or less was deposited, and exited, than expected */
  deposits: number;
  exits: number;
}

/** What the past says on a day about what comes next */
export interface Past {
  mergeHistory: MergeHistory;
  /** Share of newly activated ETH that came in large validators */
  largeDeposits: number;
  deposited: Flow;
  exited: Flow;
  /** Forecasts that were over by the day */
  forecasts: PastForecast[];
}

export const addDays = (day: string, days: number): string =>
  new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

/** The first day of what moved that the past on FIRST_DAY looks back to, for the sizes of new stake */
const MOVED_FROM = addDays(FIRST_DAY, -STEP_DAYS * Math.ceil(NEW_STAKE_DAYS / STEP_DAYS));

/** The days up to `day` that the past is cut at, oldest first */
export function historyDays(day: string): string[] {
  const days: string[] = [];
  for (let cut = FIRST_DAY; cut <= day; cut = addDays(cut, STEP_DAYS)) days.push(cut);
  return days;
}

/** The last day that `stretches` reach without a hole from the day after validators could merge, or null when they leave out the start */
function filledThrough(stretches: AdminCbtIncremental[]): string | null {
  const from = Date.parse(addDays(EXITS_FROM, 1)) / 1000;
  let end = from;
  for (const { position = 0, interval = 0 } of [...stretches].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)))
    if (position <= end) end = Math.max(end, position + interval);
  return end > from ? new Date((end - 1) * 1000).toISOString().slice(0, 10) : null;
}

/** The last day up to `day` with every day before it recorded, or null when the first ones aren't */
export function recordedThrough(day: string, { uptake, movement, filled }: HistoryRows): string | null {
  const moved = new Set(movement.map(row => row.day_start_date));
  const started = new Set(uptake.map(row => row.day_start_date));
  const missing = historyDays(addDays(day, -STRETCH_DAYS)).find(start => !started.has(start));
  let through = missing === undefined ? day : addDays(missing, STRETCH_DAYS - 1);
  for (let on = MOVED_FROM; on <= through; on = addDays(on, 1)) if (!moved.has(on)) through = addDays(on, -1);
  const merged = filledThrough(filled);
  if (merged === null) return null;
  if (merged < through) through = merged;
  return started.has(FIRST_DAY) && through >= FIRST_DAY ? through : null;
}

/** Who could merge on each day the past is cut at, and what they did over the stretch after */
function stakersByDay(
  days: string[],
  { uptake, consolidations }: Pick<HistoryRows, 'uptake' | 'consolidations'>
): Map<string, Array<Staker & { asked: number }>> {
  const moves = consolidations.map(row => ({
    on: row.day_start_date ?? '',
    key: pairKey(label(row.organisation), label(row.operator_organisation)),
    eth: (row.consolidated_effective_balance ?? 0) / GWEI,
  }));
  const before = new Map(
    days.map(day => {
      const from = addDays(day, 1 - STRETCH_DAYS);
      const sums = new Map<string, { recent: number; merged: number }>();
      for (const { on, key, eth } of moves) {
        if (on > day) continue;
        const sum = sums.get(key) ?? { recent: 0, merged: 0 };
        sums.set(key, { recent: sum.recent + (on >= from ? eth : 0), merged: sum.merged + eth });
      }
      return [day, sums];
    })
  );
  const stakers = new Map(days.map(day => [day, [] as Array<Staker & { asked: number }>]));
  for (const row of uptake) {
    const smallEth = (row.consolidatable_effective_balance ?? 0) / GWEI;
    if (smallEth < SMALLEST_STAKER_ETH) continue;
    const [organisation, operatorOrganisation] = [label(row.organisation), label(row.operator_organisation)];
    const sums = before.get(row.day_start_date ?? '')?.get(pairKey(organisation, operatorOrganisation));
    const queued = (row.queued_effective_balance ?? 0) / GWEI;
    stakers.get(row.day_start_date ?? '')?.push({
      organisation,
      operatorOrganisation,
      smallEth,
      recentEth: (sums?.recent ?? 0) + queued,
      mergedEth: (sums?.merged ?? 0) + queued,
      asked: (row.requested_effective_balance_next_28d ?? 0) / GWEI,
    });
  }
  return stakers;
}

/** How many stakers in each position merged nothing, and the share each of the others did */
function outcomesOf(stakers: Array<Staker & { asked: number }>): MergeHistory[number] {
  const placed = positions(stakers);
  const of = (position: Position): number[] => {
    const shares = stakers.flatMap(({ asked, smallEth }, i) =>
      placed[i] === position ? [Math.round(Math.min(1, asked / smallEth) * 1000) / 1000] : []
    );
    const merged = shares.filter(share => share > 0).sort((a, b) => a - b);
    return [shares.length - merged.length, ...merged];
  };
  return { merging: of('merging'), paused: of('paused'), near: of('near'), untouched: of('untouched') };
}

/** What was recorded up to `day` says about what comes next */
export function pastOn(day: string, rows: Omit<HistoryRows, 'filled'>): Past {
  const days = historyDays(day);
  const starts = days.filter(start => addDays(start, STRETCH_DAYS) <= day);
  const stakers = stakersByDay(starts, rows);
  const stretches = starts.map(start => outcomesOf(stakers.get(start) ?? []));
  const before = (on: string): MergeHistory =>
    stretches.slice(0, starts.filter(s => addDays(s, STRETCH_DAYS) <= on).length);

  const movement = new Map(rows.movement.map(row => [row.day_start_date ?? '', row]));
  const deposits = rows.movement.map(row => ({ day: row.day_start_date, gwei: row.deposit_amount ?? 0 }));
  const exits = rows.movement
    .filter(row => (row.day_start_date ?? '') >= EXITS_FROM)
    .map(row => ({ day: row.day_start_date, gwei: row.exit_effective_balance ?? 0 }));
  /** ETH on the days after one and up to another */
  const total = (
    after: string,
    to: string,
    gwei: (row: FctValidatorStakeMovementDaily) => number | null | undefined
  ): number =>
    rows.movement.reduce((sum, row) => {
      const on = row.day_start_date ?? '';
      return on > after && on <= to ? sum + (gwei(row) ?? 0) : sum;
    }, 0) / GWEI;

  const forecasts = HORIZONS.flatMap(horizon =>
    days.flatMap((start): PastForecast[] => {
      const end = addDays(start, horizon);
      if (end > day) return [];
      const active = (movement.get(start)?.active_effective_balance ?? 0) / GWEI;
      const off = (sum: number, daily: number): number => Math.abs(sum / horizon - daily) / Math.max(1, active);
      return [
        {
          stakers: stakers.get(start) ?? [],
          mergeHistory: before(start),
          days: horizon,
          merged: total(start, end, row => row.requested_consolidation_effective_balance),
          deposits: off(
            total(start, end, row => row.deposit_amount),
            depositFlow(deposits, start).expected
          ),
          exits: off(
            total(start, end, row => row.exit_effective_balance),
            exitFlow(exits, start).expected
          ),
        },
      ];
    })
  );

  const last = days.at(-1);
  return {
    mergeHistory: stretches,
    largeDeposits: last ? largeShare(last, movement) : 0,
    deposited: depositFlow(deposits, day),
    exited: exitFlow(exits, day),
    forecasts,
  };
}

/**
 * Share of the ETH activated in the 90 days up to two weeks before `day` that came in large validators, each as large as
 * it was on the first day the past is cut at from then on
 */
function largeShare(day: string, movement: ReadonlyMap<string, FctValidatorStakeMovementDaily>): number {
  let [all, large] = [0, 0];
  for (let since = 0; since < NEW_STAKE_DAYS; since++) {
    const cut = movement.get(addDays(day, -STEP_DAYS * (1 + Math.floor(since / STEP_DAYS))));
    all += cut?.activated_effective_balances?.[since % STEP_DAYS] ?? 0;
    large += cut?.activated_large_effective_balances?.[since % STEP_DAYS] ?? 0;
  }
  return all > 0 ? Math.round((100 * large) / all) / 100 : 0;
}

/** How far off nine in ten of `forecasts` were at most, or null when too few were over to say */
export function straysOf(forecasts: readonly PastForecast[]): Strays | null {
  if (forecasts.length < ENOUGH) return null;
  const reach = (misses: number[]): number => {
    const sorted = misses.sort((a, b) => a - b);
    return sorted[Math.round(0.9 * (sorted.length - 1))] ?? 0;
  };
  return {
    deposits: Number(reach(forecasts.map(f => f.deposits)).toFixed(5)),
    exits: Number(reach(forecasts.map(f => f.exits)).toFixed(5)),
    merging: Number(reach(forecasts.flatMap(mergingMissed)).toFixed(1)),
  };
}

/** How many times as much, or as little, was merged as expected. Nothing when none was merged yet to expect any from */
function mergingMissed({ stakers, mergeHistory, days, merged }: PastForecast): number[] {
  const mergedShares = mergedByFork(stakers, mergeHistory, days, 1);
  let expected = 0;
  for (let run = 0; run < EXPECTED_RUNS; run++) {
    mergedShares(run, 0).forEach((share, i) => (expected += ((stakers[i]?.smallEth ?? 0) * share) / EXPECTED_RUNS));
  }
  return expected > 0 ? [Math.exp(Math.abs(Math.log(Math.max(1, merged) / expected)))] : [];
}

import type { FctValidatorBlsCredentialByEntityDaily } from '@/api/types.gen';
import type { Network } from '@/hooks/useConfig';

const GWEI = 1e9;
const DAY = 86_400;
/** Days a conversion pace is averaged over */
export const PACE_DAYS = 30;
/** Holders with fewer validators than this are shown together */
const MIN_HOLDER = 50;

/** The page's URL slug and name. EIP-8365 stops new 0x00 validators and leaves the existing ones alone */
export const BLS_VALIDATORS_SLUG = 'eip-8365';
export const BLS_VALIDATORS_NAME = 'No new 0x00 validators';

/** Whether the network has the tables this page reads */
export const tracksBlsValidators = (network: Pick<Network, 'name'>): boolean => network.name === 'mainnet';

export type BlsState = 'active' | 'silent' | 'exited';

/** Conversions per day: now, and in the fastest and slowest stretch as long over the days given */
export interface Pace {
  now: number;
  fastest: number;
  slowest: number;
}

/** The pace of the last `PACE_DAYS` of `daily` conversions, oldest first; null without that many days */
export function conversionPace(daily: readonly number[]): Pace | null {
  if (daily.length < PACE_DAYS) return null;
  let sum = daily.slice(0, PACE_DAYS).reduce((a, b) => a + b, 0);
  const sums = [sum];
  for (let i = PACE_DAYS; i < daily.length; i++) {
    sum += daily[i]! - daily[i - PACE_DAYS]!;
    sums.push(sum);
  }
  return { now: sum / PACE_DAYS, fastest: Math.max(...sums) / PACE_DAYS, slowest: Math.min(...sums) / PACE_DAYS };
}

/** Validators left at `at` when `perDay` convert from the `count` at `since`. Times are Unix seconds */
export function validatorsLeft(count: number, perDay: number, since: number, at: number): number {
  return Math.max(0, count - (perDay * Math.max(0, at - since)) / DAY);
}

export interface Holder {
  /** Label id of the owner or, where only that is known, the operator. Undefined for validators that match nobody */
  id?: string;
  /** Label ids of the small holders this one stands for */
  others?: string[];
  count: number;
  eth: number;
  states: Record<BlsState, number>;
}

/** Whether a label names someone. Whale clusters are only an address */
const isNamed = (label: string | undefined): label is string =>
  !!label && label !== 'unknown' && !label.startsWith('whale_');

/** The label id a row's validators go by */
export function holderOf(row: { organisation?: string; operator_organisation?: string }): string | undefined {
  return [row.organisation, row.operator_organisation].find(isNamed);
}

const emptyHolder = (id?: string): Holder => ({
  id,
  count: 0,
  eth: 0,
  states: { active: 0, silent: 0, exited: 0 },
});

/** One day's 0x00 validators by who holds them: those that match nobody first, then the largest, the small ones last */
export function groupHolders(rows: readonly FctValidatorBlsCredentialByEntityDaily[]): Holder[] {
  const holders = new Map<string | undefined, Holder>();
  for (const row of rows) {
    const count = row.validator_count ?? 0;
    if (count === 0) continue;
    const id = holderOf(row);
    const holder = holders.get(id) ?? emptyHolder(id);
    const state: BlsState = row.state === 'silent' || row.state === 'exited' ? row.state : 'active';
    holder.count += count;
    holder.eth += (row.balance ?? 0) / GWEI;
    holder.states[state] += count;
    holders.set(id, holder);
  }
  const unmatched = holders.get(undefined);
  const named = [...holders.values()].filter(({ id }) => id !== undefined).sort((a, b) => b.count - a.count);
  const small = named.filter(({ count }) => count < MIN_HOLDER);
  const shown = small.length > 1 ? named.filter(({ count }) => count >= MIN_HOLDER) : named;
  const rest = small.reduce<Holder>(
    (sum, { id, count, eth, states }) => ({
      ...sum,
      others: [...(sum.others ?? []), id!],
      count: sum.count + count,
      eth: sum.eth + eth,
      states: {
        active: sum.states.active + states.active,
        silent: sum.states.silent + states.silent,
        exited: sum.states.exited + states.exited,
      },
    }),
    emptyHolder()
  );
  return [...(unmatched ? [unmatched] : []), ...shown, ...(small.length > 1 ? [rest] : [])];
}

/** Validators in a square */
export const PER_SQUARE = 10;

/** Splits `parts` into whole squares that add up to those of their sum: the largest remainders are rounded up */
export function toSquares(parts: readonly number[]): number[] {
  const sum = parts.reduce((a, b) => a + b, 0);
  const total = sum === 0 ? 0 : Math.max(1, Math.round(sum / PER_SQUARE));
  const squares = parts.map(part => Math.floor(part / PER_SQUARE));
  const spare = total - squares.reduce((a, b) => a + b, 0);
  const byRemainder = parts.map((_, i) => i).sort((a, b) => (parts[b]! % PER_SQUARE) - (parts[a]! % PER_SQUARE));
  for (const i of byRemainder.slice(0, spare)) squares[i] = squares[i]! + 1;
  return squares;
}

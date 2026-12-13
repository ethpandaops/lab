import type {
  FctAddressEthBalanceByDormancyDaily,
  FctAddressEthBalanceByKeyExposureDaily,
  FctAddressKeyExposureSettledTransitionDaily,
} from '@/api/types.gen';

/** Whether an address's public key is on chain: never_signed addresses show only its hash */
export type KeyExposure = 'never_signed' | 'signed' | 'contract';

export const KEY_EXPOSURES: readonly KeyExposure[] = ['never_signed', 'signed', 'contract'];

export const KEY_EXPOSURE_LABEL: Record<KeyExposure, string> = {
  never_signed: 'Never signed',
  signed: 'Signed',
  contract: 'Contract',
};

/** Smallest balance, in ETH, the bunker mode tables track an address at */
export const CUTOFF_ETH = 1;
/** Key exposure the transition table gives an address under the cutoff */
export const BELOW_CUTOFF = 'below_1_eth';
/** Smallest move, in percentage points, of the never-signed share of the holders' ETH the verdict counts as a change */
const DEAD_ZONE_POINTS = 0.5;

const ETH_TIERS = [1, 10, 100, 1_000, 10_000, 100_000] as const;
const USD_TIERS = [0, 1e6, 1e7, 1e8, 1e9] as const;

export const ETH_TIER_LABEL: Record<number, string> = {
  1: '1 to 10',
  10: '10 to 100',
  100: '100 to 1K',
  1_000: '1K to 10K',
  10_000: '10K to 100K',
  100_000: '100K+',
};
export const USD_TIER_LABEL: Record<number, string> = {
  0: 'Under $1M',
  1e6: '$1M to $10M',
  1e7: '$10M to $100M',
  1e8: '$100M to $1B',
  1e9: '$1B+',
};

interface Holding {
  count: number;
  eth: number;
}

export type ByExposure = Record<KeyExposure, Holding>;

/** The lower bounds of an address's ETH band and its US dollar band at the day's close, as the rollup buckets them */
interface Bands {
  ethTier: number;
  usdTier: number;
}

/** Which bands count as holders */
export type HolderFilter = (bands: Bands) => boolean;

export interface ExposureDay {
  day: string;
  /** ETH/USD close the dollar bands are drawn at, null without one */
  price: number | null;
  /** Addresses at the cutoff or above by key exposure, in each pair of ETH and dollar bands */
  cells: (Bands & { holders: ByExposure })[];
}

/**
 * A day's new never-signed holders, and never-signed holders that signed, counting only addresses that held that state
 * 7 straight days: the day and the 6 after it, or the 7 days before
 */
export interface FlowDay {
  day: string;
  /** Addresses under the cutoff the day before that ended it never-signed at or above it, and the ETH they hold */
  newHolders: Holding;
  /**
   * Never-signed holders that signed, and the ETH they held the day before. Includes those that also moved it all
   * out, which end the day under the cutoff
   */
  signedHolders: Holding;
}

/** Lower bound of how long a signed holder had gone without signing, in years; 0 is under a year */
export type Dormancy = 0 | 1 | 3 | 5 | 8;

const DORMANCIES: readonly Dormancy[] = [0, 1, 3, 5, 8];
/** Dormancy bands of a year or more, which count a holder as idle, or as signing again when it signs */
export const IDLE_DORMANCIES: readonly Dormancy[] = [1, 3, 5, 8];

export const DORMANCY_LABEL: Record<Dormancy, string> = {
  0: 'Under a year',
  1: '1 to 3 years',
  3: '3 to 5 years',
  5: '5 to 8 years',
  8: '8+ years',
};

type ByDormancy = Record<Dormancy, Holding>;

/** A day's signed holders by how long since they last signed, and those that signed again after a year or more */
export interface IdleDay {
  day: string;
  cells: (Bands & { idle: ByDormancy; woken: ByDormancy })[];
}

const emptyDormancy = (): ByDormancy => ({
  0: { count: 0, eth: 0 },
  1: { count: 0, eth: 0 },
  3: { count: 0, eth: 0 },
  5: { count: 0, eth: 0 },
  8: { count: 0, eth: 0 },
});

const MICRO_ETH_IN_WEI = 1_000_000_000_000n;

/** Wei as the API sends it, a decimal string, in ETH to the micro-ether */
export const weiToEth = (wei: string | undefined): number => (wei ? Number(BigInt(wei) / MICRO_ETH_IN_WEI) / 1e6 : 0);

const emptyExposure = (): ByExposure => ({
  never_signed: { count: 0, eth: 0 },
  signed: { count: 0, eth: 0 },
  contract: { count: 0, eth: 0 },
});

const addTo = (target: ByExposure, exposure: KeyExposure, count: number, eth: number): void => {
  target[exposure].count += count;
  target[exposure].eth += eth;
};

/** Each day's holders by key exposure in each pair of ETH and dollar bands, oldest first */
export function exposureDays(rows: readonly FctAddressEthBalanceByKeyExposureDaily[]): ExposureDay[] {
  const byDay = new Map<string, ExposureDay>();
  for (const row of rows) {
    const exposure = row.key_exposure as KeyExposure;
    if (!row.day_start_date || !KEY_EXPOSURES.includes(exposure)) continue;
    const entry = byDay.get(row.day_start_date) ?? {
      day: row.day_start_date,
      price: row.eth_usd_price ?? null,
      cells: [],
    };
    const ethTier = row.eth_tier ?? CUTOFF_ETH;
    const usdTier = row.usd_tier ?? 0;
    let cell = entry.cells.find(c => c.ethTier === ethTier && c.usdTier === usdTier);
    if (!cell) {
      cell = { ethTier, usdTier, holders: emptyExposure() };
      entry.cells.push(cell);
    }
    addTo(cell.holders, exposure, row.address_count ?? 0, weiToEth(row.balance));
    byDay.set(row.day_start_date, entry);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** The day's holders in the bands `filter` keeps, by key exposure */
export function holdersOf(day: ExposureDay, filter: HolderFilter): ByExposure {
  const holders = emptyExposure();
  for (const cell of day.cells) {
    if (!filter(cell)) continue;
    for (const exposure of KEY_EXPOSURES)
      addTo(holders, exposure, cell.holders[exposure].count, cell.holders[exposure].eth);
  }
  return holders;
}

/** Each day's signed holders by dormancy in each pair of ETH and dollar bands, oldest first */
export function idleDays(rows: readonly FctAddressEthBalanceByDormancyDaily[]): IdleDay[] {
  const byDay = new Map<string, IdleDay>();
  for (const row of rows) {
    const dormancy = row.dormancy as Dormancy;
    if (!row.day_start_date || !DORMANCIES.includes(dormancy)) continue;
    const entry = byDay.get(row.day_start_date) ?? { day: row.day_start_date, cells: [] };
    const ethTier = row.eth_tier ?? CUTOFF_ETH;
    const usdTier = row.usd_tier ?? 0;
    let cell = entry.cells.find(c => c.ethTier === ethTier && c.usdTier === usdTier);
    if (!cell) {
      cell = { ethTier, usdTier, idle: emptyDormancy(), woken: emptyDormancy() };
      entry.cells.push(cell);
    }
    cell.idle[dormancy].count += row.address_count ?? 0;
    cell.idle[dormancy].eth += weiToEth(row.balance);
    cell.woken[dormancy].count += row.woken_address_count ?? 0;
    cell.woken[dormancy].eth += weiToEth(row.woken_balance);
    byDay.set(row.day_start_date, entry);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * The day's signed holders in the bands `filter` keeps, by how long since they last signed, and those that signed
 * again after a year or more, banded by what they held the day before
 */
export function idleOf(day: IdleDay, filter: HolderFilter): { idle: ByDormancy; woken: ByDormancy } {
  const idle = emptyDormancy();
  const woken = emptyDormancy();
  for (const cell of day.cells) {
    if (!filter(cell)) continue;
    for (const dormancy of DORMANCIES) {
      idle[dormancy].count += cell.idle[dormancy].count;
      idle[dormancy].eth += cell.idle[dormancy].eth;
      woken[dormancy].count += cell.woken[dormancy].count;
      woken[dormancy].eth += cell.woken[dormancy].eth;
    }
  }
  return { idle, woken };
}

/**
 * New never-signed holders and never-signed holders that signed, on each of `days`, zero on days without any. Counts
 * moves whose larger balance falls in `minEthTier`'s band or above
 */
export function flowDays(
  rows: readonly FctAddressKeyExposureSettledTransitionDaily[],
  days: readonly string[],
  minEthTier = CUTOFF_ETH
): FlowDay[] {
  const byDay = new Map<string, FlowDay>(
    days.map(day => [day, { day, newHolders: { count: 0, eth: 0 }, signedHolders: { count: 0, eth: 0 } }])
  );
  for (const row of rows) {
    const entry = row.day_start_date ? byDay.get(row.day_start_date) : undefined;
    if (!entry || (row.eth_tier ?? CUTOFF_ETH) < minEthTier) continue;
    const count = row.address_count ?? 0;
    if (row.from_key_exposure === BELOW_CUTOFF && row.to_key_exposure === 'never_signed') {
      entry.newHolders.count += count;
      entry.newHolders.eth += weiToEth(row.balance_after);
    } else if (
      row.from_key_exposure === 'never_signed' &&
      (row.to_key_exposure === 'signed' || row.to_key_exposure === BELOW_CUTOFF)
    ) {
      entry.signedHolders.count += count;
      entry.signedHolders.eth += weiToEth(row.balance_before);
    }
  }
  return [...byDay.values()];
}

/** Share of `holdings`' ETH or addresses that are never-signed, null when there are none at all */
export function neverSignedShare(holdings: ByExposure, value: 'eth' | 'count' = 'eth'): number | null {
  const total = KEY_EXPOSURES.reduce((sum, e) => sum + holdings[e][value], 0);
  return total > 0 ? holdings.never_signed[value] / total : null;
}

export interface BunkerVerdict {
  from: string;
  to: string;
  /** Share of the holders' ETH in never-signed addresses on the first and last day */
  shareFrom: number;
  shareTo: number;
  /** Whether that share rose or fell by the dead zone or more, or stayed within it */
  state: 'rising' | 'flat' | 'falling';
}

/** Decimal places of a percentage the page shows */
export const SHARE_DIGITS = 1;

/**
 * Whether the holders `filter` keep more or less of their ETH in never-signed addresses on the last day than the first,
 * by `DEAD_ZONE_POINTS` or more. A share, unlike a sum of ETH, holds when a price move carries addresses across a
 * dollar band
 */
export function bunkerVerdict(days: readonly ExposureDay[], filter: HolderFilter): BunkerVerdict | null {
  const first = days[0];
  const last = days.at(-1);
  if (!first || !last) return null;
  const shareFrom = neverSignedShare(holdersOf(first, filter));
  const shareTo = neverSignedShare(holdersOf(last, filter));
  if (shareFrom === null || shareTo === null) return null;
  const points = Number(((shareTo - shareFrom) * 100).toFixed(6));
  const state = points >= DEAD_ZONE_POINTS ? 'rising' : points <= -DEAD_ZONE_POINTS ? 'falling' : 'flat';
  return { from: first.day, to: last.day, shareFrom, shareTo, state };
}

/** ETH new never-signed holders took in per day over a run of days */
interface Rate {
  /** First day of the run */
  from: string;
  days: number;
  ethPerDay: number;
}

export interface Reactions<E> {
  /** The range's days before its first news, null when the range starts with news */
  before: Rate | null;
  /** The `reactionDays` from each piece of news in the range, or fewer where the range ends sooner */
  after: (Rate & { event: E; ratio: number | null })[];
}

const addDays = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const rate = (from: string, flows: readonly FlowDay[]): Rate => ({
  from,
  days: flows.length,
  ethPerDay: flows.reduce((sum, f) => sum + f.newHolders.eth, 0) / Math.max(1, flows.length),
});

/**
 * How fast ETH arrived in new never-signed holders in the `reactionDays` after each piece of news in the flows' range,
 * against the days before the range's first news. Empty when no news falls in the range
 */
export function reactions<E extends { day: string }>(
  flows: readonly FlowDay[],
  events: readonly E[],
  reactionDays: number
): Reactions<E> {
  const first = flows[0]?.day;
  const last = flows.at(-1)?.day;
  const inRange =
    first && last ? events.filter(e => e.day >= first && e.day <= last).sort((a, b) => a.day.localeCompare(b.day)) : [];
  const firstNews = inRange[0]?.day;
  if (!first || !firstNews) return { before: null, after: [] };
  const daysBefore = flows.filter(f => f.day < firstNews);
  const before = daysBefore.length ? rate(first, daysBefore) : null;
  return {
    before,
    after: inRange.map(event => {
      const end = addDays(event.day, reactionDays);
      const after = rate(
        event.day,
        flows.filter(f => f.day >= event.day && f.day < end)
      );
      return { ...after, event, ratio: before?.ethPerDay ? after.ethPerDay / before.ethPerDay : null };
    }),
  };
}

/**
 * Share of each band's ETH that never-signed addresses hold on the first and last day, among the holders `filter`
 * keeps; null where a band has none that day. Leaves out bands empty on both days
 */
export function bandShares(
  first: ExposureDay,
  last: ExposureDay,
  bands: 'ethTier' | 'usdTier',
  filter: HolderFilter
): { tier: number; from: number | null; to: number | null }[] {
  const tiers = bands === 'ethTier' ? ETH_TIERS : USD_TIERS;
  return tiers
    .map(tier => {
      const inBand: HolderFilter = cell => cell[bands] === tier && filter(cell);
      return {
        tier,
        from: neverSignedShare(holdersOf(first, inBand)),
        to: neverSignedShare(holdersOf(last, inBand)),
      };
    })
    .filter(band => band.from !== null || band.to !== null);
}

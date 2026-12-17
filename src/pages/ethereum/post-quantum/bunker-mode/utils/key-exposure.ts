import type {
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
 * A day's new never-signed holders, and never-signed holders that signed for the first time, counting only addresses
 * that held that state 7 straight days: the day and the 6 after it, or the 7 days before
 */
export interface FlowDay {
  day: string;
  /** Addresses under the cutoff the day before that ended it never-signed at or above it, and the ETH they hold */
  newHolders: Holding;
  /** Never-signed holders that signed and still hold the cutoff or more, and the ETH they held the day before */
  signedKept: Holding;
  /** Never-signed holders that signed and ended the day under the cutoff, and the ETH they held the day before */
  signedMovedOut: Holding;
}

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

/**
 * New never-signed holders and never-signed holders that signed for the first time, on each of `days`, zero on days
 * without any. Counts moves whose larger balance falls in `minEthTier`'s band or above. Holders that left without
 * signing, where a contract was deployed, aren't counted
 */
export function flowDays(
  rows: readonly FctAddressKeyExposureSettledTransitionDaily[],
  days: readonly string[],
  minEthTier = CUTOFF_ETH
): FlowDay[] {
  const empty = (): Holding => ({ count: 0, eth: 0 });
  const byDay = new Map<string, FlowDay>(
    days.map(day => [day, { day, newHolders: empty(), signedKept: empty(), signedMovedOut: empty() }])
  );
  const add = (holding: Holding, count: number, wei: string | undefined): void => {
    holding.count += count;
    holding.eth += weiToEth(wei);
  };
  for (const row of rows) {
    const entry = row.day_start_date ? byDay.get(row.day_start_date) : undefined;
    if (!entry || (row.eth_tier ?? CUTOFF_ETH) < minEthTier) continue;
    const count = row.address_count ?? 0;
    if (row.from_key_exposure === BELOW_CUTOFF && row.to_key_exposure === 'never_signed') {
      add(entry.newHolders, count, row.balance_after);
    } else if (row.from_key_exposure === 'never_signed' && row.first_signed) {
      if (row.to_key_exposure === 'signed') add(entry.signedKept, count, row.balance_before);
      else if (row.to_key_exposure === BELOW_CUTOFF) add(entry.signedMovedOut, count, row.balance_before);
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

const ETH_TIERS = [100_000, 10_000, 1_000, 100, 10, CUTOFF_ETH];
const USD_TIERS = [1e9, 1e8, 1e7, 1e6, 0];

/** The ETH and dollar bands a balance falls in at `price`, as the rollup draws them */
const bandsOf = (eth: number, price: number | null): Bands => ({
  ethTier: ETH_TIERS.find(tier => eth >= tier) ?? CUTOFF_ETH,
  usdTier: USD_TIERS.find(tier => eth * (price ?? 0) >= tier) ?? 0,
});

/** Smallest change, in ETH, in what an address holds never-signed over the range that counts as a large move */
export const MOVE_ETH = 10_000;

/** An address's balance in ETH and key exposure at the end of a day */
export interface AddressBalance {
  exposure: string;
  eth: number;
}

export interface Move {
  address: string;
  /** ETH the address held never-signed among the holders on the range's first and last day */
  from: number;
  to: number;
  /** Percentage points of the never-signed share the change accounts for */
  points: number;
}

/**
 * Addresses whose never-signed ETH among the holders `filter` keeps changed by `MOVE_ETH` or more between the range's
 * first and last day, largest first. Each change counts against the holders' ETH on the last day, `lastTotal`, as the
 * share would read had that address alone not moved.
 */
export function largeMoves(
  first: ReadonlyMap<string, AddressBalance>,
  last: ReadonlyMap<string, AddressBalance>,
  prices: { first: number | null; last: number | null },
  filter: HolderFilter,
  lastTotal: number
): Move[] {
  const neverSigned = (balance: AddressBalance | undefined, price: number | null): number =>
    balance?.exposure === 'never_signed' && balance.eth >= CUTOFF_ETH && filter(bandsOf(balance.eth, price))
      ? balance.eth
      : 0;
  const moves: Move[] = [];
  for (const address of new Set([...first.keys(), ...last.keys()])) {
    const from = neverSigned(first.get(address), prices.first);
    const to = neverSigned(last.get(address), prices.last);
    if (Math.abs(to - from) < MOVE_ETH || lastTotal <= 0) continue;
    moves.push({ address, from, to, points: ((to - from) / lastTotal) * 100 });
  }
  return moves.sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));
}

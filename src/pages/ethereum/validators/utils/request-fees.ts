/** What a request contract holds after a block */
export interface RequestQueue {
  /** Requests above the contract's target that its fee has not worked off yet */
  excess: number;
  /** Requests the beacon chain has not taken yet */
  waiting: number;
  /** Unix seconds of the block */
  time: number;
}

/** The request contracts by the name the API gives them, with the requests per block each one's fee is set to allow */
export const REQUEST_CONTRACTS = {
  withdrawal: { label: 'Exits', targetPerBlock: 2 },
  consolidation: { label: 'Consolidations', targetPerBlock: 1 },
} as const;

export type RequestContract = keyof typeof REQUEST_CONTRACTS;
export const CONTRACTS = Object.keys(REQUEST_CONTRACTS) as RequestContract[];
export type PerContract<T> = Record<RequestContract, T>;

export const perContract = <T>(value: (contract: RequestContract) => T): PerContract<T> => ({
  withdrawal: value('withdrawal'),
  consolidation: value('consolidation'),
});

/** EIP-7002 and EIP-7251 share it: the excess that makes a fee e times higher */
const FEE_UPDATE_FRACTION = 17;
const SECONDS_PER_BLOCK = 12;
/** ETH. A little above every ETH there is */
const MORE_THAN_SUPPLY = 130_000_000;
/** The first excess whose fee is more ETH than exists */
export const IMPOSSIBLE_EXCESS = Math.ceil(FEE_UPDATE_FRACTION * Math.log(MORE_THAN_SUPPLY * 1e18));
/** The last excess whose fee is below 0.001 ETH */
export const NORMAL_EXCESS = 587;

/** The fee in wei each request in the next block pays: `fake_exponential(1, excess, 17)` in the EIPs */
export function requestFeeWei(excess: number): bigint {
  const numerator = BigInt(excess);
  const denominator = BigInt(FEE_UPDATE_FRACTION);
  let sum = 0n;
  let term = denominator;
  for (let i = 1n; term > 0n; i++) {
    sum += term;
    term = (term * numerator) / (denominator * i);
  }
  return sum / denominator;
}

const digits = (value: number): string =>
  value.toLocaleString('en-US', {
    maximumSignificantDigits: 3,
    ...(value >= 100_000 && { notation: 'compact' }),
  });

/** The fee for an excess in the unit that keeps it short, or in words once no one could pay it */
export function formatRequestFee(excess: number): string {
  if (excess >= IMPOSSIBLE_EXCESS) return 'More ETH than exists';
  const wei = Number(requestFeeWei(excess));
  if (wei < 1e6) return `${digits(wei)} wei`;
  if (wei < 1e14) return `${digits(wei / 1e9)} gwei`;
  return `${digits(wei / 1e18)} ETH`;
}

/** Unix seconds when the fee is back below 0.001 ETH if nobody sends another request, or null when it already is */
export function normalFeeAt(contract: RequestContract, { excess, time }: RequestQueue): number | null {
  if (excess <= NORMAL_EXCESS) return null;
  const blocks = Math.ceil((excess - NORMAL_EXCESS) / REQUEST_CONTRACTS[contract].targetPerBlock);
  return time + blocks * SECONDS_PER_BLOCK;
}

/** A wait in its two largest units, such as "3h 45m". Counts hours up to two days */
export function formatWait(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  if (minutes <= 1) return '1m';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  return hours % 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : `${Math.floor(hours / 24)}d`;
}

/** A block and the excess a contract had after it */
export interface FeeBlock {
  block: number;
  /** Unix seconds */
  time: number;
  excess: number;
}

/** A contract's excess over time as the corners of a line: [unix seconds, excess], oldest first */
export type FeeLine = [time: number, excess: number][];

/**
 * The line through `blocks`, oldest first: every block that had requests, between a first and a last one that needn't
 * have any. From each block the excess falls by the contract's target per block until the next one, or 0.
 */
export function feeLine(contract: RequestContract, blocks: FeeBlock[]): FeeLine {
  const { targetPerBlock } = REQUEST_CONTRACTS[contract];
  const line: FeeLine = [];
  let previous: FeeBlock | undefined;
  for (const { block, time, excess } of blocks) {
    if (previous) {
      const count = block - previous.block;
      if (count <= 0) continue;
      const before = Math.max(0, previous.excess - targetPerBlock * count);
      const emptyAt = previous.time + ((time - previous.time) * previous.excess) / (targetPerBlock * count);
      if (before === 0 && previous.excess > 0 && emptyAt < time) line.push([emptyAt, 0]);
      if (excess > before) line.push([time, before]);
    }
    line.push([time, excess]);
    previous = { block, time, excess };
  }
  return line;
}

/** The excess at a time: 0 before the line starts, and its last value after it ends */
export function excessAt(line: FeeLine, time: number): number {
  const next = line.findIndex(([t]) => t > time);
  if (next === 0) return 0;
  const [t0, x0] = line.at(next === -1 ? -1 : next - 1) ?? [0, 0];
  const [t1, x1] = next === -1 ? [t0, x0] : line[next]!;
  return t1 === t0 ? x0 : x0 + ((x1 - x0) * (time - t0)) / (t1 - t0);
}

/** The part of a line from `from` on */
export const lineFrom = (line: FeeLine, from: number): FeeLine =>
  !line[0] || line[0][0] >= from ? line : [[from, excessAt(line, from)], ...line.filter(([time]) => time > from)];

/** Seconds between two times that the fee was over 0.001 ETH */
export function expensiveSeconds(line: FeeLine, from: number, to: number): number {
  let seconds = 0;
  line.forEach(([t0, x0], i) => {
    const [t1, x1] = line[i + 1] ?? [t0, x0];
    if (x0 <= NORMAL_EXCESS || t1 <= t0) return;
    const until = x1 >= NORMAL_EXCESS ? t1 : t0 + ((t1 - t0) * (x0 - NORMAL_EXCESS)) / (x0 - x1);
    seconds += Math.max(0, Math.min(until, to) - Math.max(t0, from));
  });
  return seconds;
}

/** A stretch of time with each contract's highest excess in it, and the seconds its fee was over 0.001 ETH */
export interface FeeBucket {
  /** Unix seconds */
  from: number;
  to: number;
  excess: PerContract<number>;
  expensive: PerContract<number>;
  /** Unix seconds of the hour or day in it with the highest excess of either contract */
  highestAt: number;
}

export const highestExcess = (bucket: FeeBucket): number =>
  Math.max(...CONTRACTS.map(contract => bucket.excess[contract]));

/**
 * Buckets joined into columns of `seconds`, oldest first, lined up with `end`, so only the first can be shorter. A
 * stretch without buckets has no column.
 */
export function joinBuckets(buckets: FeeBucket[], seconds: number, end: number): FeeBucket[] {
  const groups = new Map<number, FeeBucket[]>();
  for (const bucket of buckets) {
    const to = end - Math.floor((end - bucket.to) / seconds) * seconds;
    groups.set(to, [...(groups.get(to) ?? []), bucket]);
  }
  return [...groups].map(([to, group], i) => ({
    from: i === 0 ? group[0]!.from : to - seconds,
    to,
    excess: perContract(contract => Math.max(...group.map(bucket => bucket.excess[contract]))),
    expensive: perContract(contract => group.reduce((sum, bucket) => sum + bucket.expensive[contract], 0)),
    highestAt: group.reduce((a, b) => (highestExcess(b) > highestExcess(a) ? b : a)).highestAt,
  }));
}

/** Buckets of `size` seconds with what the contracts hold now, which the table they come from can be minutes behind */
export function withNow(buckets: FeeBucket[], size: number, queues: PerContract<RequestQueue>): FeeBucket[] {
  const time = Math.min(...CONTRACTS.map(contract => queues[contract].time));
  const last = buckets.at(-1);
  if (!last || time < last.from) return buckets;
  const from = Math.floor(time / size) * size;
  const current =
    time < last.to
      ? last
      : { from, to: from + size, excess: perContract(() => 0), expensive: perContract(() => 0), highestAt: from };
  return [
    ...buckets.slice(0, time < last.to ? -1 : undefined),
    {
      ...current,
      excess: perContract(contract => Math.max(current.excess[contract], queues[contract].excess)),
    },
  ];
}

/** When the stretch over 0.001 ETH that a line ends in began, or null when it ends below it */
export function expensiveSince(line: FeeLine): number | null {
  let since: number | null = null;
  for (const [time, excess] of line) {
    if (excess <= NORMAL_EXCESS) since = null;
    else since ??= time;
  }
  return since;
}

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

/** EIP-7002 and EIP-7251 share it: the excess that makes a fee e times higher */
const FEE_UPDATE_FRACTION = 17;
const SECONDS_PER_BLOCK = 12;
/** ETH. A little above every ETH there is */
const MORE_THAN_SUPPLY = 130_000_000;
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
  if (excess > FEE_UPDATE_FRACTION * Math.log(MORE_THAN_SUPPLY * 1e18)) return 'More ETH than exists';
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

/** A wait in its two largest units, such as "3h 45m" */
export function formatWait(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  if (minutes <= 1) return '1m';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  return hours % 24 ? `${Math.floor(hours / 24)}d ${hours % 24}h` : `${Math.floor(hours / 24)}d`;
}

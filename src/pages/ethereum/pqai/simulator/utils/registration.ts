import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';

import { draw, hash } from './random';

/** ETH an organisation stakes to count as large: 3,000 validators of 32 ETH */
const LARGE_ETH = 96_000;

/** Share of validators done, at each tenth of large organisations' ETH, at small ones and where nobody is named */
interface Speeds {
  large: readonly number[];
  small: number;
  unnamed: number;
}

/**
 * How fast stakers replaced their 0x00 withdrawal credentials once they could, with Capella on 12 April 2023: the last
 * time stakers had to send something in for each validator, then to be paid out. By days since.
 */
const CAPELLA: ReadonlyArray<Speeds & { days: number }> = [
  { days: 0, large: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], small: 0, unnamed: 0 },
  { days: 1, large: [0, 0, 0.03, 0.2, 0.27, 0.27, 0.27, 0.54, 0.78, 0.83], small: 0.2, unnamed: 0.19 },
  { days: 2, large: [0, 0.25, 0.67, 0.79, 0.94, 0.94, 0.94, 0.97, 1, 1], small: 0.36, unnamed: 0.3 },
  { days: 3, large: [0, 0.26, 0.91, 0.96, 0.96, 0.96, 1, 1, 1, 1], small: 0.4, unnamed: 0.34 },
  { days: 5, large: [0.04, 0.48, 0.99, 1, 1, 1, 1, 1, 1, 1], small: 0.49, unnamed: 0.38 },
  { days: 7, large: [0.05, 0.56, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.53, unnamed: 0.4 },
  { days: 10, large: [0.05, 0.57, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.54, unnamed: 0.42 },
  { days: 14, large: [0.06, 0.58, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.58, unnamed: 0.47 },
  { days: 21, large: [0.07, 0.64, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.6, unnamed: 0.51 },
  { days: 30, large: [0.08, 0.65, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.66, unnamed: 0.6 },
  { days: 45, large: [0.26, 0.79, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.76, unnamed: 0.62 },
  { days: 60, large: [0.56, 0.97, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.79, unnamed: 0.64 },
  { days: 90, large: [0.6, 1, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.81, unnamed: 0.68 },
  { days: 120, large: [0.64, 1, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.83, unnamed: 0.7 },
  { days: 180, large: [0.71, 1, 1, 1, 1, 1, 1, 1, 1, 1], small: 0.85, unnamed: 0.72 },
];

/** The longest time to register the past says anything about */
export const REGISTER_DAYS = CAPELLA[CAPELLA.length - 1]?.days ?? 0;

/** How far stakers were after `days`, on a line between the days it was measured on */
function speedsAfter(days: number): Speeds {
  const next = CAPELLA.findIndex(c => c.days >= days);
  const after = CAPELLA[next] ?? CAPELLA[CAPELLA.length - 1]!;
  const before = CAPELLA[Math.max(0, next - 1)] ?? after;
  const way = after.days > before.days ? Math.min(1, (days - before.days) / (after.days - before.days)) : 1;
  const between = (a: number, b: number): number => a + (b - a) * way;
  return {
    large: after.large.map((share, i) => between(before.large[i] ?? 0, share)),
    small: between(before.small, after.small),
    unnamed: between(before.unnamed, after.unnamed),
  };
}

/**
 * The share of an organisation's validators at an address that have a new key by the fork, for any run, when stakers
 * have `days` to register one. Large organisations each get as far as one did then. At small ones, nearly all of which
 * then did all their validators or none, everything registers or nothing does. Where nobody is named each address goes
 * its own way, and the ones too small to be listed go together.
 */
export function registeredByFork(
  days: number,
  ethOf: (organisation: string) => number
): (organisation: string, address: number, run: number, set: number) => number {
  const speeds = speedsAfter(days);
  const salt = hash('register');
  const seeds = new Map<string, number>();
  return (organisation, address, run, set) => {
    if (organisation === UNATTRIBUTED) return draw(address ^ salt, run, set) < speeds.unnamed ? 1 : 0;
    const seed = seeds.get(organisation) ?? hash(organisation) ^ salt;
    seeds.set(organisation, seed);
    const number = draw(seed, run, set);
    if (ethOf(organisation) >= LARGE_ETH) return speeds.large[Math.floor(number * speeds.large.length)] ?? 0;
    return number < speeds.small ? 1 : 0;
  };
}

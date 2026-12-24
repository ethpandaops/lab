import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';

import { draw, hash } from './random';

/** ETH an organisation stakes to count as large: 3,000 validators of 32 ETH */
const LARGE_ETH = 96_000;

/**
 * Share of validators done: at each large organisation that stakes for clients, at each of the other large ones, at
 * small ones and where nobody is named
 */
interface Speeds {
  clients: readonly number[];
  own: readonly number[];
  small: number;
  unnamed: number;
}

/**
 * How fast stakers replaced their 0x00 withdrawal credentials once they could, with Capella on 12 April 2023: the last
 * time stakers had to send something in for each validator, then to be paid out. By days since.
 */
const CAPELLA: ReadonlyArray<Speeds & { days: number }> = [
  { days: 0, clients: [0, 0, 0, 0], own: [0, 0, 0, 0, 0, 0, 0, 0], small: 0, unnamed: 0 },
  { days: 1, clients: [0, 0.06, 0.11, 0.18], own: [0, 0, 0, 0, 0.27, 0.63, 0.64, 0.83], small: 0.2, unnamed: 0.19 },
  { days: 2, clients: [0.01, 0.14, 0.32, 0.47], own: [0, 0, 0, 0.69, 0.87, 0.94, 1, 1], small: 0.36, unnamed: 0.3 },
  { days: 3, clients: [0.01, 0.14, 0.34, 0.49], own: [0, 0, 0, 0.96, 1, 1, 1, 1], small: 0.4, unnamed: 0.34 },
  { days: 5, clients: [0.2, 0.4, 0.51, 0.94], own: [0, 0, 0.68, 1, 1, 1, 1, 1], small: 0.49, unnamed: 0.38 },
  { days: 7, clients: [0.23, 0.43, 0.55, 1], own: [0, 0, 1, 1, 1, 1, 1, 1], small: 0.53, unnamed: 0.4 },
  { days: 10, clients: [0.25, 0.45, 0.56, 1], own: [0, 0, 1, 1, 1, 1, 1, 1], small: 0.55, unnamed: 0.41 },
  { days: 14, clients: [0.27, 0.47, 0.57, 1], own: [0, 0, 1, 1, 1, 1, 1, 1], small: 0.58, unnamed: 0.47 },
  { days: 21, clients: [0.29, 0.49, 0.7, 1], own: [0, 0, 1, 1, 1, 1, 1, 1], small: 0.6, unnamed: 0.51 },
  { days: 30, clients: [0.3, 0.52, 0.72, 1], own: [0, 0.02, 1, 1, 1, 1, 1, 1], small: 0.66, unnamed: 0.6 },
  { days: 45, clients: [0.35, 0.59, 0.72, 1], own: [0.2, 1, 1, 1, 1, 1, 1, 1], small: 0.76, unnamed: 0.62 },
  { days: 60, clients: [0.41, 0.6, 0.72, 1], own: [0.97, 1, 1, 1, 1, 1, 1, 1], small: 0.79, unnamed: 0.64 },
  { days: 90, clients: [0.43, 0.64, 0.78, 1], own: [1, 1, 1, 1, 1, 1, 1, 1], small: 0.81, unnamed: 0.68 },
  { days: 105, clients: [0.46, 0.67, 0.78, 1], own: [1, 1, 1, 1, 1, 1, 1, 1], small: 0.82, unnamed: 0.68 },
  { days: 120, clients: [0.49, 0.7, 0.78, 1], own: [1, 1, 1, 1, 1, 1, 1, 1], small: 0.83, unnamed: 0.7 },
  { days: 180, clients: [0.64, 0.72, 0.79, 1], own: [1, 1, 1, 1, 1, 1, 1, 1], small: 0.85, unnamed: 0.72 },
  { days: 365, clients: [0.82, 0.87, 0.9, 1], own: [1, 1, 1, 1, 1, 1, 1, 1], small: 0.91, unnamed: 0.86 },
  { days: 730, clients: [0.88, 0.88, 0.93, 1], own: [1, 1, 1, 1, 1, 1, 1, 1], small: 0.93, unnamed: 0.88 },
];

/** The longest time to register the past says anything about */
export const REGISTER_DAYS = CAPELLA[CAPELLA.length - 1]?.days ?? 0;

/** How far stakers were after `days`, on a line between the days it was measured on */
function speedsAfter(days: number): Speeds {
  const next = CAPELLA.findIndex(c => c.days >= days);
  const after = CAPELLA[next] ?? CAPELLA[CAPELLA.length - 1]!;
  const before = next < 0 ? after : (CAPELLA[Math.max(0, next - 1)] ?? after);
  const way = after.days > before.days ? (days - before.days) / (after.days - before.days) : 1;
  const between = (a: number, b: number): number => a + (b - a) * way;
  const each = (to: readonly number[], from: readonly number[]): number[] => to.map((v, i) => between(from[i] ?? 0, v));
  return {
    clients: each(after.clients, before.clients),
    own: each(after.own, before.own),
    small: between(before.small, after.small),
    unnamed: between(before.unnamed, after.unnamed),
  };
}

/** Whose validators register, at which address, and the chance that they merge at the fork */
export interface Registrant {
  organisation: string;
  /** Whether the organisation stakes for clients */
  forClients: boolean;
  address: number;
  mergeChance: number;
}

/**
 * The share of a registrant's validators that have a new key by the fork when they don't merge there, for any run, when
 * stakers have `days` to register one. Large organisations each get as far as one like them did then. At small ones,
 * nearly all of which then did all their validators or none, everything registers or nothing does. Where nobody is
 * named each address goes its own way, and the ones too small to be listed go together.
 *
 * Whoever merges has registered, since the fork merges nothing else. So that this doesn't make stakers faster than they
 * were then, the ones that merge are counted among the ones that did it, which leaves fewer of them among the rest.
 */
export function registeredByFork(
  days: number,
  ethOf: (organisation: string) => number
): (registrant: Registrant, run: number, set: number) => number {
  const speeds = speedsAfter(days);
  const salt = hash('register');
  const seeds = new Map<string, number>();
  return ({ organisation, forClients, address, mergeChance }, run, set) => {
    const amongRest = (share: number): number =>
      days > 0 && mergeChance < 1 ? Math.max(0, (share - mergeChance) / (1 - mergeChance)) : 0;
    if (organisation === UNATTRIBUTED) return draw(address ^ salt, run, set) < amongRest(speeds.unnamed) ? 1 : 0;
    const seed = seeds.get(organisation) ?? hash(organisation) ^ salt;
    seeds.set(organisation, seed);
    const number = draw(seed, run, set);
    if (ethOf(organisation) < LARGE_ETH) return number < amongRest(speeds.small) ? 1 : 0;
    const large = forClients ? speeds.clients : speeds.own;
    return amongRest(large[Math.floor(number * large.length)] ?? 0);
  };
}

import { MAX_EFFECTIVE_BALANCE_ETH, type Threshold } from '@/pages/ethereum/post-quantum/orbit/constants';

import { byCoreStake, crossings, daysBefore, type CoreDay, type CoreEntity } from './core';

/** Seats an entity gained or lost per day over the pace window */
export interface EntityPace {
  entity: string;
  perDay: number;
}

/**
 * Each entity on the last day with the core validators it gained or lost per day over the last `window` days, or over
 * every day given. An entity absent at the start started from none.
 */
export function seatPaces(days: CoreDay[], window?: number): EntityPace[] {
  const last = days.at(-1);
  const from = window === undefined || !last ? undefined : daysBefore(last.day, window);
  const first = from === undefined ? days[0] : (days.find(d => d.day >= from) ?? days[0]);
  if (!first || !last) return [];
  const span = (Date.parse(last.day) - Date.parse(first.day)) / 86_400_000;
  const before = new Map(first.entities.map(e => [e.entity, e.seats]));
  return last.entities.map(e => ({
    entity: e.entity,
    perDay: span > 0 ? (e.seats - (before.get(e.entity) ?? 0)) / span : 0,
  }));
}

/** The core on one projected day */
export interface ProjectedDay {
  /** Days after the last observed day */
  day: number;
  entities: CoreEntity[];
  coreEth: number;
}

/**
 * The core `day` days out if each entity keeps gaining or losing seats at its pace, with no merges and no validator
 * above today's 2,048 ETH. A growing entity adds 2,048 ETH validators until all its stake is in them, or without limit when its stake isn't known. The core keeps
 * its size: seats beyond it push out the smallest of today's validators first, never the new 2,048 ETH ones, and seats
 * a growing entity can no longer take stay with the entities that were losing them.
 */
export function projectCore(start: CoreEntity[], paces: EntityPace[], coreSize: number, day: number): ProjectedDay {
  const pace = new Map(paces.map(p => [p.entity, p.perDay]));
  const rows = start.map(e => {
    const perDay = pace.get(e.entity) ?? 0;
    const stakeSeats = e.total ? Math.floor(e.total.eth / MAX_EFFECTIVE_BALANCE_ETH) : Infinity;
    const cap = perDay > 0 ? Math.max(e.seats, stakeSeats) : e.seats;
    const seats = Math.min(cap, Math.max(0, e.seats + perDay * day));
    return {
      entity: e,
      old: Math.min(seats, e.seats),
      added: Math.max(0, seats - e.seats),
      meanEth: e.seats > 0 ? e.coreEth / e.seats : MAX_EFFECTIVE_BALANCE_ETH,
    };
  });

  let excess = rows.reduce((sum, r) => sum + r.old + r.added, 0) - coreSize;
  if (excess > 0) {
    for (const row of [...rows].sort((a, b) => a.meanEth - b.meanEth)) {
      const cut = Math.min(row.old, excess);
      row.old -= cut;
      excess -= cut;
      if (excess <= 0) break;
    }
  } else if (excess < 0) {
    const losing = rows.filter(r => r.old < r.entity.seats);
    const lost = losing.reduce((sum, r) => sum + (r.entity.seats - r.old), 0);
    const back = Math.min(lost, -excess);
    for (const row of losing) row.old += lost > 0 ? (back * (row.entity.seats - row.old)) / lost : 0;
  }

  const entities = rows
    .map(({ entity, old, added, meanEth }) => ({
      ...entity,
      seats: old + added,
      coreEth: old * meanEth + added * MAX_EFFECTIVE_BALANCE_ETH,
    }))
    .sort(byCoreStake);
  return { day, entities, coreEth: entities.reduce((sum, e) => sum + e.coreEth, 0) };
}

/** The core `day` days after `today` if each holder keeps the pace it held from `start` to `today` */
export const projectFrom = (start: CoreDay, today: CoreDay, coreSize: number, day: number): ProjectedDay =>
  projectCore(today.entities, seatPaces([start, today]), coreSize, day);

/** The first projected day one holder alone passes a share of the core */
export interface SoloPassing {
  /** Days after the last observed day */
  day: number;
  entity: string;
  /** Holders it takes to pass the share on each projected day that count changes, up to and including `day` */
  steps: Array<{ day: number; holders: number | null }>;
}

/**
 * The first day, 1 to `horizon` days after `today`, that one named holder alone passes `threshold` of the core if each
 * holder keeps the pace it held from `start` to `today`. Null when none does by then, or when one already does today.
 */
export function soloPassing(
  start: CoreDay,
  today: CoreDay,
  coreSize: number,
  threshold: Threshold,
  horizon: number
): SoloPassing | null {
  const holders = (core: { entities: CoreEntity[]; coreEth: number }): CoreEntity[] | null =>
    crossings(core.entities, core.coreEth).find(c => c.threshold.id === threshold.id)?.entities ?? null;
  let previous = holders(today)?.length ?? null;
  if (previous === 1) return null;
  const steps: SoloPassing['steps'] = [];
  for (let day = 1; day <= horizon; day++) {
    const needed = holders(projectFrom(start, today, coreSize, day));
    const count = needed?.length ?? null;
    if (count !== previous) steps.push({ day, holders: count });
    previous = count;
    const [alone] = needed ?? [];
    if (count === 1 && alone) return { day, entity: alone.entity, steps };
  }
  return null;
}

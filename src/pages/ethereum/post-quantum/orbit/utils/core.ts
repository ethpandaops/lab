import type {
  FctValidatorStakeByEntityDaily,
  FctValidatorStakeByLabelDaily,
  FctValidatorTopNByAttributionDaily,
} from '@/api/types.gen';
import { AGGREGATE_ENTITIES } from '@/pages/ethereum/entities/constants';
import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import {
  THRESHOLDS,
  type CountRole,
  type HolderView,
  type Role,
  type Threshold,
} from '@/pages/ethereum/post-quantum/orbit/constants';

const GWEI = 1e9;

/** One entity's validators in the core on a day */
export interface CoreEntity {
  /** The holder's key: its label for the role counted by, or for a split holder, `splitKey` of its two labels */
  entity: string;
  seats: number;
  coreEth: number;
  /** The holder's whole active stake, in and out of the core, where it is known */
  total: HolderTotal | null;
}

/** A holder's whole active stake */
export interface HolderTotal {
  eth: number;
  validators: number;
}

/** The core on one day, its entities largest first */
export interface CoreDay {
  day: string;
  epoch: number;
  coreEth: number;
  networkEth: number;
  /** Smallest effective balance in the core */
  minEth: number;
  entities: CoreEntity[];
}

/** A row's label for each role it names */
type Attributed = Partial<Record<Role, string>>;

const SPLIT = '>';

/** The key of a split holder: the validators of `holder` that `part` holds under the second role */
const splitKey = (holder: string, part: string): string => `${holder}${SPLIT}${part}`;

/** A holder key's label, and for a split holder, the holder it was split from */
export function parseHolder(key: string): { id: string; parent: string | null } {
  const at = key.indexOf(SPLIT);
  return at < 0 ? { id: key, parent: null } : { id: key.slice(at + 1), parent: key.slice(0, at) };
}

/** Whether a view splits a holder, counted by the view's first role, by its second */
const splits = (view: HolderView, holder: string): boolean => view.splitBy !== view.by && view.split.includes(holder);

/**
 * Who holds a row's validators: its label for the role counted by, or for a holder being split, its label under the
 * second role within that holder. Validators without a label are unattributed; a split holder keeps those without a
 * second label.
 */
export function holderOf(row: Attributed, view: HolderView): string {
  const holder = row[view.by] || UNATTRIBUTED;
  const part = row[view.splitBy] || UNATTRIBUTED;
  return splits(view, holder) && part !== UNATTRIBUTED ? splitKey(holder, part) : holder;
}

/** Whether a holder buckets unrelated validators, such as unattributed ones, rather than naming one actor */
export const isAggregate = (entity: string): boolean => AGGREGATE_ENTITIES.has(parseHolder(entity).id);

/** Largest core stake first, then most seats, then by name so ties keep one order */
export const byCoreStake = (a: CoreEntity, b: CoreEntity): number =>
  b.coreEth - a.coreEth || b.seats - a.seats || a.entity.localeCompare(b.entity);

/**
 * Days of the core, oldest first, from the top-N rows of one core size. Rows without seats are skipped, and each day's
 * totals come from its other rows. A day can hold rows from two snapshots when backfill and forward fill write it at
 * once, so only its latest epoch's rows count. Holders are counted as `view` says.
 */
export function coreDays(rows: FctValidatorTopNByAttributionDaily[], view: HolderView): CoreDay[] {
  const latest = latestEpochByDay(rows);
  const days = new Map<string, { day: CoreDay; byEntity: Map<string, CoreEntity> }>();
  for (const row of rows) {
    if (!row.validator_count || !row.day_start_date) continue;
    if ((row.epoch ?? 0) !== latest.get(row.day_start_date)) continue;
    let entry = days.get(row.day_start_date);
    if (!entry) {
      entry = {
        day: {
          day: row.day_start_date,
          epoch: row.epoch ?? 0,
          coreEth: (row.top_n_effective_balance ?? 0) / GWEI,
          networkEth: (row.network_effective_balance ?? 0) / GWEI,
          minEth: (row.min_effective_balance ?? 0) / GWEI,
          entities: [],
        },
        byEntity: new Map(),
      };
      days.set(row.day_start_date, entry);
    }
    const key = holderOf(row, view);
    const entity = entry.byEntity.get(key) ?? { entity: key, seats: 0, coreEth: 0, total: null };
    entity.seats += row.validator_count;
    entity.coreEth += (row.effective_balance ?? 0) / GWEI;
    entry.byEntity.set(key, entity);
  }
  return [...days.values()]
    .map(({ day, byEntity }) => ({ ...day, entities: [...byEntity.values()].sort(byCoreStake) }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/**
 * Holders' whole active stake: each label of the role counted by from the label table, and a split holder's parts and
 * what is left of it from the entity table's organisation and operator organisation pairs
 */
export function holderTotals(
  labels: FctValidatorStakeByLabelDaily[],
  pairs: FctValidatorStakeByEntityDaily[],
  view: HolderView
): Map<string, HolderTotal> {
  const totals = new Map<string, HolderTotal>();
  const add = (key: string, eth = 0, validators = 0): void => {
    const total = totals.get(key) ?? { eth: 0, validators: 0 };
    totals.set(key, { eth: total.eth + eth / GWEI, validators: total.validators + validators });
  };
  for (const row of labels) {
    if (row.role !== view.by || !row.label || (pairs.length > 0 && splits(view, row.label))) continue;
    add(row.label, row.active_effective_balance, row.active_validator_count);
  }
  for (const row of pairs) {
    if (splits(view, holderOf(row, { ...view, split: [] }))) {
      add(holderOf(row, view), row.active_effective_balance, row.active_validator_count);
    }
  }
  return totals;
}

/** What counting the latest day's core by one role says */
export interface RoleSummary {
  /** Share of the core's stake the role names a holder for */
  named: number;
  /** Fewest holders that pass ⅓, ½ and ⅔ of the core, or null when every named holder together falls short */
  needed: Array<number | null>;
}

/**
 * For each role, how much of the latest day's core it names and how many of its holders it takes to pass each
 * threshold, so a reader can see whether the answer depends on who they count
 */
export function roleSummaries(rows: FctValidatorTopNByAttributionDaily[]): Record<CountRole, RoleSummary> {
  const today = latestRows(rows);
  const summarize = (role: Role): RoleSummary => {
    const day = coreDays(today, { by: role, split: [], splitBy: role })[0];
    if (!day || day.coreEth <= 0) return { named: 0, needed: THRESHOLDS.map(() => null) };
    const namedEth = day.entities.filter(e => !isAggregate(e.entity)).reduce((sum, e) => sum + e.coreEth, 0);
    const needed = crossings(day.entities, day.coreEth).map(c => c.entities?.length ?? null);
    return { named: namedEth / day.coreEth, needed };
  };
  return {
    organisation: summarize('organisation'),
    operator_organisation: summarize('operator_organisation'),
  };
}

/** The latest day's rows at its latest snapshot epoch */
export function latestRows(rows: FctValidatorTopNByAttributionDaily[]): FctValidatorTopNByAttributionDaily[] {
  const latest = latestEpochByDay(rows);
  const lastDay = [...latest.keys()].sort().at(-1) ?? '';
  return rows.filter(row => row.day_start_date === lastDay && (row.epoch ?? 0) === latest.get(lastDay));
}

/** The named holders under `role` in the latest day's core, largest first */
export function largestHolders(rows: FctValidatorTopNByAttributionDaily[], role: Role): string[] {
  const day = coreDays(latestRows(rows), { by: role, split: [], splitBy: role })[0];
  return (day?.entities ?? []).filter(e => !isAggregate(e.entity)).map(e => e.entity);
}

/**
 * The largest named holders under `by` in the latest day's core that `splitBy` names two or more parts of, so
 * splitting them changes the count, largest first
 */
export function splittableHolders(
  rows: FctValidatorTopNByAttributionDaily[],
  by: Role,
  splitBy: Role,
  limit: number
): string[] {
  const holders = new Map<string, { eth: number; parts: Set<string> }>();
  for (const row of latestRows(rows)) {
    const holder = row[by] || UNATTRIBUTED;
    const part = row[splitBy] || UNATTRIBUTED;
    if (!row.validator_count || isAggregate(holder)) continue;
    const entry = holders.get(holder) ?? { eth: 0, parts: new Set<string>() };
    entry.eth += row.effective_balance ?? 0;
    if (part !== UNATTRIBUTED) entry.parts.add(part);
    holders.set(holder, entry);
  }
  return [...holders]
    .filter(([, h]) => h.parts.size > 1)
    .sort((a, b) => b[1].eth - a[1].eth)
    .slice(0, limit)
    .map(([id]) => id);
}

/** Each day's latest snapshot epoch */
function latestEpochByDay(rows: Array<{ day_start_date?: string; epoch?: number }>): Map<string, number> {
  const latest = new Map<string, number>();
  for (const row of rows) {
    if (!row.day_start_date) continue;
    latest.set(row.day_start_date, Math.max(latest.get(row.day_start_date) ?? 0, row.epoch ?? 0));
  }
  return latest;
}

/** Whether a share of the core passes a threshold: more than ⅓ or ½, or at least ⅔ */
const passes = (share: number, threshold: Threshold): boolean =>
  threshold.inclusive ? share >= threshold.share - 1e-12 : share > threshold.share + 1e-12;

/** The fewest entities that together pass a threshold, largest first */
export interface Crossing {
  threshold: Threshold;
  /** Those entities, or null when every named entity together falls short */
  entities: CoreEntity[] | null;
  /** Their combined share of the core */
  share: number;
}

/**
 * For each threshold, the fewest named entities that together pass it, taking the largest first. Unattributed
 * validators stand for many unrelated holders, so they never count towards one, but their stake stays in the total.
 */
export function crossings(entities: CoreEntity[], coreEth: number): Crossing[] {
  const named = entities.filter(e => !isAggregate(e.entity)).sort(byCoreStake);
  return THRESHOLDS.map(threshold => {
    let sum = 0;
    for (let i = 0; i < named.length; i++) {
      sum += named[i]?.coreEth ?? 0;
      if (coreEth > 0 && passes(sum / coreEth, threshold)) {
        return { threshold, entities: named.slice(0, i + 1), share: sum / coreEth };
      }
    }
    return { threshold, entities: null, share: coreEth > 0 ? sum / coreEth : 0 };
  });
}

/**
 * For each threshold, the fewest named holders whose whole stake passes it with every validator voting, as under
 * today's rules, largest first, or null when every named holder together falls short. Holders with no core seats
 * count too. Null until any holder's whole stake is known.
 */
export function currentRulesNeeded(
  totals: ReadonlyMap<string, HolderTotal>,
  networkEth: number
): Array<number | null> | null {
  if (totals.size === 0) return null;
  const stakes = [...totals].flatMap(([id, t]) => (isAggregate(id) ? [] : [t.eth])).sort((a, b) => b - a);
  return THRESHOLDS.map(threshold => {
    let sum = 0;
    for (let i = 0; i < stakes.length; i++) {
      sum += stakes[i] ?? 0;
      if (networkEth > 0 && passes(sum / networkEth, threshold)) return i + 1;
    }
    return null;
  });
}

/** An entity with its rank among named entities and the running share up to it */
export interface RankedEntity extends CoreEntity {
  /** Rank among named entities, or null for unattributed validators */
  rank: number | null;
  /** Share of the core held by this entity and every named entity above it, or null for unattributed validators */
  cumulativeShare: number | null;
  /** Thresholds the running share passes at this entity */
  crosses: Threshold[];
}

/** Entities largest first, each named one with its running share and the thresholds it takes the running share past */
export function rankEntities(entities: CoreEntity[], coreEth: number): RankedEntity[] {
  let sum = 0;
  let rank = 0;
  const passed = new Set<string>();
  return [...entities].sort(byCoreStake).map(entity => {
    if (isAggregate(entity.entity)) return { ...entity, rank: null, cumulativeShare: null, crosses: [] };
    sum += entity.coreEth;
    rank += 1;
    const share = coreEth > 0 ? sum / coreEth : 0;
    const crosses = THRESHOLDS.filter(t => !passed.has(t.id) && passes(share, t));
    for (const t of crosses) passed.add(t.id);
    return { ...entity, rank, cumulativeShare: share, crosses };
  });
}

/** The UTC day `n` days before `day` */
export const daysBefore = (day: string, n: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

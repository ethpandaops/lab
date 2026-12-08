import type { EntityMoveDay } from '@/pages/ethereum/validators/hooks/useConsolidationsByEntity';
import type { EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';

const DAY = 86_400;
/** Share of an entity's stake on 0x02 at which it counts as done */
const DONE_SHARE = 0.99;
/** Least stake moved that counts as moving: one 32 ETH validator */
const MOVING_ETH = 32;
/** Furthest finish that still counts as moving, as the projections' horizon */
const MOVING_HORIZON_DAYS = 10 * 365;

export type EntityStatus = 'done' | 'moving' | 'stalled';

export interface EntityProgress {
  stakeEth: number;
  /** Stake not on compounding credentials */
  remainingEth: number;
  compoundingShare: number;
  /** Stake its validators moved onto 0x02 over the range, by consolidating or switching credentials */
  movedEth: number;
  /** When the stake not on 0x02 would all be on it at the range's pace, in Unix seconds; null unless moving */
  doneBy: number | null;
  status: EntityStatus;
}

/**
 * Each entity's stake moved onto 0x02 on the days after `fromDay` through `toDay`, the span between those days'
 * snapshots, keyed by `keyOf` the entity so callers can sum a group's members under the group.
 */
export function movedByEntity(
  moves: EntityMoveDay[],
  fromDay: string,
  toDay: string,
  keyOf: (entity: string) => string = entity => entity
): Map<string, number> {
  const moved = new Map<string, number>();
  for (const m of moves) {
    if (m.day <= fromDay || m.day > toDay) continue;
    const key = keyOf(m.entity);
    moved.set(key, (moved.get(key) ?? 0) + m.consolidatedEth + m.switchedEth);
  }
  return moved;
}

/**
 * How far an entity got onto 0x02 over the range from `fromSeconds` to `toSeconds`, having moved `movedEth` onto it,
 * and when the rest would follow at that pace.
 */
export function entityProgress(
  e: Pick<EntityCredentials, 'byType' | 'stakeEth'>,
  movedEth: number,
  fromSeconds: number,
  toSeconds: number
): EntityProgress {
  const rangeDays = (toSeconds - fromSeconds) / DAY;
  const compoundingEth = e.byType['0x02'].stakeEth;
  const remainingEth = e.stakeEth - compoundingEth;
  const compoundingShare = e.stakeEth ? compoundingEth / e.stakeEth : 0;
  const daysLeft = movedEth >= MOVING_ETH && rangeDays > 0 ? remainingEth / (movedEth / rangeDays) : Infinity;
  const status: EntityStatus =
    compoundingShare >= DONE_SHARE ? 'done' : daysLeft <= MOVING_HORIZON_DAYS ? 'moving' : 'stalled';
  return {
    stakeEth: e.stakeEth,
    remainingEth,
    compoundingShare,
    movedEth,
    doneBy: status === 'moving' ? toSeconds + daysLeft * DAY : null,
    status,
  };
}

export interface RemainingRow extends EntityProgress {
  entity: string;
  /** The network's compounding share if this entity and every one with more stake to move had moved all of it */
  shareIfMoved: number;
}

/**
 * Named entities by the stake they hold off compounding credentials, most first, each with its progress onto 0x02
 * (`entityProgress`) given what it `moved`. Entities in `aggregates` bucket unrelated validators, so they are summed
 * apart instead of listed.
 */
export function remainingStake(
  entities: EntityCredentials[],
  moved: ReadonlyMap<string, number>,
  compoundingEth: number,
  totalEth: number,
  aggregates: ReadonlySet<string>,
  fromSeconds: number,
  toSeconds: number
): { rows: RemainingRow[]; aggregateEth: number } {
  let aggregateEth = 0;
  const named: Omit<RemainingRow, 'shareIfMoved'>[] = [];
  for (const e of entities) {
    if (aggregates.has(e.entity)) {
      aggregateEth += e.stakeEth - e.byType['0x02'].stakeEth;
      continue;
    }
    named.push({ entity: e.entity, ...entityProgress(e, moved.get(e.entity) ?? 0, fromSeconds, toSeconds) });
  }
  named.sort((a, b) => b.remainingEth - a.remainingEth);
  let compoundingIfMoved = compoundingEth;
  const rows = named.map(row => {
    compoundingIfMoved += Math.max(0, row.remainingEth);
    return { ...row, shareIfMoved: totalEth ? compoundingIfMoved / totalEth : 0 };
  });
  return { rows, aggregateEth };
}

/** How many of the rows, in order, lift the compounding share to `share`; null when all of them together fall short */
export function entitiesToReach(rows: RemainingRow[], share: number): number | null {
  const at = rows.findIndex(row => row.shareIfMoved >= share);
  return at === -1 ? null : at + 1;
}

export interface FullyCompoundingRow {
  entity: string;
  stakeEth: number;
  validators: number;
  /** Stake not on 0x02 on Electra's first day, which the entity has since moved or exited */
  offAtElectraEth: number;
  /** Whether it had stake to move at Electra, rather than starting out on 0x02 */
  cutOver: boolean;
}

/**
 * Named entities with at least 99% of their stake on compounding credentials, largest first, given each entity's
 * stake on Electra's first day as its `start`.
 */
export function fullyCompounding(
  entities: EntityCredentials[],
  aggregates: ReadonlySet<string>
): FullyCompoundingRow[] {
  return entities
    .filter(e => !aggregates.has(e.entity) && e.stakeEth > 0 && e.byType['0x02'].stakeEth / e.stakeEth >= DONE_SHARE)
    .map(e => {
      const offAtElectraEth = e.start ? e.start.stakeEth - e.start.compoundingEth : 0;
      return {
        entity: e.entity,
        stakeEth: e.stakeEth,
        validators: e.validators,
        offAtElectraEth,
        cutOver: offAtElectraEth >= MOVING_ETH,
      };
    })
    .sort((a, b) => b.stakeEth - a.stakeEth);
}

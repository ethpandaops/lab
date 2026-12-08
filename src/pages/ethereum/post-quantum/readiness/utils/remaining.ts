import type { EntityMoveDay } from '@/pages/ethereum/validators/hooks/useConsolidationsByEntity';
import type { EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';

const DAY = 86_400;
/** Share of an entity's stake on 0x02 at which it counts as fully on 0x02 */
const DONE_SHARE = 0.99;
/** Least stake that counts as having moved, or as having had to: one 32 ETH validator */
const VALIDATOR_ETH = 32;
/** Furthest finish that still counts as moving, as the projections' horizon */
const MOVING_HORIZON_DAYS = 10 * 365;

/**
 * Fully on 0x02, having held stake off it at Electra (cut over) or not (started); otherwise moving when its pace would
 * finish within ten years, or stalled
 */
export type EntityStatus = 'cut-over' | 'started' | 'moving' | 'stalled';

const isDone = (status: EntityStatus): boolean => status === 'cut-over' || status === 'started';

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
 * How far an entity got onto 0x02, given its stake on the range's last day and, as `start`, on Electra's first day,
 * having moved `movedEth` onto it from `fromSeconds` to `toSeconds`, and when the rest would follow at that pace.
 */
export function entityProgress(
  e: Pick<EntityCredentials, 'byType' | 'stakeEth' | 'start'>,
  movedEth: number,
  fromSeconds: number,
  toSeconds: number
): EntityProgress {
  const rangeDays = (toSeconds - fromSeconds) / DAY;
  const compoundingEth = e.byType['0x02'].stakeEth;
  const remainingEth = e.stakeEth - compoundingEth;
  const compoundingShare = e.stakeEth ? compoundingEth / e.stakeEth : 0;
  const offAtElectraEth = e.start ? e.start.stakeEth - e.start.compoundingEth : 0;
  const daysLeft = movedEth >= VALIDATOR_ETH && rangeDays > 0 ? remainingEth / (movedEth / rangeDays) : Infinity;
  const status: EntityStatus =
    compoundingShare >= DONE_SHARE
      ? offAtElectraEth >= VALIDATOR_ETH
        ? 'cut-over'
        : 'started'
      : daysLeft <= MOVING_HORIZON_DAYS
        ? 'moving'
        : 'stalled';
  return {
    stakeEth: e.stakeEth,
    remainingEth,
    compoundingShare,
    movedEth,
    doneBy: status === 'moving' ? toSeconds + daysLeft * DAY : null,
    status,
  };
}

export interface EntityRow extends EntityProgress {
  entity: string;
}

/**
 * Named entities with their progress onto 0x02 (`entityProgress`) given what each `moved`: those not yet on it by the
 * stake they have left, then those fully on it by stake. Entities in `aggregates` bucket unrelated validators, so their
 * stake off 0x02 is summed apart instead of listed.
 */
export function entityRows(
  entities: EntityCredentials[],
  moved: ReadonlyMap<string, number>,
  aggregates: ReadonlySet<string>,
  fromSeconds: number,
  toSeconds: number
): { rows: EntityRow[]; aggregateEth: number } {
  let aggregateEth = 0;
  const rows: EntityRow[] = [];
  for (const e of entities) {
    if (aggregates.has(e.entity)) {
      aggregateEth += e.stakeEth - e.byType['0x02'].stakeEth;
      continue;
    }
    rows.push({ entity: e.entity, ...entityProgress(e, moved.get(e.entity) ?? 0, fromSeconds, toSeconds) });
  }
  rows.sort((a, b) => {
    const done = Number(isDone(a.status)) - Number(isDone(b.status));
    if (done !== 0) return done;
    return isDone(a.status) ? b.stakeEth - a.stakeEth : b.remainingEth - a.remainingEth;
  });
  return { rows, aggregateEth };
}

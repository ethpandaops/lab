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
  /**
   * Stake that moved onto 0x02 over the range: the smaller of how far the stake off 0x02 fell and how far the stake on
   * it rose beyond its rewards, so exits, new 0x02 deposits and compounding don't count
   */
  movedEth: number;
  /** When the stake not on 0x02 would all be on it at the range's pace, in Unix seconds; null unless moving */
  doneBy: number | null;
  status: EntityStatus;
}

/**
 * How far an entity got onto 0x02 over the range from `fromSeconds` to `toSeconds`, when stake grew by `rewardRate`
 * from rewards alone, and when the rest would follow at that pace.
 */
export function entityProgress(
  e: Pick<EntityCredentials, 'byType' | 'stakeEth' | 'start'>,
  fromSeconds: number,
  toSeconds: number,
  rewardRate: number
): EntityProgress {
  const rangeDays = (toSeconds - fromSeconds) / DAY;
  const compoundingEth = e.byType['0x02'].stakeEth;
  const remainingEth = e.stakeEth - compoundingEth;
  const compoundingShare = e.stakeEth ? compoundingEth / e.stakeEth : 0;
  const startRemainingEth = e.start ? e.start.stakeEth - e.start.compoundingEth : 0;
  const startCompoundingEth = e.start?.compoundingEth ?? 0;
  const movedEth = Math.min(
    Math.max(0, startRemainingEth - remainingEth),
    Math.max(0, compoundingEth - startCompoundingEth * (1 + rewardRate))
  );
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
 * (`entityProgress`). Entities in `aggregates` bucket unrelated validators, so they are summed apart instead of listed.
 */
export function remainingStake(
  entities: EntityCredentials[],
  compoundingEth: number,
  totalEth: number,
  aggregates: ReadonlySet<string>,
  fromSeconds: number,
  toSeconds: number,
  rewardRate: number
): { rows: RemainingRow[]; aggregateEth: number } {
  let aggregateEth = 0;
  const named: Omit<RemainingRow, 'shareIfMoved'>[] = [];
  for (const e of entities) {
    if (aggregates.has(e.entity)) {
      aggregateEth += e.stakeEth - e.byType['0x02'].stakeEth;
      continue;
    }
    named.push({ entity: e.entity, ...entityProgress(e, fromSeconds, toSeconds, rewardRate) });
  }
  named.sort((a, b) => b.remainingEth - a.remainingEth);
  let moved = compoundingEth;
  const rows = named.map(row => {
    moved += Math.max(0, row.remainingEth);
    return { ...row, shareIfMoved: totalEth ? moved / totalEth : 0 };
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

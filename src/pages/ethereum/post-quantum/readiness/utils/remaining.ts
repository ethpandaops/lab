import type { EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';

const DAY = 86_400;
/** Share of an entity's stake on 0x02 at which it counts as done */
const DONE_SHARE = 0.99;
/** Least stake moved that counts as moving: one 32 ETH validator */
const MOVING_ETH = 32;
/** Furthest finish that still counts as moving, as the projections' horizon */
const MOVING_HORIZON_DAYS = 10 * 365;

export type EntityStatus = 'done' | 'moving' | 'stalled';

export interface RemainingRow {
  entity: string;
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
  /** The network's compounding share if this entity and every one with more stake to move had moved all of it */
  shareIfMoved: number;
}

/**
 * Named entities by the stake they hold off compounding credentials, most first, with how much they moved onto 0x02
 * over the range from `fromSeconds` to `toSeconds`, when stake grew by `rewardRate` from rewards alone, and when the
 * rest would follow at that pace. Entities in `aggregates` bucket unrelated
 * validators, so they are summed apart instead of listed.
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
  const rangeDays = (toSeconds - fromSeconds) / DAY;
  let aggregateEth = 0;
  const named: Omit<RemainingRow, 'shareIfMoved'>[] = [];
  for (const e of entities) {
    const remainingEth = e.stakeEth - e.byType['0x02'].stakeEth;
    if (aggregates.has(e.entity)) {
      aggregateEth += remainingEth;
      continue;
    }
    const compoundingShare = e.stakeEth ? e.byType['0x02'].stakeEth / e.stakeEth : 0;
    const startRemainingEth = e.start ? e.start.stakeEth - e.start.compoundingEth : 0;
    const startCompoundingEth = e.start?.compoundingEth ?? 0;
    const movedEth = Math.min(
      Math.max(0, startRemainingEth - remainingEth),
      Math.max(0, e.byType['0x02'].stakeEth - startCompoundingEth * (1 + rewardRate))
    );
    const daysLeft = movedEth >= MOVING_ETH && rangeDays > 0 ? remainingEth / (movedEth / rangeDays) : Infinity;
    const status: EntityStatus =
      compoundingShare >= DONE_SHARE ? 'done' : daysLeft <= MOVING_HORIZON_DAYS ? 'moving' : 'stalled';
    named.push({
      entity: e.entity,
      stakeEth: e.stakeEth,
      remainingEth,
      compoundingShare,
      movedEth,
      doneBy: status === 'moving' ? toSeconds + daysLeft * DAY : null,
      status,
    });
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

import type { EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';

export interface RemainingRow {
  entity: string;
  stakeEth: number;
  /** Stake not on compounding credentials */
  remainingEth: number;
  compoundingShare: number;
  /** Change in the entity's compounding share since the pace window's first day; null when it had no stake then */
  change: number | null;
  /** The network's compounding share if this entity and every one listed before it moved all their stake */
  shareIfMoved: number;
}

/**
 * Named entities holding stake off compounding credentials, most first, each with the network's compounding share
 * once it and those before it had moved. Entities in `aggregates` bucket unrelated validators, so they are summed
 * apart instead of listed.
 */
export function remainingStake(
  entities: EntityCredentials[],
  compoundingEth: number,
  totalEth: number,
  aggregates: ReadonlySet<string>
): { rows: RemainingRow[]; aggregateEth: number } {
  let aggregateEth = 0;
  const named: Omit<RemainingRow, 'shareIfMoved'>[] = [];
  for (const e of entities) {
    const remainingEth = e.stakeEth - e.byType['0x02'].stakeEth;
    if (aggregates.has(e.entity)) {
      aggregateEth += remainingEth;
      continue;
    }
    if (remainingEth < 1) continue;
    const compoundingShare = e.stakeEth ? e.byType['0x02'].stakeEth / e.stakeEth : 0;
    named.push({
      entity: e.entity,
      stakeEth: e.stakeEth,
      remainingEth,
      compoundingShare,
      change: e.startCompoundingShare === null ? null : compoundingShare - e.startCompoundingShare,
    });
  }
  named.sort((a, b) => b.remainingEth - a.remainingEth);
  let moved = compoundingEth;
  const rows = named.map(row => {
    moved += row.remainingEth;
    return { ...row, shareIfMoved: totalEth ? moved / totalEth : 0 };
  });
  return { rows, aggregateEth };
}

/** How many of the rows, in order, lift the compounding share to `share`; null when all of them together fall short */
export function entitiesToReach(rows: RemainingRow[], share: number): number | null {
  const at = rows.findIndex(row => row.shareIfMoved >= share);
  return at === -1 ? null : at + 1;
}

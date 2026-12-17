import type { FctBlockOrphanedForkChoiceByNode } from '@/api/types.gen';

const GWEI = 1e9;

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
};

export interface ForkChoiceContest {
  orphanedBranchSlot: number;
  orphanedBranchRoot: string;
  winningSlot: number;
  winningRoot: string;
  /** Median weights in ETH over the nodes whose client counts proposer boost, or over every node when none does */
  orphanedEth: number;
  winningEth: number;
  /** Nodes the medians cover */
  weightNodes: number;
  /** Whether the medians come from clients that count proposer boost */
  withBoost: boolean;
  /** Nodes whose head a reorg took off the losing branch onto the winner, per consensus client, most first */
  movedByClient: [string, number][];
  nodes: number;
  /** Fork choice dump time of the nodes the medians cover, for Forky (unix milliseconds) */
  forkChoiceMs: number;
}

/**
 * The fork choice contest an orphaned block lost, from each node's row for it. A block that lost at two parent blocks
 * has rows for each; the contest most nodes saw is the one shown.
 */
export function forkChoiceContest(
  rows: FctBlockOrphanedForkChoiceByNode[],
  orphanedRoot: string
): ForkChoiceContest | null {
  const byFork = new Map<string, FctBlockOrphanedForkChoiceByNode[]>();
  for (const row of rows) {
    if (row.orphaned_block_root !== orphanedRoot) continue;
    const key = row.fork_block_root ?? '';
    byFork.set(key, [...(byFork.get(key) ?? []), row]);
  }
  const contest = [...byFork.values()].sort((a, b) => b.length - a.length)[0];
  const first = contest?.[0];
  if (!contest || !first) return null;

  const boosted = contest.filter(r => r.proposer_boost_included);
  const weighted = boosted.length ? boosted : contest;
  const moved = new Map<string, number>();
  for (const row of contest) {
    if (!row.moved) continue;
    const client = row.meta_consensus_implementation || 'unknown';
    moved.set(client, (moved.get(client) ?? 0) + 1);
  }
  const dumps = weighted.map(r => r.fork_choice_date_time ?? 0);

  return {
    orphanedBranchSlot: first.orphaned_branch_slot ?? 0,
    orphanedBranchRoot: first.orphaned_branch_block_root ?? '',
    winningSlot: first.winning_slot ?? 0,
    winningRoot: first.winning_block_root ?? '',
    orphanedEth: median(weighted.map(r => r.orphaned_weight ?? 0)) / GWEI,
    winningEth: median(weighted.map(r => r.winning_weight ?? 0)) / GWEI,
    weightNodes: weighted.length,
    withBoost: boosted.length > 0,
    movedByClient: [...moved].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    nodes: contest.length,
    // DateTime64 columns arrive in microseconds
    forkChoiceMs: Math.round(median(dumps) / 1000),
  };
}

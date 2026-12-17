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
  /**
   * Median weights in ETH over the nodes whose client reports proposer boost in its weights, or over every node when
   * none does
   */
  orphanedEth: number;
  winningEth: number;
  /** Nodes the medians cover */
  weightNodes: number;
  /** Whether the medians come from clients that report proposer boost in their weights */
  withBoost: boolean;
  nodes: number;
  /** Wall clock slot of the dumps the weights come from */
  forkChoiceSlot: number;
  /** Fork choice dump time of the nodes the medians cover, for Forky (unix milliseconds) */
  forkChoiceMs: number;
  /** Every client in the contest, with its nodes and those a reorg moved onto the winner, most nodes first */
  clients: { client: string; nodes: number; moved: number }[];
}

/**
 * The fork choice contest an orphaned block lost, from each node's row for it. A block that lost at two fork blocks
 * has rows for each; the earliest fork is shown, since the chain that finally won left there.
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
  const contest = [...byFork.values()].sort(
    (a, b) => (a[0]?.fork_slot ?? 0) - (b[0]?.fork_slot ?? 0) || b.length - a.length
  )[0];
  const first = contest?.[0];
  if (!contest || !first) return null;

  const boosted = contest.filter(r => r.proposer_boost_included);
  const weighted = boosted.length ? boosted : contest;
  const clients = new Map<string, { client: string; nodes: number; moved: number }>();
  for (const row of contest) {
    const client = row.meta_consensus_implementation || 'unknown';
    const entry = clients.get(client) ?? { client, nodes: 0, moved: 0 };
    entry.nodes += 1;
    if (row.moved) entry.moved += 1;
    clients.set(client, entry);
  }
  // The lower middle dump, so the slot and link name a moment a node actually dumped
  const byDump = [...weighted].sort((a, b) => (a.fork_choice_date_time ?? 0) - (b.fork_choice_date_time ?? 0));
  const dump = byDump[Math.floor((byDump.length - 1) / 2)];

  return {
    orphanedBranchSlot: first.orphaned_branch_slot ?? 0,
    orphanedBranchRoot: first.orphaned_branch_block_root ?? '',
    winningSlot: first.winning_slot ?? 0,
    winningRoot: first.winning_block_root ?? '',
    orphanedEth: median(weighted.map(r => r.orphaned_weight ?? 0)) / GWEI,
    winningEth: median(weighted.map(r => r.winning_weight ?? 0)) / GWEI,
    weightNodes: weighted.length,
    withBoost: boosted.length > 0,
    clients: [...clients.values()].sort((a, b) => b.nodes - a.nodes || a.client.localeCompare(b.client)),
    nodes: contest.length,
    forkChoiceSlot: dump?.fork_choice_slot ?? 0,
    // DateTime64 columns arrive in microseconds
    forkChoiceMs: Math.round((dump?.fork_choice_date_time ?? 0) / 1000),
  };
}

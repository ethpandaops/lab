import type { JSX } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fctBlockOrphanedForkChoiceByNodeServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { Slot } from '@/components/Ethereum/Slot';
import { useTableBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { forkChoiceContest } from '@/pages/ethereum/slots/utils/fork-choice';

interface ForkChoiceAtReorgProps {
  /** Start of the orphaned block's slot (unix seconds) */
  slotStartDateTime: number;
  /** Root of the orphaned block */
  blockRoot: string;
}

const formatEth = (eth: number): string => `${Math.round(eth).toLocaleString()} ETH`;
const shortRoot = (root: string): string => `${root.slice(0, 10)}…${root.slice(-4)}`;

/**
 * The fork choice contest that orphaned the block: each block's vote weight as Xatu's nodes saw it, how many nodes
 * a reorg moved onto the winner, per client, and a link to the fork choice tree in Forky. Renders nothing until the
 * table covers the slot.
 */
export function ForkChoiceAtReorg({ slotStartDateTime, blockRoot }: ForkChoiceAtReorgProps): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const bounds = useTableBounds('fct_block_orphaned_fork_choice_by_node');
  const covered = !!bounds.data && slotStartDateTime >= bounds.data.min && slotStartDateTime <= bounds.data.max;
  const { data } = useQuery({
    ...fctBlockOrphanedForkChoiceByNodeServiceListOptions({
      query: { slot_start_date_time_eq: slotStartDateTime, page_size: 1_000 },
    }),
    enabled: covered && !!blockRoot,
  });

  const contest = data ? forkChoiceContest(data.fct_block_orphaned_fork_choice_by_node ?? [], blockRoot) : null;
  if (!covered || !contest) return null;

  const max = Math.max(contest.orphanedEth, contest.winningEth, 1);
  const forky = currentNetwork?.service_urls?.forky;
  const blocks = [
    {
      key: 'winner',
      label: 'Winning block',
      slot: contest.winningSlot,
      root: contest.winningRoot,
      eth: contest.winningEth,
      barClassName: 'bg-success',
    },
    {
      key: 'orphaned',
      label: contest.orphanedBranchRoot === blockRoot ? 'This block' : 'Its orphaned parent',
      slot: contest.orphanedBranchSlot,
      root: contest.orphanedBranchRoot,
      eth: contest.orphanedEth,
      barClassName: 'bg-warning',
    },
  ];

  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-warning-30 pt-3 text-sm text-foreground">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-semibold">Fork choice at this reorg</span>
        {forky && (
          <a
            href={`${forky}/?t=${contest.forkChoiceMs}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline"
          >
            Open in Forky
          </a>
        )}
      </div>
      <dl className="flex flex-col gap-2">
        {blocks.map(b => (
          <div key={b.key} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="flex flex-wrap items-baseline gap-x-2">
                <span>{b.label}</span>
                <Slot slot={b.slot} />
                <span className="font-mono text-xs text-muted" title={b.root}>
                  {shortRoot(b.root)}
                </span>
              </dt>
              <dd className="tabular-nums">{formatEth(b.eth)}</dd>
            </div>
            <div className="h-2 w-full rounded-xs bg-muted-10" aria-hidden="true">
              <div
                className={`h-2 rounded-xs ${b.barClassName}`}
                style={{ width: `${Math.max(1, (b.eth / max) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">
        {contest.withBoost
          ? `Vote weight, median of ${contest.weightNodes} ${contest.weightNodes === 1 ? 'node' : 'nodes'} whose client counts proposer boost`
          : `Vote weight, median of ${contest.weightNodes} ${contest.weightNodes === 1 ? 'node' : 'nodes'}; their clients leave proposer boost out`}
      </p>
      {contest.movedByClient.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted">{`Nodes a reorg moved onto the winner, of ${contest.nodes}`}</span>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {contest.movedByClient.map(([client, count]) => (
              <li key={client} className="flex items-center gap-1.5">
                <ClientLabel client={client} noLink />
                <span className="text-muted tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

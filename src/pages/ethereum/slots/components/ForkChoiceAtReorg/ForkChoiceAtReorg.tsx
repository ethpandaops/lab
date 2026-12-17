import type { JSX } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fctBlockOrphanedForkChoiceByNodeServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { Slot } from '@/components/Ethereum/Slot';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useTableBounds } from '@/hooks/useBounds';
import { useNetwork } from '@/hooks/useNetwork';
import { forkChoiceContest } from '@/pages/ethereum/slots/utils/fork-choice';
import { truncateAddress } from '@/utils/ethereum';

import type { ForkChoiceAtReorgProps } from './ForkChoiceAtReorg.types';

const formatEth = (eth: number): string => `${Math.round(eth).toLocaleString('en-US')} ETH`;

/**
 * The fork choice contest that orphaned the block: each block's fork choice weight as Xatu's nodes saw it, each
 * client's nodes and how many a reorg moved onto the winner, and a link to the moment in Forky. Renders nothing until
 * the table covers the slot.
 */
export function ForkChoiceAtReorg({ slotStartDateTime, blockRoot }: ForkChoiceAtReorgProps): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const bounds = useTableBounds('fct_block_orphaned_fork_choice_by_node');
  const covered = !!bounds.data && slotStartDateTime >= bounds.data.min && slotStartDateTime <= bounds.data.max;
  const { data, isLoading, error } = useQuery({
    ...fctBlockOrphanedForkChoiceByNodeServiceListOptions({
      query: { slot_start_date_time_eq: slotStartDateTime, page_size: 1_000 },
    }),
    enabled: covered && !!blockRoot,
  });

  if (!covered || !blockRoot) return null;
  const frame = (children: JSX.Element): JSX.Element => (
    <section className="mt-3 flex flex-col gap-3 border-t border-warning-30 pt-3 text-sm text-foreground">
      <h3 className="font-semibold">Fork choice at this reorg</h3>
      {children}
    </section>
  );
  if (isLoading) return frame(<LoadingContainer className="h-24 w-full rounded-xs" shimmer={false} />);
  if (error) return frame(<p className="text-muted">Unavailable</p>);
  const contest = forkChoiceContest(data?.fct_block_orphaned_fork_choice_by_node ?? [], blockRoot);
  if (!contest) return null;

  const max = Math.max(contest.orphanedEth, contest.winningEth);
  const forky = currentNetwork?.service_urls?.forky?.replace(/\/$/, '');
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
      label: contest.orphanedBranchRoot === blockRoot ? 'This block' : 'First block of its branch',
      slot: contest.orphanedBranchSlot,
      root: contest.orphanedBranchRoot,
      eth: contest.orphanedEth,
      barClassName: 'bg-warning',
    },
  ];

  return frame(
    <>
      <dl className="flex flex-col gap-2">
        {blocks.map(b => (
          <div key={b.key} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="flex items-baseline gap-2">
                <span>{b.label}</span>
                <Slot slot={b.slot} />
              </dt>
              <dd className="tabular-nums">{formatEth(b.eth)}</dd>
            </div>
            <span className="font-mono text-xs text-muted" title={b.root}>
              {truncateAddress(b.root, 10, 6)}
            </span>
            <div className="h-2 w-full rounded-xs bg-muted-10" aria-hidden="true">
              <div
                className={`h-2 rounded-xs ${b.barClassName}`}
                style={{ width: `${max > 0 ? (b.eth / max) * 100 : 0}%` }}
              />
            </div>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">
        {contest.withBoost
          ? 'Fork choice weight, the median of nodes whose client reports proposer boost in its weights'
          : 'Fork choice weight as nodes report it, which can leave out proposer boost'}
      </p>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-4">
        <dt className="text-muted">Nodes</dt>
        <dd className="tabular-nums">{contest.nodes}</dd>
        <dt className="text-muted">In the median</dt>
        <dd className="tabular-nums">{contest.weightNodes}</dd>
        <dt className="text-muted">Weights at slot</dt>
        <dd>
          <Slot slot={contest.forkChoiceSlot} />
        </dd>
        {forky && (
          <>
            <dt className="text-muted">Fork choice tree</dt>
            <dd>
              <a
                href={`${forky}/?t=${contest.forkChoiceMs}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                Open in Forky
              </a>
            </dd>
          </>
        )}
      </dl>
      <table className="w-full max-w-md text-xs">
        <thead>
          <tr className="text-left text-muted">
            <th className="pb-1 font-normal">Client</th>
            <th className="pb-1 text-right font-normal">Nodes</th>
            <th className="pb-1 text-right font-normal">Moved to winner</th>
          </tr>
        </thead>
        <tbody>
          {contest.clients.map(c => (
            <tr key={c.client}>
              <td className="py-0.5">
                <ClientLabel client={c.client} noLink />
              </td>
              <td className="py-0.5 text-right tabular-nums">{c.nodes}</td>
              <td className="py-0.5 text-right tabular-nums">{c.moved}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

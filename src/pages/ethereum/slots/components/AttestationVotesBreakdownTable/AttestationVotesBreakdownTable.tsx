import { type JSX, useMemo } from 'react';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { Table } from '@/components/Lists/Table';
import { Slot } from '@/components/Ethereum/Slot';
import type { FctBlockHead } from '@/api/types.gen';
import { formatShare } from '@/utils';
import type { AttestationVotesBreakdownTableProps, VoteGroup } from './AttestationVotesBreakdownTable.types';

/**
 * Displays a breakdown of attestation votes grouped by target block root.
 * Shows which blocks validators were voting for in this slot.
 */
export function AttestationVotesBreakdownTable({
  votes,
  currentSlot,
  votedForBlocks,
  expectedValidatorCount,
  isLoading = false,
  emptyMessage = 'No attestation data available',
}: AttestationVotesBreakdownTableProps): JSX.Element {
  // Create a map of block_root -> block data for quick lookup
  const blockDataMap = useMemo(() => {
    const map = new Map<string, FctBlockHead>();
    votedForBlocks.forEach(block => {
      if (block.block_root) {
        map.set(block.block_root, block);
      }
    });
    return map;
  }, [votedForBlocks]);

  const voteGroups = useMemo(
    (): VoteGroup[] =>
      votes
        .flatMap(({ block_root: blockRoot, vote_count: voteCount, slot }) =>
          blockRoot && voteCount
            ? [
                {
                  blockRoot,
                  voteCount,
                  slot,
                  isCurrentSlot: slot === currentSlot,
                  blockData: blockDataMap.get(blockRoot),
                },
              ]
            : []
        )
        .sort((a, b) => b.voteCount - a.voteCount),
    [votes, currentSlot, blockDataMap]
  );

  const totalVotes = voteGroups.reduce((sum, group) => sum + group.voteCount, 0);
  const offlineCount = expectedValidatorCount - totalVotes;

  // Create table data with offline row at the end
  const tableData = useMemo(() => {
    if (offlineCount <= 0) return voteGroups;

    return [
      ...voteGroups,
      {
        blockRoot: 'offline',
        voteCount: offlineCount,
        slot: undefined,
        isCurrentSlot: false,
        blockData: undefined,
      },
    ];
  }, [voteGroups, offlineCount]);

  const subtitle =
    totalVotes === 0
      ? undefined
      : expectedValidatorCount > 0
        ? `${totalVotes.toLocaleString()} of ${expectedValidatorCount.toLocaleString()} expected`
        : `${totalVotes.toLocaleString()} votes`;

  return (
    <PopoutCard
      title="Attestation Vote Breakdown"
      subtitle={subtitle}
      modalDescription="Shows which blocks validators voted for as the head of the chain."
      modalSize="full"
    >
      {isLoading ? (
        <div className="py-4 text-center text-sm text-muted">Loading attestation votes...</div>
      ) : voteGroups.length === 0 ? (
        <div className="py-4 text-center text-sm text-muted">{emptyMessage}</div>
      ) : (
        <Table
          variant="nested"
          data={tableData}
          columns={[
            {
              header: 'Slot',
              accessor: group => {
                if (group.blockRoot === 'offline') {
                  return <span className="text-danger italic">Offline</span>;
                }
                const slot = group.blockData?.slot ?? group.slot;
                return slot !== undefined ? <Slot slot={slot} /> : <span className="text-muted">Unknown</span>;
              },
              cellClassName: 'w-24',
            },
            {
              header: 'Distance',
              accessor: group => {
                if (group.blockRoot === 'offline') {
                  return <span className="text-muted">-</span>;
                }
                const slot = group.blockData?.slot ?? group.slot;
                if (slot === undefined) return <span className="text-muted">-</span>;
                const distance = currentSlot - slot;
                return (
                  <span
                    className={
                      distance === 0 ? 'font-semibold text-success' : distance === 1 ? 'text-warning' : 'text-danger'
                    }
                  >
                    {distance === 0 ? 'Current' : `${distance}`}
                  </span>
                );
              },
              cellClassName: 'w-32',
            },
            {
              header: 'Block Root',
              accessor: group => {
                if (group.blockRoot === 'offline') {
                  return <span className="text-muted italic">No vote</span>;
                }
                return (
                  <span className="text-xs">
                    {group.blockRoot.slice(0, 10)}...{group.blockRoot.slice(-8)}
                  </span>
                );
              },
              headerClassName: 'hidden sm:table-cell',
              cellClassName: 'hidden text-foreground sm:table-cell',
            },
            {
              header: 'Proposer',
              accessor: group => {
                if (group.blockRoot === 'offline') {
                  return <span className="text-muted">-</span>;
                }
                const proposerIndex = group.blockData?.proposer_index;
                return proposerIndex !== undefined ? (
                  <span className="text-muted">Validator {proposerIndex}</span>
                ) : (
                  <span className="text-muted">Unknown</span>
                );
              },
              headerClassName: 'hidden sm:table-cell',
              cellClassName: 'hidden w-32 sm:table-cell',
            },
            {
              header: 'Votes',
              accessor: group => <span className="font-semibold">{group.voteCount.toLocaleString()}</span>,
              cellClassName: 'w-24 text-right',
              headerClassName: 'text-right',
            },
            // The expected count comes from a table that starts later than the votes
            ...(expectedValidatorCount > 0
              ? [
                  {
                    header: '% of Total',
                    accessor: (group: VoteGroup) => (
                      <span className="text-muted">{formatShare(group.voteCount / expectedValidatorCount)}</span>
                    ),
                    cellClassName: 'w-24 text-right',
                    headerClassName: 'text-right',
                  },
                ]
              : []),
          ]}
          getRowKey={group => group.blockRoot}
        />
      )}
    </PopoutCard>
  );
}

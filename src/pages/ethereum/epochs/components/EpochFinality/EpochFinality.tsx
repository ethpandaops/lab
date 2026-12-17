import type { JSX } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  fctFinalizedCheckpointAgreementServiceListOptions,
  intFinalizedCheckpointByNodeServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type { IntFinalizedCheckpointByNode } from '@/api/types.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge } from '@/components/Elements/Badge';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useTableBounds } from '@/hooks/useBounds';

const shortRoot = (root: string): string => `${root.slice(0, 10)}…${root.slice(-6)}`;

/** Consensus clients by how many nodes reported the epoch, most first */
function clientCounts(byImplementation: Record<string, number> | undefined): [string, number][] {
  return Object.entries(byImplementation ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/**
 * Whether Xatu's nodes saw the epoch finalized and agree on its checkpoint root, with the nodes per consensus client.
 * When nodes reported different roots, lists every node's first root, grouped by client. Renders nothing for an epoch
 * the finality tables don't cover.
 */
export function EpochFinality({ epochStartDateTime }: { epochStartDateTime: number }): JSX.Element | null {
  const bounds = useTableBounds('fct_finalized_checkpoint_agreement');
  const covered = !!bounds.data && epochStartDateTime >= bounds.data.min;
  const agreement = useQuery({
    ...fctFinalizedCheckpointAgreementServiceListOptions({
      query: { epoch_start_date_time_eq: epochStartDateTime },
    }),
    enabled: covered,
  });
  const row = agreement.data?.fct_finalized_checkpoint_agreement?.[0];
  const disputed = (row?.block_root_count ?? 0) > 1;
  const nodes = useQuery({
    ...intFinalizedCheckpointByNodeServiceListOptions({
      query: { epoch_start_date_time_eq: epochStartDateTime, order_by: 'meta_client_name', page_size: 1_000 },
    }),
    enabled: covered && disputed,
  });

  if (!covered) return null;
  if (agreement.isLoading) return <LoadingContainer className="h-28 w-full rounded-sm" shimmer={false} />;
  if (agreement.error) return null;
  if (!row) {
    if (epochStartDateTime <= (bounds.data?.max ?? 0)) return null;
    return (
      <Card title="Finality" actions={<Badge color="gray">Not finalized yet</Badge>}>
        <span className="sr-only">No node has reported this epoch finalized yet</span>
      </Card>
    );
  }

  const nodeCount = row.node_count ?? 0;
  const onRoot = row.block_root_node_count ?? 0;
  // Nodes off the most common root, or whose root changed, come first
  const odd = (n: IntFinalizedCheckpointByNode): number =>
    n.block_root !== row.block_root || (n.reported_block_root_count ?? 0) > 1 ? 0 : 1;
  const nodeRows = [...(nodes.data?.int_finalized_checkpoint_by_node ?? [])].sort(
    (a, b) =>
      odd(a) - odd(b) ||
      (a.meta_consensus_implementation ?? '').localeCompare(b.meta_consensus_implementation ?? '') ||
      (a.meta_client_name ?? '').localeCompare(b.meta_client_name ?? '')
  );
  const columns: DataTableColumn<IntFinalizedCheckpointByNode>[] = [
    {
      id: 'client',
      header: 'Client',
      cell: ({ row: r }) => <ClientLabel client={r.original.meta_consensus_implementation ?? 'unknown'} noLink />,
    },
    {
      id: 'node',
      header: 'Node',
      accessorKey: 'meta_client_name',
      meta: { cellClassName: 'text-foreground', columnClassName: 'hidden sm:table-cell' },
    },
    {
      id: 'root',
      header: 'Root',
      cell: ({ row: r }) => {
        const root = r.original.block_root ?? '';
        return (
          <span
            className={root === row.block_root ? 'font-mono text-foreground' : 'font-mono text-warning'}
            title={root}
          >
            {shortRoot(root)}
          </span>
        );
      },
    },
    {
      id: 'changed',
      header: 'Changed',
      cell: ({ row: r }) =>
        (r.original.reported_block_root_count ?? 0) > 1 ? (
          <Badge color="orange" size="small">
            {`${r.original.reported_block_root_count} roots`}
          </Badge>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
  ];

  return (
    <Card
      title="Finality"
      actions={
        disputed ? (
          <Badge color="orange" dot>
            Roots differ
          </Badge>
        ) : (
          <Badge color="green" dot>
            Finalized
          </Badge>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-foreground">
          {disputed
            ? `${onRoot.toLocaleString()} of ${nodeCount.toLocaleString()} Xatu nodes report the most common root`
            : `${nodeCount.toLocaleString()} Xatu nodes agree on one root`}
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Nodes per consensus client">
          {clientCounts(row.node_count_by_implementation).map(([client, count]) => (
            <li key={client} className="flex items-center gap-1.5">
              <ClientLabel client={client} noLink />
              <span className="text-sm text-muted tabular-nums">{count}</span>
            </li>
          ))}
        </ul>
        {disputed && (
          <DataTable
            data={nodeRows}
            columns={columns.map(c => ({ ...c, enableSorting: false }))}
            isLoading={nodes.isLoading}
            pageSize={25}
            hideGlobalFilter
            hideColumnVisibility
            getRowId={n => n.meta_client_name ?? ''}
            emptyMessage={nodes.error ? 'Could not load the nodes' : 'No node reports for this epoch'}
          />
        )}
      </div>
    </Card>
  );
}

import { useState, type JSX } from 'react';
import { useQuery } from '@tanstack/react-query';

import {
  fctFinalizedCheckpointAgreementServiceListOptions,
  intFinalizedCheckpointByNodeServiceListOptions,
} from '@/api/@tanstack/react-query.gen';
import type { IntFinalizedCheckpointByNode } from '@/api/types.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge } from '@/components/Elements/Badge';
import { CopyToClipboard } from '@/components/Elements/CopyToClipboard';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { useTableBounds } from '@/hooks/useBounds';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';

import type { EpochFinalityProps } from './EpochFinality.types';
import { EpochFinalitySkeleton } from './EpochFinalitySkeleton';

const shortRoot = (root: string): string => `${root.slice(0, 10)}…${root.slice(-6)}`;

/**
 * Whether Xatu's nodes saw the epoch finalized and agree on its checkpoint root, with the nodes per consensus client.
 * When nodes reported different roots, or a node's own root changed, lists every node's first root, those off the
 * most common root or whose root changed first. Renders nothing for an epoch the finality tables have no row for.
 */
export function EpochFinality({ epochStartDateTime }: EpochFinalityProps): JSX.Element | null {
  const [shown, setShown] = useState<'differing' | 'all'>('differing');
  const bounds = useTableBounds('fct_finalized_checkpoint_agreement');
  // An epoch past the tables' processed range has no row yet; reading it would cache an empty answer
  const covered = !!bounds.data && epochStartDateTime >= bounds.data.min && epochStartDateTime <= bounds.data.max;
  const agreement = useQuery({
    ...fctFinalizedCheckpointAgreementServiceListOptions({
      query: { epoch_start_date_time_eq: epochStartDateTime },
    }),
    enabled: covered,
    retry: GLAMSTERDAM_RETRY,
  });
  const nodes = useQuery({
    ...intFinalizedCheckpointByNodeServiceListOptions({
      query: { epoch_start_date_time_eq: epochStartDateTime, order_by: 'meta_client_name', page_size: 1_000 },
    }),
    enabled: covered,
    retry: GLAMSTERDAM_RETRY,
  });

  if (!covered) return null;
  if (agreement.isLoading || nodes.isLoading) return <EpochFinalitySkeleton />;
  const row = agreement.data?.fct_finalized_checkpoint_agreement?.[0];
  if (agreement.error) {
    return (
      <Card title="Finality">
        <p className="text-sm text-muted">Unavailable</p>
      </Card>
    );
  }
  if (!row) return null;

  const nodeRows = nodes.data?.int_finalized_checkpoint_by_node ?? [];
  const differs = (n: IntFinalizedCheckpointByNode): boolean => n.block_root !== row.block_root;
  const changed = (n: IntFinalizedCheckpointByNode): boolean => (n.reported_block_root_count ?? 0) > 1;
  const disputed = (row.block_root_count ?? 0) > 1;
  const anyChanged = nodeRows.some(changed);
  const nodeCount = row.node_count ?? 0;
  const onRoot = row.block_root_node_count ?? 0;
  const perRoot = [
    ...nodeRows.reduce(
      (m, n) => m.set(n.block_root ?? '', (m.get(n.block_root ?? '') ?? 0) + 1),
      new Map<string, number>()
    ),
  ]
    .map(([, count]) => count)
    .sort((a, b) => b - a);
  // The most common root ties when another root has as many nodes; without node rows only a two-way split is knowable
  const tied =
    disputed &&
    (perRoot.length > 1 ? perRoot[0] === perRoot[1] : (row.block_root_count ?? 0) === 2 && onRoot * 2 === nodeCount);
  const changedCount = nodeRows.filter(changed).length;
  const odd = nodeRows.filter(n => differs(n) || changed(n));
  const sorted = [...(shown === 'all' ? nodeRows : odd)].sort(
    (a, b) =>
      Number(differs(b) || changed(b)) - Number(differs(a) || changed(a)) ||
      (a.meta_consensus_implementation ?? '').localeCompare(b.meta_consensus_implementation ?? '') ||
      (a.meta_client_name ?? '').localeCompare(b.meta_client_name ?? '')
  );

  const columns: DataTableColumn<IntFinalizedCheckpointByNode>[] = [
    {
      id: 'node',
      header: 'Node',
      cell: ({ row: r }) => (
        <span className="flex items-center gap-2">
          <ClientLogo client={r.original.meta_consensus_implementation ?? 'unknown'} size={16} noLink />
          <span className="text-foreground" title={r.original.meta_client_name}>
            <span className="md:hidden">{r.original.meta_client_name?.split('/').at(-1)}</span>
            <span className="max-md:hidden">{r.original.meta_client_name}</span>
          </span>
        </span>
      ),
    },
    {
      id: 'client',
      header: 'Client',
      cell: ({ row: r }) => (
        <ClientLabel
          client={r.original.meta_consensus_implementation ?? 'unknown'}
          version={r.original.meta_consensus_version || undefined}
          noLink
        />
      ),
      meta: { columnClassName: 'hidden md:table-cell' },
    },
    {
      id: 'root',
      header: 'First root',
      cell: ({ row: r }) => {
        const root = r.original.block_root ?? '';
        return (
          <span className="flex flex-col items-start gap-1 md:flex-row md:items-center md:gap-2">
            <span className="font-mono text-foreground" title={root}>
              {shortRoot(root)}
            </span>
            {differs(r.original) && (
              <Badge color="orange" size="small">
                Differs
              </Badge>
            )}
            {changed(r.original) && (
              <Badge color="orange" size="small">
                {`Changed, ${r.original.reported_block_root_count} roots`}
              </Badge>
            )}
          </span>
        );
      },
    },
  ];

  return (
    <Card
      title="Finality"
      actions={
        disputed || anyChanged ? (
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
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-auto-1fr">
          <dt className="text-muted">Xatu nodes</dt>
          <dd className="text-foreground">
            {disputed
              ? `${onRoot.toLocaleString()} of ${nodeCount.toLocaleString()} on the root below${tied ? ', tied' : ''}`
              : anyChanged
                ? `${nodeCount.toLocaleString()} first reported one root`
                : `${nodeCount.toLocaleString()} agree on one root`}
          </dd>
          {anyChanged && (
            <>
              <dt className="text-muted">Changed root later</dt>
              <dd className="text-foreground">
                {`${changedCount.toLocaleString()} ${changedCount === 1 ? 'node' : 'nodes'}`}
              </dd>
            </>
          )}
          <dt className="text-muted">Root</dt>
          <dd className="flex min-w-0 items-center gap-2">
            <span className="truncate font-mono text-foreground">{row.block_root}</span>
            <CopyToClipboard content={row.block_root ?? ''} />
          </dd>
        </dl>
        <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Nodes per consensus client">
          {Object.entries(row.node_count_by_implementation ?? {})
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .map(([client, count]) => (
              <li key={client} className="flex items-center gap-1.5">
                <ClientLabel client={client} noLink />
                <span className="text-sm text-muted tabular-nums">{count}</span>
              </li>
            ))}
        </ul>
        {(disputed || anyChanged) && (
          <SegmentedControl
            options={[
              { value: 'differing', label: `Differing ${odd.length.toLocaleString()}` },
              { value: 'all', label: `All ${nodeRows.length.toLocaleString()}` },
            ]}
            value={shown}
            onChange={setShown}
            ariaLabel="Nodes shown"
            className="self-start"
          />
        )}
        {(disputed || anyChanged) && (
          <DataTable
            data={sorted}
            columns={columns.map(c => ({ ...c, enableSorting: false }))}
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

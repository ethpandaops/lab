import { useMemo, useState, type JSX } from 'react';
import { useNavigate } from '@tanstack/react-router';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Entity } from '@/components/Ethereum/Entity';
import { entityLabel } from '@/pages/ethereum/clients/utils/client-share';
import { TableCard, TableSearch } from '@/pages/ethereum/validators/components';
import { formatCompact } from '@/pages/ethereum/validators/utils/overview';
import type { RemainingRow } from '@/pages/ethereum/post-quantum/readiness/utils/remaining';

export interface RemainingStakeTableProps {
  rows: RemainingRow[];
  /** Pace window, e.g. "Nov 7 '26 to Dec 7 '26" */
  window: string;
}

const DASH = <span className="text-muted">-</span>;
const percent = (fraction: number): string => `${(fraction * 100).toFixed(1)}%`;

/**
 * Named entities by the stake they still hold off compounding credentials, with how their own share moved and the
 * network's share once they and every entity above them had moved. Rows keep their rank while searched.
 */
export function RemainingStakeTable({ rows, window }: RemainingStakeTableProps): JSX.Element {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();

  const ranked = useMemo(
    () =>
      rows
        .map((row, i) => ({ ...row, rank: i + 1 }))
        .filter(row => entityLabel(row.entity).toLowerCase().includes(query)),
    [rows, query]
  );

  const columns: DataTableColumn<(typeof ranked)[number]>[] = [
    {
      id: 'rank',
      header: '#',
      accessorKey: 'rank',
      meta: { cellClassName: 'tabular-nums text-muted', columnClassName: 'hidden sm:table-cell' },
    },
    {
      id: 'entity',
      header: 'Entity',
      accessorKey: 'entity',
      cell: ({ row }) => <Entity entity={row.original.entity} label={entityLabel(row.original.entity)} />,
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'remaining',
      header: 'Not on 0x02',
      accessorKey: 'remainingEth',
      cell: ({ row }) => `${formatCompact(row.original.remainingEth)} ETH`,
      sortDescFirst: true,
      meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
    },
    {
      id: 'stake',
      header: 'Stake',
      accessorKey: 'stakeEth',
      cell: ({ row }) => `${formatCompact(row.original.stakeEth)} ETH`,
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums whitespace-nowrap', columnClassName: 'hidden md:table-cell' },
    },
    {
      id: 'compounding',
      header: 'On 0x02',
      accessorKey: 'compoundingShare',
      cell: ({ row }) => percent(row.original.compoundingShare),
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'change',
      header: 'Change',
      accessorFn: row => row.change ?? undefined,
      sortUndefined: 'last',
      sortDescFirst: true,
      cell: ({ row }) => {
        const { change } = row.original;
        if (change === null || Math.abs(change) < 0.0005) return DASH;
        const points = change * 100;
        return (
          <span className={points > 0 ? 'text-success' : 'text-danger'}>
            {`${points > 0 ? '+' : ''}${points.toFixed(1)} pp`}
          </span>
        );
      },
      meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
    },
    {
      id: 'if-moved',
      header: 'Network if moved',
      accessorKey: 'shareIfMoved',
      cell: ({ row }) => percent(row.original.shareIfMoved),
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
  ];

  return (
    <TableCard
      title="Largest holders not on 0x02"
      filters={<TableSearch value={search} onChange={setSearch} placeholder="Search entities" />}
      footer={
        <p className="text-xs/5 text-muted">
          Change in each entity&apos;s own share on 0x02 covers {window}. Network if moved is the network&apos;s share
          of stake on 0x02 once this entity and every one ranked above it had moved all their stake.
        </p>
      }
    >
      <DataTable
        data={ranked}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.entity}
        onRowClick={row => navigate({ to: '/ethereum/entities/$entity', params: { entity: row.entity } })}
        emptyMessage="No entities match this search"
      />
    </TableCard>
  );
}

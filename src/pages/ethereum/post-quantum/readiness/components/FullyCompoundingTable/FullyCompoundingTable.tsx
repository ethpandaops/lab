import { useMemo, useState, type JSX } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { CheckBadgeIcon } from '@heroicons/react/20/solid';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge } from '@/components/Elements/Badge';
import { Entity } from '@/components/Ethereum/Entity';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { entityLabel } from '@/pages/ethereum/clients/utils/client-share';
import { TableCard, TableSearch } from '@/pages/ethereum/validators/components';
import { formatCompact } from '@/pages/ethereum/validators/utils/overview';
import type { FullyCompoundingRow } from '@/pages/ethereum/post-quantum/readiness/utils/remaining';

type Origin = 'all' | 'cut-over' | 'started';

export interface FullyCompoundingTableProps {
  rows: FullyCompoundingRow[];
}

const DASH = <span className="text-muted">-</span>;

/**
 * Named entities with all their stake on compounding credentials, filterable by whether they moved stake across since
 * Electra or started out on 0x02.
 */
export function FullyCompoundingTable({ rows }: FullyCompoundingTableProps): JSX.Element {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [origin, setOrigin] = useState<Origin>('all');
  const query = search.trim().toLowerCase();

  const counts = useMemo(
    () => ({
      'cut-over': rows.filter(r => r.cutOver).length,
      started: rows.filter(r => !r.cutOver).length,
      all: rows.length,
    }),
    [rows]
  );
  const shown = useMemo(
    () =>
      rows.filter(
        r =>
          (origin === 'all' || r.cutOver === (origin === 'cut-over')) &&
          entityLabel(r.entity).toLowerCase().includes(query)
      ),
    [rows, origin, query]
  );

  const columns: DataTableColumn<FullyCompoundingRow>[] = [
    {
      id: 'entity',
      header: 'Entity',
      accessorKey: 'entity',
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5">
          <CheckBadgeIcon className="size-4 shrink-0 text-success" aria-hidden />
          <Entity entity={row.original.entity} label={entityLabel(row.original.entity)} tab="compounding" />
        </span>
      ),
      meta: { cellClassName: 'text-foreground whitespace-nowrap' },
    },
    {
      id: 'stake',
      header: 'Stake',
      accessorKey: 'stakeEth',
      cell: ({ row }) => `${formatCompact(row.original.stakeEth)} ETH`,
      sortDescFirst: true,
      meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
    },
    {
      id: 'validators',
      header: 'Validators',
      accessorKey: 'validators',
      cell: ({ row }) => row.original.validators.toLocaleString(),
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'average',
      header: 'Average balance',
      accessorFn: row => (row.validators ? row.stakeEth / row.validators : 0),
      cell: ({ getValue }) => `${formatCompact(getValue() as number)} ETH`,
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums whitespace-nowrap', columnClassName: 'hidden sm:table-cell' },
    },
    {
      id: 'origin',
      header: 'Since Electra',
      accessorFn: row => (row.cutOver ? 1 : 0),
      cell: ({ row }) =>
        row.original.cutOver ? (
          <Badge color="green" size="small">
            Cut over
          </Badge>
        ) : (
          <Badge color="gray" size="small">
            Started on 0x02
          </Badge>
        ),
    },
    {
      id: 'off-at-electra',
      header: 'Off 0x02 at Electra',
      accessorKey: 'offAtElectraEth',
      cell: ({ row }) => (row.original.cutOver ? `${formatCompact(row.original.offAtElectraEth)} ETH` : DASH),
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
    },
  ];

  return (
    <TableCard
      title="Entities fully on 0x02"
      filters={
        <>
          <TableSearch value={search} onChange={setSearch} placeholder="Search entities" />
          <SegmentedControl
            options={[
              { value: 'all', label: `All ${counts.all.toLocaleString()}` },
              { value: 'cut-over', label: `Cut over ${counts['cut-over'].toLocaleString()}` },
              { value: 'started', label: `Started on 0x02 ${counts.started.toLocaleString()}` },
            ]}
            value={origin}
            onChange={setOrigin}
            ariaLabel="How the entity got to 0x02"
          />
        </>
      }
      footer={
        <p className="text-xs/5 text-muted">
          At least 99% of the entity&apos;s stake on 0x02 on the latest day. Cut over means it held stake off 0x02 on
          Electra&apos;s first day and has since moved or exited all of it.
        </p>
      }
    >
      <DataTable
        data={shown}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.entity}
        onRowClick={row =>
          navigate({
            to: '/ethereum/entities/$entity',
            params: { entity: row.entity },
            search: { tab: 'compounding' },
          })
        }
        emptyMessage="No entities match"
      />
    </TableCard>
  );
}

import { useMemo, useState, type JSX } from 'react';
import { useNavigate } from '@tanstack/react-router';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { Entity } from '@/components/Ethereum/Entity';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { entityLabel } from '@/pages/ethereum/clients/utils/client-share';
import { ShareBar } from '@/pages/ethereum/clients/components/ShareBar';
import { TableCard, TableSearch } from '@/pages/ethereum/validators/components';
import { formatCompact } from '@/pages/ethereum/validators/utils/overview';
import type { EntityRow, EntityStatus } from '@/pages/ethereum/post-quantum/readiness/utils/remaining';
import { getDataVizColors } from '@/utils';

type StatusFilter = 'all' | EntityStatus;

/** Each status in the order the filter and a sort by status list them */
const STATUS: Record<EntityStatus, { label: string; color: BadgeColor; order: number }> = {
  stalled: { label: 'Stalled', color: 'orange', order: 0 },
  moving: { label: 'Moving', color: 'blue', order: 1 },
  'cut-over': { label: 'Cut over', color: 'green', order: 2 },
  started: { label: 'Started on 0x02', color: 'gray', order: 3 },
};
const STATUSES = (Object.keys(STATUS) as EntityStatus[]).sort((a, b) => STATUS[a].order - STATUS[b].order);

export interface EntityProgressTableProps {
  rows: EntityRow[];
  /** The range as column headers name it, e.g. "30d" or "since Electra" */
  range: string;
  /** The range's pace as column headers name it, e.g. "30d pace" or "pace since Electra" */
  pace: string;
  /** A group's name, such as "Lido", when the rows are its operators rather than the network's entities */
  operatorsOf?: string;
  /** Stake off 0x02 held by validators no row covers, such as solo stakers', in ETH */
  unlistedEth?: number;
}

const DASH = <span className="text-muted">-</span>;
const percent = (fraction: number): string => `${(fraction * 100).toFixed(1)}%`;
const formatDate = (seconds: number): string =>
  new Date(seconds * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Named entities, or a group's operators, with how far each has moved onto compounding credentials, filterable by
 * status: stalled, moving, cut over to 0x02 or started on it.
 */
export function EntityProgressTable({
  rows,
  range,
  pace,
  operatorsOf,
  unlistedEth,
}: EntityProgressTableProps): JSX.Element {
  const navigate = useNavigate();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const query = search.trim().toLowerCase();
  const noun = operatorsOf ? 'operator' : 'entity';

  const counts = useMemo(() => {
    const byStatus: Record<StatusFilter, number> = {
      all: rows.length,
      stalled: 0,
      moving: 0,
      'cut-over': 0,
      started: 0,
    };
    for (const row of rows) byStatus[row.status] += 1;
    return byStatus;
  }, [rows]);
  const shown = useMemo(
    () =>
      rows.filter(
        row => (status === 'all' || row.status === status) && entityLabel(row.entity).toLowerCase().includes(query)
      ),
    [rows, status, query]
  );

  const columns: DataTableColumn<EntityRow>[] = [
    {
      id: 'entity',
      header: operatorsOf ? 'Operator' : 'Entity',
      accessorKey: 'entity',
      cell: ({ row }) => (
        <Entity entity={row.original.entity} label={entityLabel(row.original.entity)} tab="compounding" />
      ),
      meta: { cellClassName: 'text-foreground whitespace-nowrap' },
    },
    {
      id: 'status',
      header: 'Status',
      accessorFn: row => STATUS[row.status].order,
      cell: ({ row }) => (
        <Badge color={STATUS[row.original.status].color} size="small">
          {STATUS[row.original.status].label}
        </Badge>
      ),
    },
    ...(operatorsOf
      ? []
      : [
          {
            id: 'stake',
            header: 'Stake',
            accessorKey: 'stakeEth',
            cell: ({ row }) => `${formatCompact(row.original.stakeEth)} ETH`,
            sortDescFirst: true,
            meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
          } satisfies DataTableColumn<EntityRow>,
          {
            id: 'compounding',
            header: 'On 0x02',
            accessorKey: 'compoundingShare',
            cell: ({ row }) => (
              <span className="flex items-center gap-2">
                <span className="w-20">
                  <ShareBar share={row.original.compoundingShare * 100} color={palette[1] ?? 'currentColor'} />
                </span>
                <span className="w-12 text-right tabular-nums">{percent(row.original.compoundingShare)}</span>
              </span>
            ),
            sortDescFirst: true,
          } satisfies DataTableColumn<EntityRow>,
        ]),
    {
      id: 'remaining',
      header: 'Not on 0x02',
      accessorKey: 'remainingEth',
      cell: ({ row }) => (row.original.remainingEth < 1 ? DASH : `${formatCompact(row.original.remainingEth)} ETH`),
      sortDescFirst: true,
      meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
    },
    {
      id: 'moved',
      header: `Moved, ${range}`,
      accessorKey: 'movedEth',
      cell: ({ row }) => (row.original.movedEth < 1 ? DASH : `${formatCompact(row.original.movedEth)} ETH`),
      sortDescFirst: true,
      meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
    },
    {
      id: 'done-by',
      header: `Done by, ${pace}`,
      accessorFn: row => row.doneBy ?? undefined,
      sortUndefined: 'last',
      cell: ({ row }) => (row.original.doneBy === null ? DASH : formatDate(row.original.doneBy)),
      meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
    },
  ];

  return (
    <TableCard
      title={operatorsOf ? `${operatorsOf} operators` : 'Entities'}
      filters={
        <>
          <TableSearch
            value={search}
            onChange={setSearch}
            placeholder={`Search ${noun === 'entity' ? 'entities' : 'operators'}`}
          />
          <SegmentedControl
            options={(['all', ...STATUSES] as const).map(value => ({
              value,
              label: `${value === 'all' ? 'All' : STATUS[value].label} ${counts[value].toLocaleString()}`,
              disabled: value !== 'all' && counts[value] === 0,
            }))}
            value={status}
            onChange={setStatus}
            ariaLabel="Status"
          />
        </>
      }
      footer={
        <p className="text-xs/5 text-muted">
          Moved counts consolidations and credential switches from the {noun}&apos;s validators, not new deposits.
          {unlistedEth !== undefined &&
            ` Solo stakers and unlabelled validators, with ${formatCompact(unlistedEth)} ETH off 0x02, aren't listed.`}
        </p>
      }
    >
      <DataTable
        data={shown}
        columns={columns}
        pageSize={100}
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
        emptyMessage={operatorsOf ? 'No operators match' : 'No entities match'}
      />
    </TableCard>
  );
}

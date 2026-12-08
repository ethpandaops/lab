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
import type { EntityStatus, RemainingRow } from '@/pages/ethereum/post-quantum/readiness/utils/remaining';
import { getDataVizColors } from '@/utils';

type StatusFilter = 'all' | EntityStatus;

const STATUS: Record<EntityStatus, { label: string; color: BadgeColor }> = {
  stalled: { label: 'Stalled', color: 'orange' },
  moving: { label: 'Moving', color: 'blue' },
  done: { label: 'Done', color: 'green' },
};

export interface RemainingStakeTableProps {
  rows: RemainingRow[];
  /** The range as column headers name it, e.g. "30d" or "since Electra" */
  range: string;
  /** The range's pace as column headers name it, e.g. "30d pace" or "pace since Electra" */
  pace: string;
  /** A group's name, such as "Lido", when the rows are its operators rather than the network's entities */
  operatorsOf?: string;
}

const DASH = <span className="text-muted">-</span>;
const percent = (fraction: number): string => `${(fraction * 100).toFixed(1)}%`;
const formatDate = (seconds: number): string =>
  new Date(seconds * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Named entities, or a group's operators, by the stake they still hold off compounding credentials, filterable by
 * whether they are moving it, with what they moved over the range, when the rest follows at that pace, and the
 * network's or group's share once they and every row ranked above them had moved.
 */
export function RemainingStakeTable({ rows, range, pace, operatorsOf }: RemainingStakeTableProps): JSX.Element {
  const navigate = useNavigate();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const query = search.trim().toLowerCase();
  const noun = operatorsOf ? 'operator' : 'entity';
  const whole = operatorsOf ?? 'Network';

  const ranked = useMemo(() => rows.map((row, i) => ({ ...row, rank: i + 1 })), [rows]);
  const counts = useMemo(() => {
    const byStatus: Record<StatusFilter, number> = { all: ranked.length, stalled: 0, moving: 0, done: 0 };
    for (const row of ranked) byStatus[row.status] += 1;
    return byStatus;
  }, [ranked]);
  const shown = useMemo(
    () =>
      ranked.filter(
        row => (status === 'all' || row.status === status) && entityLabel(row.entity).toLowerCase().includes(query)
      ),
    [ranked, status, query]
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
      accessorKey: 'status',
      cell: ({ row }) => (
        <Badge color={STATUS[row.original.status].color} size="small">
          {STATUS[row.original.status].label}
        </Badge>
      ),
    },
    {
      id: 'remaining',
      header: 'Not on 0x02',
      accessorKey: 'remainingEth',
      cell: ({ row }) => (row.original.remainingEth < 1 ? DASH : `${formatCompact(row.original.remainingEth)} ETH`),
      sortDescFirst: true,
      meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
    },
    ...(operatorsOf
      ? []
      : [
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
          } satisfies DataTableColumn<(typeof ranked)[number]>,
        ]),
    {
      id: 'moved',
      header: `Moved to 0x02, ${range}`,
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
    {
      id: 'if-moved',
      header: `${whole} if moved`,
      accessorKey: 'shareIfMoved',
      cell: ({ row }) => (row.original.remainingEth < 1 ? DASH : percent(row.original.shareIfMoved)),
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
  ];

  return (
    <TableCard
      title={`${operatorsOf ? 'Operators' : 'Entities'} with stake not on 0x02`}
      filters={
        <>
          <TableSearch
            value={search}
            onChange={setSearch}
            placeholder={operatorsOf ? 'Search operators' : 'Search entities'}
          />
          <SegmentedControl
            options={(['all', 'stalled', 'moving', 'done'] as const).map(value => ({
              value,
              label: `${value === 'all' ? 'All' : STATUS[value].label} ${counts[value].toLocaleString()}`,
              disabled: value !== 'all' && counts[value] === 0,
            }))}
            value={status}
            onChange={setStatus}
            ariaLabel="Entity status"
          />
        </>
      }
      footer={
        <p className="text-xs/5 text-muted">
          Moved to 0x02 is stake the {noun}&apos;s validators consolidated into 0x02 validators or switched to 0x02 in
          place, wherever it landed; exiting and depositing again doesn&apos;t count.
          {!operatorsOf &&
            ' On 0x02 counts only validators labelled as the entity, so stake it consolidated into validators labelled otherwise shows as moved, not as on 0x02.'}{' '}
          Done by carries the moved pace on; stalled {operatorsOf ? 'operators' : 'entities'} wouldn&apos;t finish
          within ten years at it. {whole} if moved is {operatorsOf ?? 'the network'}&apos;s share on 0x02 once the{' '}
          {noun} and every one ranked above it had moved everything.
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
        emptyMessage={operatorsOf ? 'No operators match' : 'No entities match'}
      />
    </TableCard>
  );
}

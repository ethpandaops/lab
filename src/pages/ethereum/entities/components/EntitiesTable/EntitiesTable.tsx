import { useMemo, useState, type JSX } from 'react';
import { useNavigate } from '@tanstack/react-router';
import clsx from 'clsx';

import type { DimValidatorLabel } from '@/api/types.gen';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { TableCard, TableSearch } from '@/pages/ethereum/validators/components';
import { formatCompact } from '@/pages/ethereum/validators/utils/overview';

import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
import { ENTITY_GROUP_NOUNS, type EntityGroup } from '@/pages/ethereum/entities/constants';
import type { EntityStake } from '@/pages/ethereum/entities/hooks';
import {
  labelName,
  UNATTRIBUTED,
  unattributedLast,
  withUnattributedLast,
} from '@/pages/ethereum/entities/utils/labels';
import { formatEthChange } from '@/pages/ethereum/entities/utils/overview';
import {
  compare,
  formatSample,
  formatShare,
  metricById,
  proposals,
  verdictClass,
  type Comparison,
  type MetricId,
  type PerformanceCounts,
} from '@/pages/ethereum/entities/utils/performance';

type View = 'stake' | 'attestations' | 'proposals';

const VIEW_OPTIONS: Array<{ value: View; label: string }> = [
  { value: 'stake', label: 'Stake' },
  { value: 'attestations', label: 'Attestations' },
  { value: 'proposals', label: 'Proposals' },
];

const VIEW_METRICS: Record<Exclude<View, 'stake'>, MetricId[]> = {
  attestations: ['attested', 'head', 'target', 'inclusion'],
  proposals: ['missed', 'orphaned', 'mev', 'mev-value'],
};

interface EntityRow extends EntityStake {
  name: string;
  share: number;
  counts?: PerformanceCounts;
  comparisons: Partial<Record<MetricId, Comparison>>;
}

export interface EntitiesTableProps {
  entities: EntityStake[];
  group: EntityGroup;
  labels: ReadonlyMap<string, DimValidatorLabel>;
  totalStakeEth: number;
  /** Counts per entity over the window */
  performance: Map<string, PerformanceCounts>;
  network: PerformanceCounts;
  /** Stake window, e.g. "Oct 5 to Nov 4" */
  stakeWindow: string;
  /** Performance window, e.g. "Oct 5 to Nov 4" */
  performanceWindow: string;
}

const DASH = <span className="text-muted">-</span>;

const entityId = (row: EntityRow): string => row.entity;
const compoundingShare = (row: EntityRow): number => (row.stakeEth ? row.compoundingEth / row.stakeEth : 0);
const sample = (row: EntityRow, kind: 'duties' | 'proposals'): number | undefined =>
  row.counts ? (kind === 'duties' ? row.counts.duties : proposals(row.counts)) : undefined;

/** A performance column: the value coloured against the network, faded when the sample is too small to compare */
function metricColumn(id: MetricId): DataTableColumn<EntityRow> {
  const metric = metricById(id);
  return {
    id,
    header: metric.label,
    // Too small to compare sorts last either way
    accessorFn: row => {
      if (row.entity === UNATTRIBUTED) return undefined;
      const comparison = row.comparisons[id];
      return comparison?.value === null || comparison?.verdict === 'thin' ? undefined : comparison?.value;
    },
    sortUndefined: 'last',
    sortDescFirst: !metric.lowerIsBetter,
    cell: ({ row }) => {
      const comparison = row.original.comparisons[id];
      if (!comparison || comparison.value === null) return DASH;
      return (
        <span
          className={clsx(
            comparison.verdict === 'thin' ? 'text-muted-70' : (verdictClass(comparison.verdict) ?? 'text-foreground')
          )}
          title={
            comparison.difference === null || comparison.verdict === 'thin'
              ? `Too few ${metric.sample} to compare`
              : `${metric.delta(comparison.difference)} vs network`
          }
        >
          {metric.format(comparison.value)}
        </span>
      );
    },
    meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
  };
}

/**
 * Every entity, or operator, with stake, searchable and sortable, seen by its stake, its attestations or its
 * proposals. Change and trend cover the stake window; performance columns cover the performance window and read
 * against the network. Entities open their page; operators have none.
 */
export function EntitiesTable({
  entities,
  group,
  labels,
  totalStakeEth,
  performance,
  network,
  stakeWindow,
  performanceWindow,
}: EntitiesTableProps): JSX.Element {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [view, setView] = useState<View>('stake');
  const query = search.trim().toLowerCase();
  const nouns = ENTITY_GROUP_NOUNS[group];

  // Memoised: DataTable returns to page 1 whenever its data array changes
  const rows = useMemo<EntityRow[]>(() => {
    const ids = Object.values(VIEW_METRICS).flat();
    return withUnattributedLast(entities, e => e.entity)
      .map(e => ({ ...e, name: labelName(labels, e.entity) }))
      .filter(e => e.validators > 0 && (e.name.toLowerCase().includes(query) || e.entity.toLowerCase().includes(query)))
      .map(e => {
        const counts = performance.get(e.entity);
        return {
          ...e,
          share: totalStakeEth ? e.stakeEth / totalStakeEth : 0,
          counts,
          comparisons: counts ? Object.fromEntries(ids.map(id => [id, compare(metricById(id), counts, network)])) : {},
        };
      });
  }, [entities, labels, totalStakeEth, query, performance, network]);

  const entityColumn: DataTableColumn<EntityRow> = {
    id: 'entity',
    header: nouns.Noun,
    ...unattributedLast(entityId, row => row.name),
    cell: ({ row }) => <EntityName id={row.original.entity} group={group} labels={labels} />,
    meta: { cellClassName: 'text-foreground' },
  };

  const stakeColumns: DataTableColumn<EntityRow>[] = [
    entityColumn,
    {
      id: 'validators',
      header: 'Validators',
      ...unattributedLast(entityId, row => row.validators),
      cell: ({ row }) => row.original.validators.toLocaleString(),
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
    {
      id: 'stake',
      header: 'Stake',
      ...unattributedLast(entityId, row => row.stakeEth),
      cell: ({ row }) => `${formatCompact(row.original.stakeEth)} ETH`,
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
    {
      id: 'share',
      header: 'Share',
      ...unattributedLast(entityId, row => row.share),
      cell: ({ row }) => formatShare(row.original.share),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'change',
      header: 'Change',
      ...unattributedLast(entityId, row => row.changeEth),
      cell: ({ row }) => (Math.round(row.original.changeEth) === 0 ? DASH : formatEthChange(row.original.changeEth)),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'compounding',
      header: 'Compounding',
      ...unattributedLast(entityId, compoundingShare),
      cell: ({ row }) => `${(compoundingShare(row.original) * 100).toFixed(0)}%`,
      meta: { cellClassName: 'tabular-nums' },
    },
  ];

  const sampleColumn = (kind: 'duties' | 'proposals'): DataTableColumn<EntityRow> => ({
    id: kind,
    header: kind === 'duties' ? 'Duties' : 'Proposals',
    ...unattributedLast(entityId, row => sample(row, kind)),
    cell: ({ row }) => {
      const value = sample(row.original, kind);
      return value === undefined ? DASH : formatSample(value);
    },
    meta: { cellClassName: 'text-foreground tabular-nums' },
  });

  const columns =
    view === 'stake'
      ? stakeColumns
      : [
          entityColumn,
          sampleColumn(view === 'attestations' ? 'duties' : 'proposals'),
          ...VIEW_METRICS[view].map(metricColumn),
        ];

  return (
    <TableCard
      title={`All ${nouns.nouns}`}
      actions={<SegmentedControl options={VIEW_OPTIONS} value={view} onChange={setView} ariaLabel="Table view" />}
      filters={<TableSearch value={search} onChange={setSearch} placeholder={`Search ${nouns.nouns}`} />}
      footer={
        <p className="text-xs/5 text-muted">
          {view === 'stake'
            ? `Active effective balance on the latest day; change over ${stakeWindow}.`
            : `Finalized chain, ${performanceWindow}, per ${view === 'attestations' ? 'attestation duty' : 'proposal'}. Green and red values differ from the network by more than chance would give an ${nouns.noun} of that size; faded ones rest on too few ${view === 'attestations' ? 'duties' : 'proposals'} to compare and sort last.`}
        </p>
      }
    >
      <DataTable
        // Each view starts from its own default order
        key={view}
        data={rows}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={e => e.entity}
        getRowClassName={e => (e.entity === UNATTRIBUTED ? 'opacity-60' : undefined)}
        onRowClick={e =>
          e.entity !== UNATTRIBUTED &&
          (group === 'entity'
            ? navigate({ to: '/ethereum/entities/$entity', params: { entity: e.entity } })
            : navigate({ to: '/ethereum/entities/operator/$operator', params: { operator: e.entity } }))
        }
        emptyMessage={`No ${nouns.nouns} match this search`}
      />
    </TableCard>
  );
}

import { useMemo, type JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Alert } from '@/components/Feedback/Alert';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { TableCard } from '@/pages/ethereum/validators/components';
import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
import { ENTITY_GROUP_COLUMNS, type EntityGroup } from '@/pages/ethereum/entities/constants';
import { useValidatorLabels, type EntityStakeSplit } from '@/pages/ethereum/entities/hooks';
import { UNATTRIBUTED, unattributedLast, withUnattributedLast } from '@/pages/ethereum/entities/utils/labels';
import { formatShare } from '@/pages/ethereum/entities/utils/performance';

export interface StakeSplitProps {
  /** Stake per organisation on `day`, largest first */
  rows: EntityStakeSplit[];
  /** What the rows are: the operators an entity uses, or the entities an operator runs for */
  group: EntityGroup;
  /** The newest day of stake */
  day: string;
}

interface SplitRow extends EntityStakeSplit {
  /** Share of the page's stake (0-1) */
  share: number;
}

const COPY = {
  operator: { title: 'Operators', column: 'Operator', empty: 'No operators on this day' },
  entity: { title: 'Entities', column: 'Entity', empty: 'No entities on this day' },
} as const satisfies Record<EntityGroup, Record<'title' | 'column' | 'empty', string>>;

/**
 * A page's stake on the newest day split by the other grouping: who runs an entity's validators, or whose validators
 * an operator runs. Each name links to its page.
 */
export function StakeSplit({ rows, group, day }: StakeSplitProps): JSX.Element {
  const { labels, isLoading, error } = useValidatorLabels(
    ENTITY_GROUP_COLUMNS[group],
    rows.map(row => row.id)
  );
  // Memoised: DataTable returns to page 1 whenever its data array changes
  const data = useMemo<SplitRow[]>(() => {
    const total = rows.reduce((sum, row) => sum + row.stakeEth, 0);
    return withUnattributedLast(rows, row => row.id).map(row => ({ ...row, share: total ? row.stakeEth / total : 0 }));
  }, [rows]);
  const copy = COPY[group];

  const rowId = (row: SplitRow): string => row.id;
  const columns: DataTableColumn<SplitRow>[] = [
    {
      id: 'name',
      header: copy.column,
      ...unattributedLast(rowId, row => row.id),
      cell: ({ row }) => <EntityName id={row.original.id} group={group} labels={labels} className="text-primary" />,
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'validators',
      header: 'Validators',
      ...unattributedLast(rowId, row => row.validators),
      cell: ({ row }) => row.original.validators.toLocaleString(),
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
    {
      id: 'stake',
      header: 'Stake',
      ...unattributedLast(rowId, row => row.stakeEth),
      cell: ({ row }) => `${formatCompact(row.original.stakeEth)} ETH`,
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
    {
      id: 'share',
      header: 'Share',
      ...unattributedLast(rowId, row => row.share),
      cell: ({ row }) => formatShare(row.original.share),
      meta: { cellClassName: 'tabular-nums' },
    },
  ];

  return (
    <TableCard
      title={copy.title}
      footer={<p className="text-xs/5 text-muted">Active effective balance on {formatDayLabel(day)}.</p>}
    >
      {isLoading ? (
        <LoadingContainer className="h-64 rounded-sm" />
      ) : (
        <>
          {error && <Alert variant="warning" title="Could not load names" description={error.message} />}
          <DataTable
            data={data}
            columns={columns}
            pageSize={10}
            hideGlobalFilter
            hideColumnVisibility
            getRowId={rowId}
            getRowClassName={row => (row.id === UNATTRIBUTED ? 'opacity-60' : undefined)}
            emptyMessage={copy.empty}
          />
        </>
      )}
    </TableCard>
  );
}

import { useMemo, type JSX } from 'react';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Alert } from '@/components/Feedback/Alert';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { TableCard } from '@/pages/ethereum/validators/components';
import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';

import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
import { useValidatorLabels, type EntityOperatorStake } from '@/pages/ethereum/entities/hooks';
import { UNATTRIBUTED, unattributedLast, withUnattributedLast } from '@/pages/ethereum/entities/utils/labels';
import { formatShare } from '@/pages/ethereum/entities/utils/performance';

export interface EntityOperatorsProps {
  /** Its stake per operator organisation on `day`, largest first */
  operators: EntityOperatorStake[];
  /** The newest day of stake */
  day: string;
}

interface OperatorRow extends EntityOperatorStake {
  /** Share of the entity's stake (0-1) */
  share: number;
}

/**
 * Who runs the entity's validators: its stake on the newest day split by operator organisation.
 */
export function EntityOperators({ operators, day }: EntityOperatorsProps): JSX.Element {
  const { labels, isLoading, error } = useValidatorLabels(
    'operator_organisation',
    operators.map(o => o.operator)
  );
  // Memoised: DataTable returns to page 1 whenever its data array changes
  const rows = useMemo<OperatorRow[]>(() => {
    const total = operators.reduce((sum, o) => sum + o.stakeEth, 0);
    return withUnattributedLast(operators, o => o.operator).map(o => ({ ...o, share: total ? o.stakeEth / total : 0 }));
  }, [operators]);

  const operatorId = (row: OperatorRow): string => row.operator;
  const columns: DataTableColumn<OperatorRow>[] = [
    {
      id: 'operator',
      header: 'Operator',
      ...unattributedLast(operatorId, row => row.operator),
      cell: ({ row }) => <EntityName id={row.original.operator} group="operator" labels={labels} />,
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'validators',
      header: 'Validators',
      ...unattributedLast(operatorId, row => row.validators),
      cell: ({ row }) => row.original.validators.toLocaleString(),
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
    {
      id: 'stake',
      header: 'Stake',
      ...unattributedLast(operatorId, row => row.stakeEth),
      cell: ({ row }) => `${formatCompact(row.original.stakeEth)} ETH`,
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
    {
      id: 'share',
      header: 'Share',
      ...unattributedLast(operatorId, row => row.share),
      cell: ({ row }) => formatShare(row.original.share),
      meta: { cellClassName: 'tabular-nums' },
    },
  ];

  return (
    <TableCard
      title="Operators"
      footer={<p className="text-xs/5 text-muted">Active effective balance on {formatDayLabel(day)}.</p>}
    >
      {isLoading ? (
        <LoadingContainer className="h-64 rounded-sm" />
      ) : (
        <>
          {error && <Alert variant="warning" title="Could not load operator names" description={error.message} />}
          <DataTable
            data={rows}
            columns={columns}
            pageSize={10}
            hideGlobalFilter
            hideColumnVisibility
            getRowId={row => row.operator}
            getRowClassName={row => (row.operator === UNATTRIBUTED ? 'opacity-60' : undefined)}
            emptyMessage="No operators on this day"
          />
        </>
      )}
    </TableCard>
  );
}

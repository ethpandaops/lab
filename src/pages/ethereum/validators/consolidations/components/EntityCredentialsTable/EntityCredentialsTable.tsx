import { useMemo, useState, type JSX } from 'react';
import { useNavigate } from '@tanstack/react-router';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Entity } from '@/components/Ethereum/Entity';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { labelName } from '@/pages/ethereum/entities/utils/labels';
import type { EntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';
import { TableCard, TableSearch } from '@/pages/ethereum/validators/components';
import { CREDENTIAL_TYPES, formatCompact } from '@/pages/ethereum/validators/utils/overview';

interface EntityRow extends EntityCredentials {
  compoundingShare: number;
  /** Change in compounding share since the range's first day; null when the entity had no stake then */
  change: number | null;
}

export interface EntityCredentialsTableProps {
  entities: EntityCredentials[];
  /** The range as the change column names it, e.g. "30d" or "since Electra" */
  range: string;
}

const DASH = <span className="text-muted">-</span>;

const formatPoints = (change: number): string => {
  const points = change * 100;
  return `${points > 0 ? '+' : ''}${points.toFixed(1)} pp`;
};

/**
 * Every entity's active validators by withdrawal credential type, its compounding share of stake and how that share
 * moved over the range. Searchable; rows open the entity.
 */
export function EntityCredentialsTable({ entities, range }: EntityCredentialsTableProps): JSX.Element {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const { labels } = useValidatorLabels(
    'organisation',
    entities.map(e => e.entity)
  );

  const rows = useMemo<EntityRow[]>(
    () =>
      entities
        .filter(e => labelName(labels, e.entity).toLowerCase().includes(query))
        .map(e => {
          const compoundingShare = e.stakeEth ? e.byType['0x02'].stakeEth / e.stakeEth : 0;
          return {
            ...e,
            compoundingShare,
            change: e.start === null ? null : compoundingShare - e.start.compoundingEth / e.start.stakeEth,
          };
        }),
    [entities, query, labels]
  );

  const columns: DataTableColumn<EntityRow>[] = [
    {
      id: 'entity',
      header: 'Entity',
      accessorKey: 'entity',
      cell: ({ row }) => (
        <Entity entity={row.original.entity} label={labelName(labels, row.original.entity)} tab="compounding" />
      ),
      meta: { cellClassName: 'text-foreground' },
    },
    {
      id: 'validators',
      header: 'Validators',
      accessorKey: 'validators',
      cell: ({ row }) => row.original.validators.toLocaleString(),
      meta: { cellClassName: 'text-foreground tabular-nums' },
    },
    ...CREDENTIAL_TYPES.map(
      (ct): DataTableColumn<EntityRow> => ({
        id: ct,
        header: ct,
        accessorFn: row => row.byType[ct].count,
        cell: ({ getValue }) => ((getValue() as number) === 0 ? DASH : (getValue() as number).toLocaleString()),
        sortDescFirst: true,
        meta: { cellClassName: 'tabular-nums', columnClassName: ct === '0x00' ? 'hidden md:table-cell' : undefined },
      })
    ),
    {
      id: 'stake',
      header: 'Stake',
      accessorKey: 'stakeEth',
      cell: ({ row }) => `${formatCompact(row.original.stakeEth)} ETH`,
      meta: { cellClassName: 'text-foreground tabular-nums whitespace-nowrap' },
    },
    {
      id: 'compounding',
      header: 'On 0x02',
      accessorKey: 'compoundingShare',
      cell: ({ row }) => `${(row.original.compoundingShare * 100).toFixed(1)}%`,
      sortDescFirst: true,
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'change',
      header: `Change, ${range}`,
      accessorFn: row => row.change ?? undefined,
      sortUndefined: 'last',
      sortDescFirst: true,
      cell: ({ row }) => {
        const { change } = row.original;
        if (change === null || Math.abs(change) < 0.0005) return DASH;
        return <span className={change > 0 ? 'text-success' : 'text-danger'}>{formatPoints(change)}</span>;
      },
      meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
    },
  ];

  return (
    <TableCard
      title="Entities by credential type"
      filters={<TableSearch value={search} onChange={setSearch} placeholder="Search entities" />}
    >
      <DataTable
        data={rows}
        columns={columns}
        pageSize={10}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={e => e.entity}
        onRowClick={e =>
          navigate({ to: '/ethereum/entities/$entity', params: { entity: e.entity }, search: { tab: 'compounding' } })
        }
        emptyMessage="No entities match this search"
      />
    </TableCard>
  );
}

import { useMemo, useState, type JSX } from 'react';
import { useNavigate } from '@tanstack/react-router';

import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge } from '@/components/Elements/Badge';
import { ShareBar } from '@/pages/ethereum/clients/components/ShareBar';
import { HolderName } from '@/pages/ethereum/pqai/orbit/components/HolderName';
import type { RankedEntity } from '@/pages/ethereum/pqai/orbit/utils/core';
import { formatEth, percent, signed } from '@/pages/ethereum/pqai/orbit/utils/format';
import { TableCard, TableSearch } from '@/pages/ethereum/validators/components';
import { getDataVizColors } from '@/utils';

import type { CoreTableProps } from './CoreTable.types';

const DASH = <span className="text-muted">-</span>;

/**
 * Every entity in the core, largest first, with its seats and stake, its share of the core and of all stake, the
 * running share down the table with the rows where it passes ⅓, ½ and ⅔, and its change in core validators over the range.
 */
export function CoreTable({
  entities,
  networkEth,
  coreEth,
  seatsBefore,
  changeLabel,
  names,
}: CoreTableProps): JSX.Element {
  const navigate = useNavigate();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const shown = useMemo(
    () => entities.filter(e => names.name(e.entity).toLowerCase().includes(query)),
    [entities, names, query]
  );

  const columns: DataTableColumn<RankedEntity>[] = [
    {
      id: 'rank',
      header: '#',
      enableSorting: false,
      cell: ({ row }) => (row.original.rank === null ? DASH : row.original.rank),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'entity',
      header: 'Holder',
      enableSorting: false,
      cell: ({ row }) => <HolderName id={row.original.entity} names={names} />,
      meta: { cellClassName: 'text-foreground whitespace-nowrap' },
    },
    {
      id: 'seats',
      header: 'Core validators',
      enableSorting: false,
      cell: ({ row }) => row.original.seats.toLocaleString('en-US'),
      meta: { cellClassName: 'tabular-nums text-foreground' },
    },
    {
      id: 'core-stake',
      header: 'Core stake',
      enableSorting: false,
      cell: ({ row }) => formatEth(row.original.coreEth),
      meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
    },
    {
      id: 'core-share',
      header: 'Share of the core',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="flex items-center gap-2">
          <span className="w-20">
            <ShareBar share={(row.original.coreEth / coreEth) * 100} color={palette[0] ?? 'currentColor'} />
          </span>
          <span className="w-12 text-right tabular-nums">{percent(row.original.coreEth / coreEth)}</span>
        </span>
      ),
    },
    {
      id: 'stake-share',
      header: 'Share of all stake',
      enableSorting: false,
      cell: ({ row }) => (row.original.total ? percent(row.original.total.eth / networkEth) : DASH),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'cumulative',
      header: 'Running total',
      enableSorting: false,
      cell: ({ row }) =>
        row.original.cumulativeShare === null ? (
          DASH
        ) : (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <span className="w-12 text-right tabular-nums">{percent(row.original.cumulativeShare)}</span>
            {row.original.crosses.map(t => (
              <Badge key={t.id} color="red" size="small">
                Passes {t.label}
              </Badge>
            ))}
          </span>
        ),
    },
    {
      id: 'change',
      header: `Core validators, change ${changeLabel}`,
      enableSorting: false,
      cell: ({ row }) => {
        const before = seatsBefore.get(row.original.entity);
        return before === undefined ? 'New' : signed(row.original.seats - before);
      },
      meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
    },
  ];

  return (
    <TableCard filters={<TableSearch value={search} onChange={setSearch} placeholder="Search holders" />}>
      <DataTable
        data={shown}
        columns={columns}
        pageSize={100}
        resetKey={query}
        hideGlobalFilter
        hideColumnVisibility
        getRowId={row => row.entity}
        onRowClick={row => {
          const page = names.page(row.entity);
          if (page?.group === 'operator') {
            navigate({ to: '/ethereum/entities/operator/$operator', params: { operator: page.id } });
          } else if (page) {
            navigate({ to: '/ethereum/entities/$entity', params: { entity: page.id } });
          }
        }}
        emptyMessage="No holders match"
      />
    </TableCard>
  );
}

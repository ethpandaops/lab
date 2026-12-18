import { type JSX, type ReactNode, useCallback } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import clsx from 'clsx';
import { createColumnHelper } from '@tanstack/react-table';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { Slot } from '@/components/Ethereum/Slot';
import { Validator } from '@/components/Ethereum/Validator';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { BlockFilterPanel, GraffitiBlocksTable } from '@/pages/ethereum/clients/components/GraffitiBlocksTable';
import {
  BLOCK_FILTER_KEYS,
  DEFAULT_BLOCK_PAGE_SIZE,
  GRAFFITI_FILTER_KEYS,
  clearFilters,
  hasRangeStart,
  paginationUpdate,
  parseSort,
  sortUpdate,
  type BlockFilterKey,
  type BlockSearch,
} from '@/pages/ethereum/clients/utils/block-filters';
import {
  STATUS_SORT_FIELDS,
  useEntityBlocksByStatus,
  type ProposalStatus,
  type StatusBlock,
} from '@/pages/ethereum/entities/hooks/useEntityBlocksByStatus';
import type { DimValidatorLabel } from '@/api/types.gen';
import type { EntityGroup } from '@/pages/ethereum/entities/constants';
import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';

export interface EntityProposalsProps {
  /** The organisation, or the operator organisation when `group` is operator */
  entity: string;
  group?: EntityGroup;
}

type Status = 'canonical' | ProposalStatus;

const STATUS_OPTIONS: Array<{ value: Status; label: string }> = [
  { value: 'canonical', label: 'Canonical' },
  { value: 'orphaned', label: 'Orphaned' },
  { value: 'missed', label: 'Missed' },
];

/** The entity is fixed by the page */
const CANONICAL_FIELDS = BLOCK_FILTER_KEYS.filter(key => key !== 'entity');
/** Missed and orphaned slots have no graffiti on chain */
const STATUS_FIELDS = CANONICAL_FIELDS.filter(key => !GRAFFITI_FILTER_KEYS.includes(key));

const columnHelper = createColumnHelper<StatusBlock>();
const statusColumns = [
  columnHelper.accessor('slot', {
    header: 'Slot',
    cell: info => <Slot slot={info.getValue()} />,
    meta: { cellClassName: 'font-medium text-foreground' },
  }),
  columnHelper.accessor('slot_start_date_time', {
    header: 'Time',
    cell: info => <Timestamp timestamp={info.getValue()} format="relative" className="text-muted" />,
  }),
  columnHelper.accessor('proposer_validator_index', {
    header: 'Proposer',
    cell: info => <Validator index={info.getValue()} />,
    meta: { cellClassName: 'text-muted' },
  }),
] as DataTableColumn<StatusBlock>[];

/** Whose validator proposed it, on an operator page, where the slots come from several entities */
const entityColumn = (labels: ReadonlyMap<string, DimValidatorLabel>): DataTableColumn<StatusBlock> =>
  columnHelper.accessor('organisation', {
    header: 'Entity',
    enableSorting: false,
    cell: info => <EntityName id={info.getValue()} group="entity" labels={labels} />,
    meta: { cellClassName: 'text-foreground' },
  }) as DataTableColumn<StatusBlock>;

/** The entity's missed or orphaned slots, with the time, slot and proposer filters that apply to them */
function StatusBlocksTable({
  entity,
  group,
  status,
  search,
  fields,
  onSearchChange,
  toolbar,
}: {
  entity: string;
  group: EntityGroup;
  status: ProposalStatus;
  search: BlockSearch;
  fields: readonly BlockFilterKey[];
  onSearchChange: (update: Partial<BlockSearch>) => void;
  toolbar: ReactNode;
}): JSX.Element {
  // Without a range start only newest first, which reads all history in widening windows, can be shown
  const sortable = hasRangeStart(search);
  const { blocks, isLoading, isPlaceholderData, error, hasNextPage } = useEntityBlocksByStatus(
    entity,
    status,
    sortable ? search : { ...search, sort: undefined },
    group
  );
  const { field, desc } = parseSort(sortable ? search.sort : undefined, STATUS_SORT_FIELDS);
  const hasFilters = fields.some(key => search[key] !== undefined);
  const { labels } = useValidatorLabels(
    'organisation',
    group === 'operator' ? blocks.map(block => block.organisation) : []
  );
  const columns = [
    ...(sortable ? statusColumns : statusColumns.map(column => ({ ...column, enableSorting: false }))),
    ...(group === 'operator' ? [entityColumn(labels)] : []),
  ];

  return (
    <Card
      rounded
      title="Blocks"
      subtitle={
        status === 'missed'
          ? 'Slots its scheduled proposers left empty, finalized chain'
          : 'Blocks its proposers produced that did not make the finalized chain'
      }
    >
      <div className={clsx('flex flex-col gap-4 *:last:transition-opacity', isPlaceholderData && '*:last:opacity-60')}>
        <div className="flex flex-wrap items-center gap-3">
          {toolbar}
          <BlockFilterPanel filters={search} fields={fields} onChange={onSearchChange} />
        </div>
        {error && <Alert variant="error" title="Failed to load blocks" description={error.message} />}
        <DataTable
          data={blocks}
          columns={columns}
          isLoading={isLoading}
          getRowId={row => String(row.slot)}
          pageIndex={(search.page ?? 1) - 1}
          pageSize={search.size ?? DEFAULT_BLOCK_PAGE_SIZE}
          onPaginationChange={(pageIndex, pageSize) => onSearchChange(paginationUpdate(search, pageIndex, pageSize))}
          hasNextPage={hasNextPage}
          sorting={[{ id: field, desc }]}
          onSortingChange={sorting => onSearchChange(sortUpdate(sorting))}
          manualPagination
          manualSorting
          hideGlobalFilter
          hideColumnVisibility
          paginationPosition="bottom"
          density="comfortable"
          emptyMessage={hasFilters ? `No ${status} blocks match these filters` : `No ${status} blocks`}
        />
      </div>
    </Card>
  );
}

/** Every block the entity proposed, newest first, filterable down to clients, graffiti, slots and outcome. */
export function EntityProposals({ entity, group = 'entity' }: EntityProposalsProps): JSX.Element {
  const search = useSearch({ strict: false }) as BlockSearch & { status?: ProposalStatus };
  const navigate = useNavigate();
  const status: Status = search.status ?? 'canonical';

  const onSearchChange = useCallback(
    (update: Partial<BlockSearch>) =>
      navigate({ to: '.', search: prev => ({ ...prev, ...update }), resetScroll: false }),
    [navigate]
  );

  const statusControl = (
    <SegmentedControl
      options={STATUS_OPTIONS}
      value={status}
      onChange={value =>
        navigate({
          to: '.',
          search: prev => ({
            ...prev,
            // Graffiti filters do not apply to slots without a block on chain
            ...(value !== 'canonical' && clearFilters(GRAFFITI_FILTER_KEYS)),
            status: value === 'canonical' ? undefined : value,
            sort: undefined,
            page: undefined,
          }),
          resetScroll: false,
        })
      }
      ariaLabel="Block status"
    />
  );

  if (status === 'canonical') {
    return (
      <GraffitiBlocksTable
        search={{ ...search, entity }}
        fields={CANONICAL_FIELDS}
        onSearchChange={onSearchChange}
        hideEntity={group === 'entity'}
        group={group}
        toolbar={statusControl}
      />
    );
  }

  return (
    <StatusBlocksTable
      entity={entity}
      group={group}
      status={status}
      search={search}
      fields={STATUS_FIELDS}
      onSearchChange={onSearchChange}
      toolbar={statusControl}
    />
  );
}

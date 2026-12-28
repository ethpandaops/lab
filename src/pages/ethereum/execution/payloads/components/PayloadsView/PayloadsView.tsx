import { type JSX, useMemo, useState, useCallback } from 'react';
import type { SortingState } from '@tanstack/react-table';
import { Link } from '@tanstack/react-router';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { EIP7870SpecsBanner } from '@/components/Ethereum/EIP7870SpecsBanner';
import { ClusterSpecsModal } from '@/components/Ethereum/ClusterSpecsModal';
import { extractClusterFromNodeName, CLUSTER_COLORS, REFERENCE_NODE_CLASS } from '@/constants/eip7870';
import { TracoorIcon } from '@/components/Ethereum/TracoorIcon';
import { Alert } from '@/components/Feedback/Alert';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import type { IntEngineNewPayload } from '@/api/types.gen';
import { FilterPanel } from '@/pages/ethereum/execution/payloads/components/FilterPanel';
import { QuickFilters } from '@/pages/ethereum/execution/payloads/components/QuickFilters';
import { useGasLimit } from '@/hooks/useGasLimit';
import { useReferenceNodes } from '@/hooks/useReferenceNodes';
import { ReferenceNodesInfoDialog } from '@/pages/ethereum/execution/timings/components/ReferenceNodesInfoDialog';
import type { FilterValues, PayloadsOrder } from '@/pages/ethereum/execution/payloads/IndexPage.types';
import { DEFAULT_DURATION_MIN } from '@/pages/ethereum/execution/payloads/IndexPage.types';
import {
  CheckCircleIcon,
  XCircleIcon,
  QuestionMarkCircleIcon,
  InformationCircleIcon,
  ServerIcon,
} from '@heroicons/react/24/outline';
import { clsx } from 'clsx';
import { formatGasToMillions } from '@/utils/gas';

type Payload = IntEngineNewPayload;

/**
 * Truncate a hash for display
 */
function truncateHash(hash?: string, length = 10): string {
  if (!hash) return '-';
  if (hash.length <= length) return hash;
  return `${hash.slice(0, length)}...`;
}

/**
 * Get duration color class based on threshold
 */
function getDurationColorClass(durationMs?: number): string {
  if (durationMs === undefined) return 'text-muted';
  if (durationMs < 500) return 'text-success';
  if (durationMs < 1000) return 'text-warning';
  if (durationMs < 2000) return 'text-danger-70';
  return 'text-danger';
}

/**
 * Clickable filter cell wrapper
 */
function FilterableCell({
  field,
  value,
  displayValue,
  children,
  onFilterClick,
  className = '',
}: {
  field: string;
  value: string | number | undefined | null;
  displayValue?: string;
  children?: React.ReactNode;
  onFilterClick?: (field: string, value: string | number) => void;
  className?: string;
}): JSX.Element {
  if (value === undefined || value === null || value === '') {
    return <span className="text-muted">-</span>;
  }

  const handleClick = (e: React.MouseEvent): void => {
    e.stopPropagation();
    if (onFilterClick) {
      onFilterClick(field, value);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`cursor-pointer text-left transition-colors hover:text-primary hover:underline ${className}`}
      title={`Filter by ${displayValue ?? value}`}
    >
      {children ?? <span>{displayValue ?? String(value)}</span>}
    </button>
  );
}

/**
 * Status badge component
 */
function StatusBadge({
  status,
  onFilterClick,
}: {
  status?: string;
  onFilterClick?: (field: string, value: string) => void;
}): JSX.Element {
  if (!status) return <span className="text-muted">-</span>;

  const isSuccess = status === 'VALID';
  const isError = status === 'INVALID' || status === 'ERROR';
  const isSyncing = status === 'SYNCING';

  const icon = isSuccess ? (
    <CheckCircleIcon className="size-4 text-success" />
  ) : isError ? (
    <XCircleIcon className="size-4 text-danger" />
  ) : isSyncing ? (
    <QuestionMarkCircleIcon className="size-4 text-warning" />
  ) : (
    <QuestionMarkCircleIcon className="size-4 text-muted" />
  );

  const handleClick = (e: React.MouseEvent): void => {
    e.stopPropagation();
    if (onFilterClick) {
      onFilterClick('status', status);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex cursor-pointer items-center gap-1.5 align-middle transition-colors hover:opacity-80"
      title={`Filter by ${status}`}
      aria-label={`Filter by ${status}`}
    >
      {icon}
      {!isSuccess && <span className="text-xs">{status}</span>}
    </button>
  );
}

export type PayloadsViewProps = {
  data: Payload[];
  isLoading: boolean;
  error?: Error | null;
  pagination: {
    pageIndex: number;
    pageSize: number;
    onPaginationChange: (pageIndex: number, pageSize: number) => void;
  };
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  order?: PayloadsOrder;
  onOrderChange: (order: PayloadsOrder) => void;
  onFilterClick?: (field: string, value: string | number) => void;
  hasNextPage?: boolean;
  // Filter panel props
  filters: FilterValues;
  onFiltersChange: (filters: FilterValues) => void;
  onClearFilters: () => void;
  // Selected block for details
  selectedBlock: Payload | null;
  onBlockSelect: (block: Payload | null) => void;
  // Duration threshold for display
  durationThreshold: number;
  /** The time window the table covers, shown as its title */
  windowLabel?: string;
  // External links
  tracoorUrl?: string;
};

export function PayloadsView({
  data,
  isLoading,
  error,
  pagination,
  sorting,
  onSortingChange,
  order,
  onOrderChange,
  onFilterClick,
  hasNextPage,
  filters,
  onFiltersChange,
  onClearFilters,
  durationThreshold,
  windowLabel,
  tracoorUrl,
}: PayloadsViewProps): JSX.Element {
  // Learn more dialog state
  const [learnMoreOpen, setLearnMoreOpen] = useState(false);
  // Cluster specs modal state
  const [clusterSpecsOpen, setClusterSpecsOpen] = useState(false);
  const [selectedCluster, setSelectedCluster] = useState<string | null>(null);

  const handleClusterClick = useCallback((clusterName: string): void => {
    setSelectedCluster(clusterName);
    setClusterSpecsOpen(true);
  }, []);

  // Define table columns
  const columns = useMemo(
    (): DataTableColumn<Payload>[] => [
      {
        accessorKey: 'block_number',
        header: 'Block',
        cell: info => {
          const blockNumber = info.row.original.block_number;
          const slot = info.row.original.slot;
          if (!blockNumber) return <span className="text-muted">-</span>;
          return (
            <Link
              to="/ethereum/slots/$slot"
              params={{ slot: String(slot) }}
              search={{ tab: 'execution' }}
              className="font-mono text-primary hover:underline"
              onClick={e => e.stopPropagation()}
            >
              {blockNumber}
            </Link>
          );
        },
        sortingFn: 'basic',
      },
      {
        accessorKey: 'duration_ms',
        header: 'Duration',
        cell: info => {
          const duration = info.row.original.duration_ms;
          return (
            <span className={clsx('font-mono font-medium', getDurationColorClass(duration))}>
              {duration !== undefined ? `${duration.toLocaleString()}ms` : '-'}
            </span>
          );
        },
        sortingFn: 'basic',
      },
      {
        accessorKey: 'meta_execution_implementation',
        header: 'EL Client',
        cell: info => {
          const client = info.row.original.meta_execution_implementation;
          if (!client) return <span className="text-muted">-</span>;
          const clientLower = client.toLowerCase();
          return (
            <FilterableCell
              field="meta_execution_implementation"
              value={client}
              onFilterClick={onFilterClick}
              className="inline-flex align-middle"
            >
              <span className="inline-flex min-w-max items-center gap-1.5 text-xs">
                <ClientLogo client={clientLower} size={16} />
                {clientLower}
              </span>
            </FilterableCell>
          );
        },
      },
      {
        accessorKey: 'meta_execution_version',
        header: 'Version',
        enableSorting: false,
        meta: { columnClassName: 'hidden lg:table-cell' },
        cell: info => {
          const version = info.row.original.meta_execution_version;
          if (!version) return <span className="text-muted">-</span>;
          return (
            <span className="block max-w-32 truncate text-xs text-muted 2xl:max-w-56" title={version}>
              {version}
            </span>
          );
        },
      },
      {
        accessorKey: 'meta_client_name',
        header: 'Xatu node',
        meta: { columnClassName: 'hidden sm:table-cell' },
        cell: info => {
          const nodeName = info.row.original.meta_client_name;
          if (!nodeName) return <span className="text-muted">-</span>;
          // Transform prefixes to shorter format (utility-mainnet- → utility/)
          const shortName = nodeName
            .replace(/^ethpandaops\/mainnet\//, '')
            .replace(/^ethpandaops\//, '')
            .replace(/^utility-mainnet-/, 'utility/')
            .replace(/^sigma-mainnet-/, 'sigma/')
            .replace(/^berlin-/, 'berlin/');
          // Extract cluster for EIP-7870 reference nodes
          const clusterName = extractClusterFromNodeName(nodeName);
          const clusterColor = clusterName ? CLUSTER_COLORS[clusterName] : null;
          return (
            <span className="flex items-center gap-1.5 text-xs text-muted" title={nodeName}>
              {clusterColor && clusterName && (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    handleClusterClick(clusterName);
                  }}
                  className="cursor-pointer transition-opacity hover:opacity-70"
                  title={`View ${clusterName} cluster specs`}
                >
                  <ServerIcon className={`size-3.5 shrink-0 ${clusterColor}`} />
                </button>
              )}
              <span>{shortName}</span>
            </span>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: info => <StatusBadge status={info.row.original.status} onFilterClick={onFilterClick} />,
      },
      {
        accessorKey: 'gas_used',
        header: 'Gas',
        cell: info => {
          const gas = info.row.original.gas_used;
          if (gas === undefined) return <span className="text-muted">-</span>;
          return (
            <span className="font-mono text-xs" title={gas.toLocaleString()}>
              {formatGasToMillions(gas, 2)}
            </span>
          );
        },
      },
      {
        accessorKey: 'tx_count',
        header: 'Txs',
        cell: info => {
          const count = info.row.original.tx_count;
          return <span className="font-mono text-xs">{count ?? '-'}</span>;
        },
      },
      {
        accessorKey: 'block_hash',
        header: 'Block Hash',
        meta: { columnClassName: 'hidden 2xl:table-cell' },
        cell: info => {
          const hash = info.row.original.block_hash;
          return <span className="font-mono text-xs text-muted">{truncateHash(hash)}</span>;
        },
      },
      {
        accessorKey: 'slot_start_date_time',
        header: 'Time',
        cell: info => {
          const timestamp = info.row.original.slot_start_date_time;
          if (!timestamp) return <span className="text-muted">-</span>;
          return <Timestamp timestamp={timestamp} format="relative" className="text-xs text-muted" />;
        },
        sortingFn: 'basic',
      },
      // Tracoor external link column (only shown if tracoorUrl is available)
      ...(tracoorUrl
        ? [
            {
              id: 'tracoor',
              header: '',
              cell: info => {
                const blockNumber = info.row.original.block_number;
                if (blockNumber === undefined) return null;
                const url = `${tracoorUrl}/execution_block_trace?executionBlockTraceBlockNumber=${blockNumber}`;
                return (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    className="inline-flex items-center transition-opacity hover:opacity-70"
                    title="View in Tracoor"
                  >
                    <TracoorIcon className="size-4" />
                  </a>
                );
              },
              enableSorting: false,
            } satisfies DataTableColumn<Payload>,
          ]
        : []),
    ],
    [onFilterClick, tracoorUrl, handleClusterClick]
  );

  const { gasLimit, isUnavailable: gasLimitUnavailable } = useGasLimit();
  const { hasReferenceNodes, isLoading: referenceNodesLoading } = useReferenceNodes();

  // Handle apply preset from QuickFilters
  const handleApplyPreset = (presetFilters: Partial<FilterValues>): void => {
    onFiltersChange({
      ...filters,
      ...presetFilters,
    });
  };

  return (
    <Container>
      {/* Header with Learn more button */}
      <div className="mb-4 flex items-start justify-between gap-4">
        <Header
          title="Payloads"
          description="Every block each Xatu node ran, one row per node, to find slow and failed ones"
          className="mb-0"
        />
        <button
          type="button"
          onClick={() => setLearnMoreOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-primary-30 bg-primary-10 px-3 py-1.5 text-sm font-medium text-primary transition-all hover:border-primary-50 hover:bg-primary-20"
        >
          <InformationCircleIcon className="size-4" />
          Learn more
        </button>
      </div>

      <div className="mb-3">
        <QuickFilters
          currentFilters={filters}
          onApplyPreset={handleApplyPreset}
          onClearFilters={onClearFilters}
          order={order}
          onOrderChange={onOrderChange}
          gasLimit={gasLimit}
          gasLimitUnavailable={gasLimitUnavailable}
          hasReferenceNodes={hasReferenceNodes}
          referenceNodesLoading={referenceNodesLoading}
        >
          <FilterPanel
            filters={filters}
            onFiltersChange={onFiltersChange}
            onClearAll={onClearFilters}
            gasLimit={gasLimit}
            gasLimitUnavailable={gasLimitUnavailable}
            hasReferenceNodes={hasReferenceNodes}
          />
        </QuickFilters>
      </div>

      {/* Error state */}
      {error && <Alert variant="error" title="Error loading data" description={error.message} className="mb-4" />}

      {/* Data table */}
      <DataTable
        data={data}
        columns={columns}
        isLoading={isLoading}
        title={windowLabel}
        pageIndex={pagination.pageIndex}
        pageSize={pagination.pageSize}
        onPaginationChange={pagination.onPaginationChange}
        sorting={sorting}
        onSortingChange={onSortingChange}
        hasNextPage={hasNextPage}
        manualPagination
        manualSorting
        emptyMessage={
          filters.durationMin && filters.durationMin > DEFAULT_DURATION_MIN
            ? `No payloads found with duration >= ${filters.durationMin}ms`
            : `No payloads found (duration >= ${durationThreshold}ms)`
        }
        getRowClassName={(row, _rowId) => {
          const isReferenceNode = row.node_class === REFERENCE_NODE_CLASS;
          const showReferenceHighlight = !(filters.referenceNodes ?? hasReferenceNodes) && isReferenceNode;
          return clsx(
            'cursor-pointer transition-colors hover:bg-surface-50',
            showReferenceHighlight && 'bg-primary-5 border-l-2 border-l-primary'
          );
        }}
        hideGlobalFilter
        hideColumnVisibility
        paginationPosition="bottom"
      />

      {hasReferenceNodes && <EIP7870SpecsBanner className="mt-4" />}

      {/* Reference Nodes Info Dialog */}
      <ReferenceNodesInfoDialog open={learnMoreOpen} onClose={() => setLearnMoreOpen(false)} />

      {/* Cluster Specs Modal */}
      <ClusterSpecsModal
        open={clusterSpecsOpen}
        onClose={() => setClusterSpecsOpen(false)}
        clusterName={selectedCluster}
      />
    </Container>
  );
}

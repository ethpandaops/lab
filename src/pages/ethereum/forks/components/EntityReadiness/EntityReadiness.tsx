import { type JSX, useState } from 'react';
import { DataTable, type DataTableColumn } from '@/components/DataTable';
import { Badge, type BadgeColor } from '@/components/Elements/Badge';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { Entity } from '@/components/Ethereum/Entity';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useNow } from '@/hooks/useNow';
import { TableCard, TableSearch } from '@/pages/ethereum/validators/components';
import { REACH_OUT_DAYS_AFTER_FORK } from '@/pages/ethereum/forks/constants';
import { useEntityReachOut, type ReachOutRow } from '@/pages/ethereum/forks/hooks/useEntityReachOut';
import { useForkMinVersions } from '@/pages/ethereum/forks/hooks/useForkMinVersions';
import { laggingLabel } from '@/pages/ethereum/forks/utils/entity-readiness';

export interface EntityReadinessProps {
  /** Consensus fork name, e.g. gloas */
  fork: string;
  /** When the fork activates (unix seconds) */
  activatesAt: number;
}

/** The 24 hours the table reads: up to now, or up to the fork once it has activated */
type Span = 'now' | 'before';

/** Lagging validators a tooltip lists */
const MAX_LAGGING_LISTED = 100;

/** Versions below the minimum a row lists; the rest show in the overflow line's tooltip */
const MAX_BEHIND_SHOWN = 3;

const LAGGING_COLORS: Record<ReturnType<typeof laggingLabel>, BadgeColor> = {
  All: 'red',
  Most: 'orange',
  Some: 'yellow',
  'A few': 'gray',
};

const SPLIT = [
  { status: 'ready', label: 'Ready', color: 'var(--color-success)' },
  { status: 'below', label: 'Below minimum', color: 'var(--color-danger)' },
  { status: 'unknown', label: 'Unknown', color: 'var(--color-muted-30)' },
] as const;

const DASH = <span className="text-muted">-</span>;

/** A share (0-1) as a percentage with two decimals, or a dash when unknown */
function percent(share: number | undefined): JSX.Element | string {
  return share === undefined ? DASH : `${(share * 100).toFixed(2)}%`;
}

/** A UTC time as "Dec 15, 10:06" */
function formatTime(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  });
}

/** The row's name: its entity, or the withdrawal address or validator of unlabeled proposers */
function GroupName({ row }: { row: ReachOutRow }): JSX.Element {
  if (row.entity) return <Entity entity={row.entity} tab="clients" />;
  return (
    <span className="flex flex-col">
      <span className="text-muted">Unlabeled</span>
      {row.withdrawalAddress ? (
        <span className="font-mono text-xs/5" title={row.withdrawalAddress}>
          {row.withdrawalAddress.slice(0, 10)}…{row.withdrawalAddress.slice(-4)}
        </span>
      ) : (
        <span className="font-mono text-xs/5">validator {row.proposers[0]}</span>
      )}
    </span>
  );
}

/**
 * Entities, and unlabeled proposers grouped by withdrawal address, whose blocks in the last 24 hours, or once the fork
 * has activated the 24 hours before it, ran a consensus or execution client below the fork's minimum, ranked by stake
 * at risk. Renders nothing for forks without minimum versions.
 */
export function EntityReadiness({ fork, activatesAt }: EntityReadinessProps): JSX.Element | null {
  const minVersions = useForkMinVersions(fork);
  const nowSeconds = useNow(60_000) / 1000;
  const active = nowSeconds >= activatesAt;
  const recentFork = nowSeconds < activatesAt + REACH_OUT_DAYS_AFTER_FORK * 86400;
  const [chosenSpan, setChosenSpan] = useState<Span | undefined>(undefined);
  const span: Span = active ? (chosenSpan ?? (recentFork ? 'before' : 'now')) : 'now';
  const { rows, split, latestBlock, from, isLoading, error, lookupError } = useEntityReachOut(
    minVersions,
    span === 'before' ? activatesAt : undefined
  );
  const [search, setSearch] = useState('');

  if (minVersions.consensus.size === 0 && minVersions.execution.size === 0) return null;

  const query = search.trim().toLowerCase();
  const shown = rows.filter(
    row =>
      (row.entity ?? row.withdrawalAddress ?? row.key).toLowerCase().includes(query) ||
      (/^\d+$/.test(query) && row.proposers.includes(Number(query)))
  );
  const totalBlocks = split.ready + split.below + split.unknown;

  const columns: DataTableColumn<ReachOutRow>[] = [
    {
      id: 'name',
      header: 'Proposers',
      accessorFn: row => row.entity ?? row.withdrawalAddress ?? row.key,
      cell: ({ row }) => <GroupName row={row.original} />,
      meta: { cellClassName: 'text-foreground whitespace-nowrap' },
    },
    {
      id: 'validators',
      header: 'Validators',
      accessorFn: row => row.validators,
      sortUndefined: 'last',
      sortDescFirst: true,
      cell: ({ row }) => (row.original.validators === undefined ? DASH : row.original.validators.toLocaleString()),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'range',
      header: 'Index range (min–max)',
      enableSorting: false,
      cell: ({ row }) =>
        row.original.firstIndex === undefined || row.original.lastIndex === undefined ? (
          DASH
        ) : (
          <span className="font-mono text-xs/5 whitespace-nowrap">
            {row.original.firstIndex}–{row.original.lastIndex}
          </span>
        ),
    },
    {
      id: 'lagging-validators',
      header: 'Lagging validators',
      accessorFn: row => row.laggingProposers.length,
      sortDescFirst: true,
      cell: ({ row }) => (
        <span
          title={`${row.original.laggingProposers.slice(0, MAX_LAGGING_LISTED).join(', ')}${
            row.original.laggingProposers.length > MAX_LAGGING_LISTED ? ', …' : ''
          }`}
        >
          {row.original.laggingProposers.length.toLocaleString()}
        </span>
      ),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'stake',
      header: 'Stake',
      accessorFn: row => row.stakeShare,
      sortUndefined: 'last',
      sortDescFirst: true,
      cell: ({ row }) => percent(row.original.stakeShare),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'at-risk',
      header: 'Stake at risk',
      accessorFn: row => row.stakeAtRisk,
      sortUndefined: 'last',
      sortDescFirst: true,
      cell: ({ row }) => percent(row.original.stakeAtRisk),
      meta: { cellClassName: 'tabular-nums font-medium text-foreground' },
    },
    {
      id: 'behind',
      header: 'Below minimum → needs',
      enableSorting: false,
      cell: ({ row }) => (
        <ul className="flex w-max flex-col gap-0.5">
          {row.original.behind.slice(0, MAX_BEHIND_SHOWN).map(behind => (
            <li
              key={`${behind.layer}:${behind.client}@${behind.version}`}
              className="flex items-center gap-2 whitespace-nowrap"
            >
              <ClientLabel client={behind.client} noLink />
              <span className="font-mono text-xs/5">{behind.version}</span>
              <span aria-label="needs" className="text-muted">
                →
              </span>
              <span className="font-mono text-xs/5 text-foreground">{behind.needs}</span>
              <span className="text-muted tabular-nums" title={`${behind.blocks.toLocaleString()} blocks`}>
                ×{behind.blocks.toLocaleString()}
              </span>
            </li>
          ))}
          {row.original.behind.length > MAX_BEHIND_SHOWN && (
            <li
              className="text-xs/5 text-muted"
              title={row.original.behind
                .slice(MAX_BEHIND_SHOWN)
                .map(behind => `${behind.client} ${behind.version} needs ${behind.needs}: ${behind.blocks}`)
                .join('\n')}
            >
              {row.original.behind.length - MAX_BEHIND_SHOWN} more
            </li>
          )}
        </ul>
      ),
    },
    {
      id: 'below-24h',
      header: 'Below, 24h',
      accessorKey: 'below',
      sortDescFirst: true,
      cell: ({ row }) => row.original.below.toLocaleString(),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'below-4h',
      header: 'Below, 4h',
      accessorKey: 'belowRecent',
      sortDescFirst: true,
      cell: ({ row }) => row.original.belowRecent.toLocaleString(),
      meta: { cellClassName: 'tabular-nums' },
    },
    {
      id: 'last-below',
      header: 'Last below (UTC)',
      accessorKey: 'lastBelow',
      sortDescFirst: true,
      cell: ({ row }) => formatTime(row.original.lastBelow),
      meta: { cellClassName: 'tabular-nums whitespace-nowrap' },
    },
    {
      id: 'lagging',
      header: 'Lagging blocks',
      accessorFn: row => row.below / Math.max(1, row.known),
      sortDescFirst: true,
      cell: ({ row }) => (
        <span className="flex items-center gap-2 whitespace-nowrap">
          <span className="tabular-nums">
            {row.original.below.toLocaleString()} of {row.original.known.toLocaleString()}
          </span>
          <Badge color={LAGGING_COLORS[laggingLabel(row.original.below, row.original.known)]} size="small">
            {laggingLabel(row.original.below, row.original.known)}
          </Badge>
        </span>
      ),
    },
    {
      id: 'ready-since',
      header: 'Ready since',
      accessorKey: 'readySince',
      sortDescFirst: true,
      cell: ({ row }) => (row.original.readySince === 0 ? DASH : row.original.readySince.toLocaleString()),
      meta: { cellClassName: 'tabular-nums' },
    },
  ];

  return (
    <TableCard
      title={
        span === 'before' ? 'Proposers below the minimum, 24h before the fork' : 'Proposers below the minimum, last 24h'
      }
      actions={
        active && (
          <SegmentedControl
            options={[
              { value: 'before', label: '24h before the fork' },
              { value: 'now', label: 'Last 24h' },
            ]}
            value={span}
            onChange={setChosenSpan}
            ariaLabel="Window"
          />
        )
      }
      filters={<TableSearch value={search} onChange={setSearch} placeholder="Search proposers" />}
      footer={
        <p className="text-xs/5 text-muted">
          {latestBlock !== undefined && `Blocks from ${formatTime(from)} to ${formatTime(latestBlock)} UTC. `}
          Lagging blocks count blocks whose graffiti names a checked release; ready since counts ready blocks after the
          last one below. Lagging validators are the proposers of the blocks below the minimum. Below the minimum means
          below the release the network's fork announcement lists; development builds of an older release, and clients
          without a minimum, count as unknown.
        </p>
      }
    >
      {error ? (
        <Alert variant="error" title="Couldn't load the fork's proposers" description={error.message} />
      ) : isLoading ? (
        <LoadingContainer className="h-96 rounded-sm" />
      ) : (
        <>
          {lookupError && (
            <div className="mb-4">
              <Alert
                variant="warning"
                title="Couldn't load stake or validator details"
                description="Rows without them show dashes and rank after the rest."
              />
            </div>
          )}
          <dl
            className="mb-4 flex flex-wrap gap-x-6 gap-y-2"
            aria-label={span === 'before' ? 'Blocks in the 24 hours before the fork' : 'Blocks in the last 24 hours'}
          >
            {SPLIT.map(({ status, label, color }) => (
              <div key={status} className="flex items-center gap-1.5 text-xs/5">
                <span aria-hidden className="size-2.5 rounded-xs" style={{ backgroundColor: color }} />
                <dt className="text-muted">{label}</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {totalBlocks > 0 ? `${((split[status] / totalBlocks) * 100).toFixed(1)}%` : '-'}
                </dd>
              </div>
            ))}
          </dl>
          <DataTable
            data={shown}
            columns={columns}
            pageSize={100}
            hideGlobalFilter
            hideColumnVisibility
            getRowId={row => row.key}
            emptyMessage={rows.length === 0 ? 'No blocks below the minimum in these 24 hours' : 'No proposers match'}
          />
        </>
      )}
    </TableCard>
  );
}

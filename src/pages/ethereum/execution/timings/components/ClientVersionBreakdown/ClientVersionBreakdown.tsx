import React, { type JSX, useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronUpIcon, ChevronDownIcon, ChevronRightIcon, ServerIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import { Badge } from '@/components/Elements/Badge';
import { Card } from '@/components/Layout/Card';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { ClusterSpecsModal } from '@/components/Ethereum/ClusterSpecsModal';
import { intEngineNewPayloadServiceListOptions } from '@/api/@tanstack/react-query.gen';
import type { IntEngineNewPayload } from '@/api/types.gen';
import { extractClusterFromNodeName, CLUSTER_COLORS, REFERENCE_NODE_CLASS } from '@/constants/eip7870';
import { normalizeClientName } from '@/utils';
import { completeBucketEnd } from '@/utils/time';

/**
 * Get color class for duration value relative to max (green = fast, red = slow)
 */
function getDurationColorClass(value: number, max: number): string {
  if (max === 0) return 'text-muted';

  const ratio = value / max;

  if (ratio <= 0.5) return 'text-success';
  if (ratio <= 0.75) return 'text-warning';
  return 'text-danger';
}

interface ClientVersionData {
  meta_execution_implementation?: string;
  meta_execution_version?: string;
  observation_count?: number;
  avg_duration_ms?: number;
  min_duration_ms?: number;
  max_duration_ms?: number;
  avg_returned_count?: number;
  status?: string;
  slot_start_date_time?: number;
}

interface HourlyClientVersionData {
  meta_execution_implementation?: string;
  meta_execution_version?: string;
  observation_count?: number;
  avg_duration_ms?: number;
  p50_duration_ms?: number;
  p95_duration_ms?: number;
  min_duration_ms?: number;
  max_duration_ms?: number;
  avg_returned_count?: number;
  hour_start_date_time?: number;
  /** Set instead of hour_start_date_time on daily rows (YYYY-MM-DD, UTC) */
  day_start_date?: string;
}

interface PercentileRow {
  meta_execution_implementation?: string;
  /** Empty for all versions of the client together */
  meta_execution_build_line?: string;
  /** Empty for all builds of the build line together */
  meta_execution_version?: string;
  p50_duration_ms?: number;
  p95_duration_ms?: number;
}

export interface ClientVersionBreakdownProps {
  /** Raw per-slot data with client/version info */
  data: ClientVersionData[];
  /** Optional hourly or daily aggregated data with true percentiles (used for P50/P95 columns) */
  hourlyData?: HourlyClientVersionData[];
  /** P50/P95 over the whole range per client and version; replaces the P50/P95 averaged from hourlyData */
  percentiles?: PercentileRow[];
  /** Title for the card */
  title?: string;
  /** Description for the card */
  description?: string;
  /** Whether to show average blob count column (for getBlobs data) */
  showBlobCount?: boolean;
  /** If true, renders without Card wrapper (for embedding in existing Cards) */
  noCard?: boolean;
  /** If true, shows only logo without client name text (compact mode for smaller spaces) */
  compactClient?: boolean;
  /** If true, hides the observations column */
  hideObservations?: boolean;
  /** If true, hides the range column */
  hideRange?: boolean;
  /** If true, hides when each version was seen, which one slot's rows all share */
  hideActive?: boolean;
  /** Custom label for the blob count column (defaults to "Avg Blobs") */
  blobCountLabel?: string;
  /** If true and slot is provided, rows can be expanded to show individual observations */
  expandable?: boolean;
  /** Slot number for fetching individual observations (required if expandable is true) */
  slot?: number;
  /** Only use rows with this status for duration calculation (e.g., "VALID"). Shows "-" if no matching rows. */
  durationStatusFilter?: string;
}

interface AggregatedRow {
  client: string;
  version: string;
  avgDuration: number;
  p50Duration: number;
  p95Duration: number;
  minDuration: number;
  maxDuration: number;
  observations: number;
  avgBlobCount?: number;
  /** Epoch seconds of the earliest observation for this version within the range (0 if unknown) */
  firstSeen: number;
  /** Epoch seconds of the most recent observation for this version (0 if unknown) */
  lastSeen: number;
}

interface ClientGroupedRow extends AggregatedRow {
  /** All versions for this client, newest first (empty for single-version clients) */
  versions: AggregatedRow[];
  versionCount: number;
}

type SortField =
  | 'client'
  | 'version'
  | 'active'
  | 'avgDuration'
  | 'p50Duration'
  | 'p95Duration'
  | 'observations'
  | 'avgBlobCount';
type SortDirection = 'asc' | 'desc';

/**
 * Format a timestamp as a coarse relative age, e.g. "5h" or "3d" (hourly-bucketed data)
 */
function formatAge(timestamp: number): string {
  const diffHours = Math.max(0, (Date.now() / 1000 - timestamp) / 3600);
  if (diffHours < 1) return '<1h';
  if (diffHours < 48) return `${Math.round(diffHours)}h`;
  return `${Math.round(diffHours / 24)}d`;
}

/**
 * Format an active window as a relative range, e.g. "6d ago – now" or "6d – 2d ago".
 * Timestamps are bucket starts. A version counts as current if it was seen in the latest complete bucket,
 * and the end of the range is measured from the end of its last bucket.
 */
function formatActiveWindow(firstSeen: number, lastSeen: number, bucketSeconds: number): string {
  const lastEnd = lastSeen + bucketSeconds;
  const isCurrent = lastEnd >= completeBucketEnd(bucketSeconds >= 86400 ? 'day' : 'hour');
  if (isCurrent) return `${formatAge(firstSeen)} ago – now`;
  if (firstSeen === lastSeen) return `${formatAge(lastSeen)} ago`;
  return `${formatAge(firstSeen)} – ${formatAge(lastEnd)} ago`;
}

/**
 * Format an active window as an absolute date range for tooltips, e.g. "Jul 6, 14:00 – Jul 10, 09:00"
 * (local time), or "Jul 6 – Jul 10" (UTC days) for daily buckets
 */
function formatActiveRange(firstSeen: number, lastSeen: number, bucketSeconds: number): string {
  const options: Intl.DateTimeFormatOptions =
    bucketSeconds >= 86400
      ? { month: 'short', day: 'numeric', timeZone: 'UTC' }
      : { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' };
  const first = new Date(firstSeen * 1000).toLocaleString(undefined, options);
  const last = new Date(lastSeen * 1000).toLocaleString(undefined, options);
  return first === last ? last : `${first} – ${last}`;
}

/**
 * Sort direction arrow, shown on the sorted column only
 */
function SortIcon({
  field,
  sortField,
  sortDirection,
}: {
  field: SortField;
  sortField: SortField;
  sortDirection: SortDirection;
}): JSX.Element | null {
  if (sortField !== field) return null;
  return sortDirection === 'asc' ? (
    <ChevronUpIcon className="ml-1 inline size-4" />
  ) : (
    <ChevronDownIcon className="ml-1 inline size-4" />
  );
}

/**
 * Get status badge styling
 */
function getStatusStyle(status?: string): { bg: string; text: string } {
  switch (status?.toUpperCase()) {
    case 'VALID':
      return { bg: 'bg-success-10', text: 'text-success' };
    case 'ERROR':
    case 'INVALID':
      return { bg: 'bg-danger-10', text: 'text-danger' };
    case 'SYNCING':
      return { bg: 'bg-warning-10', text: 'text-warning' };
    default:
      return { bg: 'bg-muted-10', text: 'text-muted' };
  }
}

/**
 * Shorten node name by removing common prefixes but keeping cluster identifier
 */
function shortenNodeName(nodeName?: string): string {
  if (!nodeName) return '-';
  return nodeName
    .replace(/^ethpandaops\/mainnet\//, '')
    .replace(/^ethpandaops\//, '')
    .replace(/^utility-mainnet-/, 'utility/')
    .replace(/^sigma-mainnet-/, 'sigma/')
    .replace(/^berlin-/, 'berlin/')
    .replace(/^prysm-/, '');
}

/**
 * Expanded row content that lazy loads individual observations
 */
function ExpandedRowContent({
  slot,
  client,
  version,
  colSpan,
  onClusterClick,
}: {
  slot: number;
  client: string;
  /** Lists only the nodes that ran this version; all versions when unset */
  version?: string;
  colSpan: number;
  onClusterClick: (clusterName: string) => void;
}): JSX.Element {
  // Map client display names to API values (handles case sensitivity)
  const getClientFilter = (clientName: string): string => {
    const lower = clientName.toLowerCase();
    // Map to exact database values
    const clientMap: Record<string, string> = {
      geth: 'go-ethereum',
      'go-ethereum': 'go-ethereum',
      nethermind: 'Nethermind',
      besu: 'Besu',
      reth: 'Reth',
      erigon: 'erigon',
    };
    return clientMap[lower] ?? clientName;
  };

  const clientApiValue = getClientFilter(client);

  const { data, isLoading, error } = useQuery({
    ...intEngineNewPayloadServiceListOptions({
      query: {
        slot_eq: slot,
        meta_execution_implementation_eq: clientApiValue,
        meta_execution_version_eq: version,
        node_class_eq: REFERENCE_NODE_CLASS,
        page_size: 50,
      },
    }),
  });

  const observations = data?.int_engine_new_payload ?? [];

  if (isLoading) {
    return (
      <tr>
        <td colSpan={colSpan} className="bg-background-50 px-4 py-3">
          <div className="ml-8 flex items-center gap-2 text-sm text-muted">
            <div className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            Loading observations...
          </div>
        </td>
      </tr>
    );
  }

  if (error) {
    return (
      <tr>
        <td colSpan={colSpan} className="bg-background-50 px-4 py-3">
          <div className="ml-8 text-sm text-danger">Failed to load observations</div>
        </td>
      </tr>
    );
  }

  if (observations.length === 0) {
    return (
      <tr>
        <td colSpan={colSpan} className="bg-background-50 px-4 py-3">
          <div className="ml-8 text-sm text-muted">No individual observations found</div>
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td colSpan={colSpan} className="bg-background-50 p-0">
        <div className="ml-8 border-l-2 border-border py-2 pl-4">
          <table className="w-full">
            <thead>
              <tr className="text-xs text-muted">
                <th className="px-2 py-1 text-left font-medium">Xatu node</th>
                <th className="px-2 py-1 text-left font-medium">Status</th>
                <th className="px-2 py-1 text-right font-medium">Duration</th>
              </tr>
            </thead>
            <tbody>
              {observations.map((obs: IntEngineNewPayload) => {
                const statusStyle = getStatusStyle(obs.status);
                const clusterName = extractClusterFromNodeName(obs.meta_client_name ?? '');
                const clusterColor = clusterName ? CLUSTER_COLORS[clusterName] : null;
                // An observation is one node's call for one block at one time
                return (
                  <tr key={`${obs.block_hash}-${obs.meta_client_name}-${obs.event_date_time}`} className="text-sm">
                    <td className="px-2 py-1.5">
                      <span className="flex items-center gap-1.5 text-muted" title={obs.meta_client_name}>
                        {clusterColor && clusterName && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation();
                              onClusterClick(clusterName);
                            }}
                            className="rounded-xs p-0.5 transition-colors hover:bg-primary-10"
                            title={`View ${clusterName} cluster specs`}
                          >
                            <ServerIcon className={clsx('size-3.5 shrink-0', clusterColor)} />
                          </button>
                        )}
                        {shortenNodeName(obs.meta_client_name)}
                      </span>
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={clsx(
                          'inline-block rounded-sm px-1.5 py-0.5 text-xs font-medium',
                          statusStyle.bg,
                          statusStyle.text
                        )}
                      >
                        {obs.status ?? '-'}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <span className="font-mono text-foreground">{obs.duration_ms?.toLocaleString() ?? '-'}ms</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </td>
    </tr>
  );
}

/**
 * Displays a breakdown of execution client performance by client and version
 */
export function ClientVersionBreakdown({
  data,
  hourlyData,
  percentiles,
  title = 'Client Version Breakdown',
  description = 'Duration statistics by execution client and version',
  showBlobCount = false,
  noCard = false,
  compactClient = false,
  hideObservations = false,
  hideRange = false,
  hideActive = false,
  blobCountLabel = 'Avg Blobs',
  expandable = false,
  slot,
  durationStatusFilter,
}: ClientVersionBreakdownProps): JSX.Element {
  // Default sort by avgDuration ascending — fastest client first
  const [sortField, setSortField] = useState<SortField>('avgDuration');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  // Track which clients are expanded (for expandable mode)
  const [expandedClients, setExpandedClients] = useState<Set<string>>(() => new Set());

  // Track which client groups are expanded (for multi-version collapsing)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());

  // Cluster specs modal state
  const [clusterSpecsOpen, setClusterSpecsOpen] = useState(false);
  const [selectedCluster, setSelectedCluster] = useState<string | null>(null);

  const handleClusterClick = (clusterName: string): void => {
    setSelectedCluster(clusterName);
    setClusterSpecsOpen(true);
  };

  // Whether we have hourly data with true percentiles
  const hasHourlyData = hourlyData && hourlyData.length > 0;

  // Range percentiles keyed by client|version, with an empty version for all versions together
  const rangePercentiles = useMemo(() => {
    if (!percentiles) return null;
    const map = new Map<string, { p50: number; p95: number }>();
    percentiles.forEach(row => {
      // Build-line rows: the table shows each version and the client
      if (!row.meta_execution_version && row.meta_execution_build_line) return;
      const client = normalizeClientName(row.meta_execution_implementation ?? 'unknown');
      map.set(`${client}|${row.meta_execution_version ?? ''}`, {
        p50: row.p50_duration_ms ?? 0,
        p95: row.p95_duration_ms ?? 0,
      });
    });
    return map;
  }, [percentiles]);

  // Aggregate hourly data by client + version
  const hourlyAggregatedData = useMemo(() => {
    if (!hourlyData || hourlyData.length === 0) return new Map<string, AggregatedRow>();

    const map = new Map<
      string,
      {
        client: string;
        version: string;
        totalWeightedAvg: number;
        totalWeightedP50: number;
        totalWeightedP95: number;
        minDuration: number;
        maxDuration: number;
        totalObservations: number;
        totalWeightedBlobCount: number;
        firstSeen: number;
        lastSeen: number;
      }
    >();

    hourlyData.forEach(row => {
      const client = normalizeClientName(row.meta_execution_implementation ?? 'unknown');
      const version = row.meta_execution_version ?? 'unknown';
      const key = `${client}|${version}`;
      const obs = row.observation_count ?? 0;
      const minDur = row.min_duration_ms ?? 0;
      const maxDur = row.max_duration_ms ?? 0;
      const seenAt =
        row.hour_start_date_time ?? (row.day_start_date ? Date.parse(`${row.day_start_date}T00:00:00Z`) / 1000 : 0);

      const existing = map.get(key);
      if (existing) {
        existing.totalWeightedAvg += (row.avg_duration_ms ?? 0) * obs;
        existing.totalWeightedP50 += (row.p50_duration_ms ?? 0) * obs;
        existing.totalWeightedP95 += (row.p95_duration_ms ?? 0) * obs;
        if (minDur > 0 && (existing.minDuration === 0 || minDur < existing.minDuration)) {
          existing.minDuration = minDur;
        }
        if (maxDur > existing.maxDuration) {
          existing.maxDuration = maxDur;
        }
        existing.totalObservations += obs;
        existing.totalWeightedBlobCount += (row.avg_returned_count ?? 0) * obs;
        if (seenAt > existing.lastSeen) {
          existing.lastSeen = seenAt;
        }
        if (seenAt > 0 && (existing.firstSeen === 0 || seenAt < existing.firstSeen)) {
          existing.firstSeen = seenAt;
        }
      } else {
        map.set(key, {
          client,
          version,
          totalWeightedAvg: (row.avg_duration_ms ?? 0) * obs,
          totalWeightedP50: (row.p50_duration_ms ?? 0) * obs,
          totalWeightedP95: (row.p95_duration_ms ?? 0) * obs,
          minDuration: minDur,
          maxDuration: maxDur,
          totalObservations: obs,
          totalWeightedBlobCount: (row.avg_returned_count ?? 0) * obs,
          firstSeen: seenAt,
          lastSeen: seenAt,
        });
      }
    });

    // Convert to AggregatedRow format
    const result = new Map<string, AggregatedRow>();
    map.forEach((entry, key) => {
      if (entry.totalObservations > 0) {
        const range = rangePercentiles?.get(key);
        result.set(key, {
          client: entry.client,
          version: entry.version,
          avgDuration: entry.totalWeightedAvg / entry.totalObservations,
          p50Duration: rangePercentiles ? (range?.p50 ?? 0) : entry.totalWeightedP50 / entry.totalObservations,
          p95Duration: rangePercentiles ? (range?.p95 ?? 0) : entry.totalWeightedP95 / entry.totalObservations,
          minDuration: entry.minDuration,
          maxDuration: entry.maxDuration,
          observations: entry.totalObservations,
          avgBlobCount: entry.totalWeightedBlobCount / entry.totalObservations,
          firstSeen: entry.firstSeen,
          lastSeen: entry.lastSeen,
        });
      }
    });

    return result;
  }, [hourlyData, rangePercentiles]);

  // Aggregate per-slot data by client + version (fallback when no hourly data)
  const aggregatedData = useMemo(() => {
    // If we have hourly data, use that directly
    if (hasHourlyData) {
      return Array.from(hourlyAggregatedData.values());
    }

    // Fall back to per-slot data aggregation
    // When durationStatusFilter is set, duration is computed only from matching rows
    const map = new Map<
      string,
      {
        client: string;
        version: string;
        totalWeightedAvg: number;
        totalWeightedAvgObs: number; // observations for duration calc (may differ when filtered)
        minDuration: number;
        maxDuration: number;
        totalObservations: number;
        totalWeightedBlobCount: number;
        firstSeen: number;
        lastSeen: number;
      }
    >();

    data.forEach(row => {
      const client = normalizeClientName(row.meta_execution_implementation ?? 'unknown');
      const version = row.meta_execution_version ?? 'unknown';
      const key = `${client}|${version}`;
      const obs = row.observation_count ?? 0;
      const minDur = row.min_duration_ms ?? 0;
      const maxDur = row.max_duration_ms ?? 0;
      const seenAt = row.slot_start_date_time ?? 0;

      // Check if this row's status matches the filter for duration calculation
      const statusMatches = !durationStatusFilter || row.status?.toUpperCase() === durationStatusFilter.toUpperCase();

      const existing = map.get(key);
      if (existing) {
        // Only add to duration stats if status matches (or no filter)
        if (statusMatches) {
          existing.totalWeightedAvg += (row.avg_duration_ms ?? 0) * obs;
          existing.totalWeightedAvgObs += obs;
          if (minDur > 0 && (existing.minDuration === 0 || minDur < existing.minDuration)) {
            existing.minDuration = minDur;
          }
          if (maxDur > existing.maxDuration) {
            existing.maxDuration = maxDur;
          }
        }
        existing.totalObservations += obs;
        existing.totalWeightedBlobCount += (row.avg_returned_count ?? 0) * obs;
        if (seenAt > existing.lastSeen) {
          existing.lastSeen = seenAt;
        }
        if (seenAt > 0 && (existing.firstSeen === 0 || seenAt < existing.firstSeen)) {
          existing.firstSeen = seenAt;
        }
      } else {
        map.set(key, {
          client,
          version,
          totalWeightedAvg: statusMatches ? (row.avg_duration_ms ?? 0) * obs : 0,
          totalWeightedAvgObs: statusMatches ? obs : 0,
          minDuration: statusMatches ? minDur : 0,
          maxDuration: statusMatches ? maxDur : 0,
          totalObservations: obs,
          totalWeightedBlobCount: (row.avg_returned_count ?? 0) * obs,
          firstSeen: seenAt,
          lastSeen: seenAt,
        });
      }
    });

    // Convert to final format (no p50/p95 without hourly data)
    // avgDuration uses filtered observations (totalWeightedAvgObs), shows 0 if no matching status
    const result: AggregatedRow[] = [];
    map.forEach(entry => {
      if (entry.totalObservations > 0) {
        result.push({
          client: entry.client,
          version: entry.version,
          avgDuration: entry.totalWeightedAvgObs > 0 ? entry.totalWeightedAvg / entry.totalWeightedAvgObs : 0,
          p50Duration: 0,
          p95Duration: 0,
          minDuration: entry.minDuration,
          maxDuration: entry.maxDuration,
          observations: entry.totalObservations,
          avgBlobCount: entry.totalWeightedBlobCount / entry.totalObservations,
          firstSeen: entry.firstSeen,
          lastSeen: entry.lastSeen,
        });
      }
    });

    return result;
  }, [data, hasHourlyData, hourlyAggregatedData, durationStatusFilter]);

  // Group aggregated data by client. Multi-version clients get a synthetic summary row
  // aggregating all versions over the period; expanding lists each version newest-first.
  const clientGroupedData = useMemo(() => {
    const clientMap = new Map<string, AggregatedRow[]>();

    for (const row of aggregatedData) {
      const existing = clientMap.get(row.client);
      if (existing) {
        existing.push(row);
      } else {
        clientMap.set(row.client, [row]);
      }
    }

    const result: ClientGroupedRow[] = [];

    clientMap.forEach(versions => {
      const sorted = [...versions].sort((a, b) => b.lastSeen - a.lastSeen || b.observations - a.observations);
      const [newest] = sorted;
      if (!newest) return;

      if (sorted.length === 1) {
        result.push({
          ...newest,
          versions: [],
          versionCount: 1,
        });
        return;
      }

      const summary = sorted.reduce(
        (acc, v) => {
          const durationObs = v.avgDuration > 0 ? v.observations : 0;
          acc.totalWeightedAvg += v.avgDuration * durationObs;
          acc.totalWeightedP50 += v.p50Duration * durationObs;
          acc.totalWeightedP95 += v.p95Duration * durationObs;
          acc.durationObs += durationObs;
          if (v.minDuration > 0 && (acc.minDuration === 0 || v.minDuration < acc.minDuration)) {
            acc.minDuration = v.minDuration;
          }
          if (v.maxDuration > acc.maxDuration) {
            acc.maxDuration = v.maxDuration;
          }
          acc.observations += v.observations;
          acc.totalWeightedBlobCount += (v.avgBlobCount ?? 0) * v.observations;
          if (v.firstSeen > 0 && (acc.firstSeen === 0 || v.firstSeen < acc.firstSeen)) {
            acc.firstSeen = v.firstSeen;
          }
          return acc;
        },
        {
          totalWeightedAvg: 0,
          totalWeightedP50: 0,
          totalWeightedP95: 0,
          durationObs: 0,
          minDuration: 0,
          maxDuration: 0,
          observations: 0,
          totalWeightedBlobCount: 0,
          firstSeen: 0,
        }
      );

      const allVersions = rangePercentiles?.get(`${newest.client}|`);
      result.push({
        client: newest.client,
        version: newest.version,
        avgDuration: summary.durationObs > 0 ? summary.totalWeightedAvg / summary.durationObs : 0,
        p50Duration: rangePercentiles
          ? (allVersions?.p50 ?? 0)
          : summary.durationObs > 0
            ? summary.totalWeightedP50 / summary.durationObs
            : 0,
        p95Duration: rangePercentiles
          ? (allVersions?.p95 ?? 0)
          : summary.durationObs > 0
            ? summary.totalWeightedP95 / summary.durationObs
            : 0,
        minDuration: summary.minDuration,
        maxDuration: summary.maxDuration,
        observations: summary.observations,
        avgBlobCount: summary.observations > 0 ? summary.totalWeightedBlobCount / summary.observations : 0,
        firstSeen: summary.firstSeen,
        lastSeen: newest.lastSeen,
        versions: sorted,
        versionCount: sorted.length,
      });
    });

    return result;
  }, [aggregatedData, rangePercentiles]);

  // Calculate max avg duration for color scaling
  const maxAvgDuration = useMemo(() => {
    return Math.max(...aggregatedData.map(r => r.avgDuration), 0);
  }, [aggregatedData]);

  // Whether the data carries timestamps for an Active column
  const hasActivity = !hideActive && aggregatedData.some(r => r.lastSeen > 0);
  const bucketSeconds = hourlyData?.some(r => r.day_start_date) ? 86400 : 3600;

  // Sort grouped data (one row per client, showing primary version)
  const sortedData = useMemo(() => {
    return [...clientGroupedData].sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case 'client':
          comparison = a.client.localeCompare(b.client);
          break;
        case 'version':
          comparison = a.version.localeCompare(b.version);
          break;
        case 'active':
          comparison = a.lastSeen - b.lastSeen || a.firstSeen - b.firstSeen;
          break;
        case 'avgDuration':
          comparison = a.avgDuration - b.avgDuration;
          break;
        case 'p50Duration':
          comparison = a.p50Duration - b.p50Duration;
          break;
        case 'p95Duration':
          comparison = a.p95Duration - b.p95Duration;
          break;
        case 'observations':
          comparison = a.observations - b.observations;
          break;
        case 'avgBlobCount':
          comparison = (a.avgBlobCount ?? 0) - (b.avgBlobCount ?? 0);
          break;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [clientGroupedData, sortField, sortDirection]);

  const handleSort = (field: SortField): void => {
    if (sortField === field) {
      setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const headerClass =
    'cursor-pointer select-none px-2 py-3 text-left text-sm font-semibold text-foreground hover:text-accent transition-colors sm:px-3';

  if (aggregatedData.length === 0) {
    const emptyContent = (
      <>
        <div className="flex h-50 items-center justify-center text-muted">No client version data available</div>
      </>
    );

    if (noCard) {
      return <div>{emptyContent}</div>;
    }

    return (
      <Card title={title} subtitle={description}>
        {emptyContent}
      </Card>
    );
  }

  const tableContent = (
    <>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-border">
          <thead className="bg-surface">
            <tr>
              <th className={clsx(headerClass, 'sm:pl-4')} onClick={() => handleSort('client')}>
                Client
                <SortIcon field="client" sortField={sortField} sortDirection={sortDirection} />
              </th>
              <th className={headerClass} onClick={() => handleSort('version')}>
                Version
                <SortIcon field="version" sortField={sortField} sortDirection={sortDirection} />
              </th>
              {hasActivity && (
                <th className={headerClass} onClick={() => handleSort('active')}>
                  Active
                  <SortIcon field="active" sortField={sortField} sortDirection={sortDirection} />
                </th>
              )}
              <th className={clsx(headerClass, 'text-right')} onClick={() => handleSort('avgDuration')}>
                Avg (ms)
                <SortIcon field="avgDuration" sortField={sortField} sortDirection={sortDirection} />
              </th>
              {hasHourlyData && (
                <th className={clsx(headerClass, 'text-right')} onClick={() => handleSort('p50Duration')}>
                  P50 (ms)
                  <SortIcon field="p50Duration" sortField={sortField} sortDirection={sortDirection} />
                </th>
              )}
              {hasHourlyData && (
                <th className={clsx(headerClass, 'text-right')} onClick={() => handleSort('p95Duration')}>
                  P95 (ms)
                  <SortIcon field="p95Duration" sortField={sortField} sortDirection={sortDirection} />
                </th>
              )}
              {!hideRange && <th className={clsx(headerClass, 'text-right')}>Range</th>}
              {showBlobCount && (
                <th className={clsx(headerClass, 'text-right')} onClick={() => handleSort('avgBlobCount')}>
                  {blobCountLabel}
                  <SortIcon field="avgBlobCount" sortField={sortField} sortDirection={sortDirection} />
                </th>
              )}
              {!hideObservations && (
                <th className={clsx(headerClass, 'pr-4 text-right')} onClick={() => handleSort('observations')}>
                  Observations
                  <SortIcon field="observations" sortField={sortField} sortDirection={sortDirection} />
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-surface">
            {sortedData.map(row => {
              const isGroupExpanded = expandedGroups.has(row.client);
              const hasMultipleVersions = row.versionCount > 1;
              const rowKey = `${row.client}-${row.version}`;
              const isNodeExpanded = expandedClients.has(rowKey);
              const canExpandNode = expandable && slot !== undefined;
              const colCount =
                3 +
                (hasActivity ? 1 : 0) +
                (hasHourlyData ? 2 : 0) +
                (hideRange ? 0 : 1) +
                (showBlobCount ? 1 : 0) +
                (hideObservations ? 0 : 1);

              const handlePrimaryRowClick = (): void => {
                if (hasMultipleVersions) {
                  setExpandedGroups(prev => {
                    const next = new Set(prev);
                    if (next.has(row.client)) {
                      next.delete(row.client);
                    } else {
                      next.add(row.client);
                    }
                    return next;
                  });
                } else if (canExpandNode) {
                  setExpandedClients(prev => {
                    const next = new Set(prev);
                    if (next.has(rowKey)) {
                      next.delete(rowKey);
                    } else {
                      next.add(rowKey);
                    }
                    return next;
                  });
                }
              };

              const isClickable = hasMultipleVersions || canExpandNode;
              const showChevron = hasMultipleVersions || canExpandNode;
              const chevronExpanded = hasMultipleVersions ? isGroupExpanded : isNodeExpanded;

              const renderMetricCells = (metricRow: AggregatedRow): JSX.Element => (
                <>
                  {hasActivity && (
                    <td className="px-2 py-3 sm:px-3">
                      {metricRow.lastSeen > 0 ? (
                        <span
                          className="text-sm whitespace-nowrap text-muted"
                          title={`Active ${formatActiveRange(metricRow.firstSeen, metricRow.lastSeen, bucketSeconds)} (within the selected range)`}
                        >
                          {formatActiveWindow(metricRow.firstSeen, metricRow.lastSeen, bucketSeconds)}
                        </span>
                      ) : (
                        <span className="text-sm text-muted">-</span>
                      )}
                    </td>
                  )}
                  <td className="px-2 py-3 text-right sm:px-3">
                    {metricRow.avgDuration > 0 ? (
                      <span
                        className={clsx(
                          'text-sm font-medium',
                          getDurationColorClass(metricRow.avgDuration, maxAvgDuration)
                        )}
                      >
                        {metricRow.avgDuration.toFixed(1)}
                      </span>
                    ) : (
                      <span className="text-sm text-muted">-</span>
                    )}
                  </td>
                  {hasHourlyData && (
                    <td className="px-2 py-3 text-right sm:px-3">
                      {metricRow.p50Duration > 0 ? (
                        <span
                          className={clsx(
                            'text-sm font-medium',
                            getDurationColorClass(metricRow.p50Duration, maxAvgDuration)
                          )}
                        >
                          {metricRow.p50Duration.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-sm text-muted">-</span>
                      )}
                    </td>
                  )}
                  {hasHourlyData && (
                    <td className="px-2 py-3 text-right sm:px-3">
                      {metricRow.p95Duration > 0 ? (
                        <span
                          className={clsx(
                            'text-sm font-medium',
                            getDurationColorClass(metricRow.p95Duration, maxAvgDuration)
                          )}
                        >
                          {metricRow.p95Duration.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-sm text-muted">-</span>
                      )}
                    </td>
                  )}
                  {!hideRange && (
                    <td className="px-2 py-3 text-right sm:px-3">
                      {metricRow.maxDuration > 0 ? (
                        <span className="text-sm text-muted">
                          {metricRow.minDuration.toFixed(0)} – {metricRow.maxDuration.toFixed(0)} ms
                        </span>
                      ) : (
                        <span className="text-sm text-muted">-</span>
                      )}
                    </td>
                  )}
                  {showBlobCount && (
                    <td className="px-2 py-3 text-right sm:px-3">
                      <span className="text-sm text-muted">{(metricRow.avgBlobCount ?? 0).toFixed(1)}</span>
                    </td>
                  )}
                  {!hideObservations && (
                    <td className="py-3 pr-4 pl-3 text-right">
                      <span className="text-sm text-muted">{metricRow.observations.toLocaleString()}</span>
                    </td>
                  )}
                </>
              );

              return (
                <React.Fragment key={row.client}>
                  {/* Primary row */}
                  <tr
                    className={clsx(
                      'transition-colors hover:bg-background',
                      isClickable && 'cursor-pointer',
                      chevronExpanded && 'bg-background'
                    )}
                    onClick={handlePrimaryRowClick}
                  >
                    <td className="px-2 py-3 sm:pr-3 sm:pl-4">
                      <div className="flex items-center gap-2" title={row.client}>
                        {showChevron && (
                          <ChevronRightIcon
                            className={clsx('size-4 text-muted transition-transform', chevronExpanded && 'rotate-90')}
                          />
                        )}
                        <ClientLogo client={row.client} size={compactClient ? 24 : 20} noLink />
                        {!compactClient && <span className="text-sm font-medium text-foreground">{row.client}</span>}
                      </div>
                    </td>
                    <td className="px-2 py-3 sm:px-3">
                      {hasMultipleVersions ? (
                        <span title={`Aggregate across ${row.versionCount} versions for the selected period`}>
                          <Badge variant="flat" size="small">
                            {row.versionCount} versions
                          </Badge>
                        </span>
                      ) : (
                        <span className="block min-w-20 font-mono text-sm text-muted max-sm:wrap-anywhere">
                          {row.version}
                        </span>
                      )}
                    </td>
                    {renderMetricCells(row)}
                  </tr>

                  {/* Per-node expansion for single-version clients */}
                  {!hasMultipleVersions && isNodeExpanded && slot !== undefined && (
                    <ExpandedRowContent
                      slot={slot}
                      client={row.client}
                      colSpan={colCount}
                      onClusterClick={handleClusterClick}
                    />
                  )}

                  {/* Group expansion: per-version sub-rows, newest first */}
                  {hasMultipleVersions &&
                    isGroupExpanded &&
                    row.versions.map(subRow => {
                      const subRowKey = `${subRow.client}-${subRow.version}`;
                      const isSubNodeExpanded = expandedClients.has(subRowKey);

                      const handleSubRowClick = (): void => {
                        if (!canExpandNode) return;
                        setExpandedClients(prev => {
                          const next = new Set(prev);
                          if (next.has(subRowKey)) {
                            next.delete(subRowKey);
                          } else {
                            next.add(subRowKey);
                          }
                          return next;
                        });
                      };

                      return (
                        <React.Fragment key={subRowKey}>
                          <tr
                            className={clsx(
                              'bg-background-50 transition-colors hover:bg-background',
                              canExpandNode && 'cursor-pointer',
                              isSubNodeExpanded && 'bg-background'
                            )}
                            onClick={handleSubRowClick}
                          >
                            <td className="border-l-2 border-primary-30 py-3 pr-2 pl-6 sm:pr-3 sm:pl-10">
                              <div className="flex items-center gap-2">
                                {canExpandNode && (
                                  <ChevronRightIcon
                                    className={clsx(
                                      'size-4 text-muted transition-transform',
                                      isSubNodeExpanded && 'rotate-90'
                                    )}
                                  />
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-3 sm:px-3">
                              <span className="block min-w-20 font-mono text-sm text-muted max-sm:wrap-anywhere">
                                {subRow.version}
                              </span>
                            </td>
                            {renderMetricCells(subRow)}
                          </tr>
                          {isSubNodeExpanded && slot !== undefined && (
                            <ExpandedRowContent
                              slot={slot}
                              client={subRow.client}
                              version={subRow.version}
                              colSpan={colCount}
                              onClusterClick={handleClusterClick}
                            />
                          )}
                        </React.Fragment>
                      );
                    })}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );

  if (noCard) {
    return (
      <>
        <div>{tableContent}</div>
        <ClusterSpecsModal
          open={clusterSpecsOpen}
          onClose={() => setClusterSpecsOpen(false)}
          clusterName={selectedCluster}
        />
      </>
    );
  }

  return (
    <>
      <Card title={title} subtitle={description}>
        {tableContent}
      </Card>
      <ClusterSpecsModal
        open={clusterSpecsOpen}
        onClose={() => setClusterSpecsOpen(false)}
        clusterName={selectedCluster}
      />
    </>
  );
}

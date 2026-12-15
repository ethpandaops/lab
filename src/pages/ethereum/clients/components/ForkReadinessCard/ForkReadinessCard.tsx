import type { JSX, ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { Card } from '@/components/Layout/Card';
import { Badge } from '@/components/Elements/Badge';
import type { DimClientRelease, FctNodeActiveLast24h } from '@/api/types.gen';
import { meetsMinVersion } from '@/utils/version';
import {
  CENSUS_TABLES,
  RESOLVED_STATUSES,
  type FctPeerCountByElClientDaily,
} from '@/pages/ethereum/clients/api/client-models';
import { useCensus } from '@/pages/ethereum/clients/hooks/useCensus';
import { ANGLE_COLORS } from '@/pages/ethereum/clients/utils/angle-colors';
import { sum } from '@/pages/ethereum/clients/utils/census';
import type { ClientLayer } from '@/pages/ethereum/clients/utils/client-share';
import {
  checkedVersion,
  displayVersion,
  formatShareRange,
  type VersionCount,
} from '@/pages/ethereum/clients/utils/client-versions';
import type { ForkRequirement } from '@/pages/ethereum/clients/utils/fork-requirements';

export interface ForkReadinessCardProps {
  client: string;
  layer: ClientLayer;
  fork: string;
  /** The fork's minimum version for the client, when the config sets one */
  requirement?: ForkRequirement;
  /** Version counts over the last 24 hours */
  blocks: VersionCount[];
  /** Xatu nodes running the client, active in the last 24 hours */
  nodes: FctNodeActiveLast24h[];
  releases: DimClientRelease[];
  /** Version the page is about, checked against the minimum */
  version?: string;
}

/** A readiness label after a swatch of its angle's colour */
function AngleLabel({ color, children }: { color: string; children: ReactNode }): JSX.Element {
  return (
    <dt className="flex items-start gap-1.5 text-xs/5 text-muted">
      <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span>{children}</span>
    </dt>
  );
}

/** Formats a share, or a dash when nothing was counted */
function formatShare(part: number, total: number): string {
  return total > 0 ? `${((part / total) * 100).toFixed(1)}%` : '-';
}

/**
 * Whether a client is ready for a fork: its minimum version from the network config, and how many of its proposed
 * blocks, P2P peers on the latest full census day and Xatu nodes already run it or newer. P2P peers count only when
 * their build resolved to a release; peers that advertise no version could run any, so they make the share a range.
 */
export function ForkReadinessCard({
  client,
  layer,
  fork,
  requirement,
  blocks,
  nodes,
  releases,
  version,
}: ForkReadinessCardProps): JSX.Element {
  const peers = useCensus<FctPeerCountByElClientDaily>(
    layer === 'consensus' ? CENSUS_TABLES.clPeers : CENSUS_TABLES.elPeers,
    requirement ? { client_eq: client } : null
  );
  const forkLink = (
    <Link to="/ethereum/forks/$fork" params={{ fork }} className="font-medium text-primary capitalize hover:underline">
      {fork}
    </Link>
  );

  if (!requirement) {
    return (
      <Card rounded title={<span className="flex items-center gap-1">{forkLink} readiness</span>}>
        <p className="text-sm/6 text-muted">This fork sets no minimum version for this client.</p>
      </Card>
    );
  }

  const recent = blocks.filter(block => checkedVersion(block, requirement.minVersion));
  const recentTotal = recent.reduce((sum, row) => sum + row.count, 0);
  const readyBlocks = recent
    .filter(block => meetsMinVersion(block.version!, requirement.minVersion))
    .reduce((sum, row) => sum + row.count, 0);
  const nodeVersions = nodes.map(node =>
    displayVersion(layer === 'consensus' ? node.meta_consensus_version : undefined, releases)
  );
  const countedNodes = nodeVersions.filter(Boolean);
  const readyNodes = countedNodes.filter(nodeVersion => meetsMinVersion(nodeVersion, requirement.minVersion)).length;
  const versionReady = version ? meetsMinVersion(version, requirement.minVersion) : undefined;
  const resolvedPeers = peers.latest.filter(
    row =>
      RESOLVED_STATUSES.has(row.release_status ?? '') &&
      checkedVersion({ version: row.version, status: row.release_status }, requirement.minVersion)
  );
  const readyPeers = sum(
    resolvedPeers.filter(row => meetsMinVersion(row.version!, requirement.minVersion)),
    row => row.peer_count
  );
  // Peers that advertise no version, or run a development build below the minimum, could already carry the fork
  const hiddenPeers = sum(
    peers.latest.filter(
      row =>
        !row.version ||
        (row.release_status === 'commit_untagged' &&
          !checkedVersion({ version: row.version, status: row.release_status }, requirement.minVersion))
    ),
    row => row.peer_count
  );
  const countedPeers = sum(resolvedPeers, row => row.peer_count) + hiddenPeers;

  return (
    <Card
      rounded
      title={<span className="flex items-center gap-1">{forkLink} readiness</span>}
      actions={
        <Link to="/ethereum/forks/$fork" params={{ fork }} className="text-sm text-primary hover:underline">
          All clients
        </Link>
      }
    >
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <div>
          <dt className="text-xs/5 text-muted">Minimum version</dt>
          <dd className="font-mono text-sm/6 font-medium text-foreground">{requirement.minVersion}</dd>
        </div>
        {version && (
          <div>
            <dt className="text-xs/5 text-muted">This version</dt>
            <dd>
              <Badge color={versionReady ? 'green' : 'red'} size="small" variant="flat">
                {versionReady ? 'Ready' : 'Below minimum'}
              </Badge>
            </dd>
          </div>
        )}
        <div>
          <AngleLabel color={ANGLE_COLORS.blocks}>Blocks on a ready version, last 24h</AngleLabel>
          <dd className="text-sm/6 font-medium text-foreground tabular-nums">
            {formatShare(readyBlocks, recentTotal)}
          </dd>
        </div>
        <div>
          <AngleLabel color={ANGLE_COLORS.peers}>
            P2P peers on a ready version{peers.day ? `, ${peers.day}` : ''}
          </AngleLabel>
          <dd className="text-sm/6 font-medium text-foreground tabular-nums">
            {peers.isLoading
              ? '…'
              : formatShareRange(
                  countedPeers > 0 ? (readyPeers / countedPeers) * 100 : null,
                  hiddenPeers > 0 ? ((readyPeers + hiddenPeers) / countedPeers) * 100 : undefined
                )}
          </dd>
        </div>
        <div>
          <AngleLabel color={ANGLE_COLORS.xatu}>Xatu nodes on a ready version, last 24h</AngleLabel>
          <dd className="text-sm/6 font-medium text-foreground tabular-nums">
            {layer === 'consensus' ? formatShare(readyNodes, countedNodes.length) : '-'}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

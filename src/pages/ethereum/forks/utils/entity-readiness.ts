import type { IntBlockGraffitiRelease } from '@/api/types.gen';
import { normalizeClientName } from '@/utils/ethereum';
import { meetsMinVersion } from '@/utils/version';

export type ClientLayer = 'consensus' | 'execution';

/** A fork's minimum version per normalised client name, for each layer */
export type ForkMinVersions = Record<ClientLayer, ReadonlyMap<string, string>>;

/** Statuses whose version is a tagged release, so a version below the minimum is that release */
const TAGGED_STATUSES: ReadonlySet<string> = new Set(['commit_match', 'commit_mismatch', 'version_match']);

/** A client version below the fork's minimum, with the version it needs */
export interface BehindVersion {
  layer: ClientLayer;
  client: string;
  version: string;
  needs: string;
}

/** A block's graffiti checked against the fork's minimum versions on both layers */
export interface CheckedBlock {
  /** Slot start (unix seconds) */
  time: number;
  proposerIndex: number;
  entity?: string;
  /** below: a layer runs a tagged release under its minimum; ready: a layer is checked and none is below */
  status: 'ready' | 'below' | 'unknown';
  behind: BehindVersion[];
}

/**
 * Checks one layer's graffiti client against its minimum. Only tagged releases count as below it: a development
 * build of an older release (commit_untagged) may already carry the fork, so it stays unknown.
 */
function checkLayer(
  layer: ClientLayer,
  rawClient: string | undefined,
  version: string | undefined,
  status: string | undefined,
  minVersions: ForkMinVersions
): { result: 'ready' | 'below' | 'unknown'; behind?: BehindVersion } {
  const client = normalizeClientName(rawClient ?? '');
  const minVersion = minVersions[layer].get(client);
  if (!client || client === 'unknown' || !minVersion || !version) return { result: 'unknown' };
  if (status !== 'commit_untagged' && !TAGGED_STATUSES.has(status ?? '')) return { result: 'unknown' };
  if (meetsMinVersion(version, minVersion)) return { result: 'ready' };
  if (status === 'commit_untagged') return { result: 'unknown' };
  return { result: 'below', behind: { layer, client, version, needs: minVersion } };
}

/**
 * Checks a block's consensus and execution clients against the fork's minimum versions.
 */
export function checkBlock(row: IntBlockGraffitiRelease, minVersions: ForkMinVersions): CheckedBlock {
  const layers = [
    checkLayer(
      'consensus',
      row.consensus_client,
      row.consensus_client_version,
      row.consensus_client_release_status,
      minVersions
    ),
    checkLayer(
      'execution',
      row.execution_client,
      row.execution_client_version,
      row.execution_client_release_status,
      minVersions
    ),
  ];
  const behind = layers.flatMap(layer => (layer.behind ? [layer.behind] : []));
  return {
    time: row.slot_start_date_time ?? 0,
    proposerIndex: row.proposer_index ?? 0,
    entity: row.entity || undefined,
    status: behind.length > 0 ? 'below' : layers.some(layer => layer.result === 'ready') ? 'ready' : 'unknown',
    behind,
  };
}

/** A version below the minimum and how many of a group's blocks ran it */
export interface BehindCount extends BehindVersion {
  blocks: number;
}

/** A group of proposers, an entity or one unlabeled withdrawal address, with blocks below the minimum */
export interface ReachOutGroup {
  key: string;
  blocks: number;
  /** Blocks with a checked client: below the minimum or ready */
  known: number;
  below: number;
  /** Below-minimum blocks since the recent cut-off */
  belowRecent: number;
  /** Slot time of the latest below-minimum block (unix seconds) */
  lastBelow: number;
  /** Ready blocks after the latest below-minimum one */
  readySince: number;
  behind: BehindCount[];
  proposers: number[];
}

/**
 * Groups checked blocks by `groupOf` and keeps the groups with any block below the minimum, with how many of their
 * blocks lag, how recently, and which versions.
 */
export function toReachOutGroups(
  blocks: CheckedBlock[],
  groupOf: (block: CheckedBlock) => string,
  recentSince: number
): ReachOutGroup[] {
  const byKey = new Map<string, CheckedBlock[]>();
  for (const block of blocks) {
    const key = groupOf(block);
    byKey.set(key, [...(byKey.get(key) ?? []), block]);
  }
  const groups: ReachOutGroup[] = [];
  for (const [key, list] of byKey) {
    const belowBlocks = list.filter(block => block.status === 'below');
    if (belowBlocks.length === 0) continue;
    const lastBelow = Math.max(...belowBlocks.map(block => block.time));
    const behind = new Map<string, BehindCount>();
    for (const version of belowBlocks.flatMap(block => block.behind)) {
      const id = `${version.layer}:${version.client}@${version.version}`;
      const entry = behind.get(id) ?? { ...version, blocks: 0 };
      entry.blocks += 1;
      behind.set(id, entry);
    }
    groups.push({
      key,
      blocks: list.length,
      known: list.filter(block => block.status !== 'unknown').length,
      below: belowBlocks.length,
      belowRecent: belowBlocks.filter(block => block.time >= recentSince).length,
      lastBelow,
      readySince: list.filter(block => block.status === 'ready' && block.time > lastBelow).length,
      behind: [...behind.values()].sort((a, b) => b.blocks - a.blocks || a.client.localeCompare(b.client)),
      proposers: [...new Set(list.map(block => block.proposerIndex))].sort((a, b) => a - b),
    });
  }
  return groups;
}

/** How much of a group lags: every checked block, most, some or a few */
export function laggingLabel(below: number, known: number): 'All' | 'Most' | 'Some' | 'A few' {
  if (below >= known) return 'All';
  if (below / known >= 0.5) return 'Most';
  if (below / known >= 0.2) return 'Some';
  return 'A few';
}

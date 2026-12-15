import type { IntBlockGraffitiRelease } from '@/api/types.gen';
import type { ClientLayer } from '@/pages/ethereum/clients/utils/client-share';
import { normalizeClientName } from '@/utils/ethereum';
import { meetsMinVersion } from '@/utils/version';

/** A fork's minimum version per normalised client name, for each layer */
export type ForkMinVersions = Record<ClientLayer, ReadonlyMap<string, string>>;

/** Statuses whose version is a tagged release, so a version below the minimum is that release */
const TAGGED_STATUSES: ReadonlySet<string> = new Set(['commit_match', 'commit_mismatch', 'version_match']);

/** A client version below the fork's minimum, with the version it needs */
interface BehindVersion {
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
  status: LayerResult;
  behind: BehindVersion[];
}

type LayerResult = 'ready' | 'below' | 'unknown';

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
): { result: LayerResult; behind?: BehindVersion } {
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
  const [consensus, execution] = [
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
  const behind = [consensus, execution].flatMap(layer => (layer.behind ? [layer.behind] : []));
  return {
    time: row.slot_start_date_time ?? 0,
    proposerIndex: row.proposer_index ?? 0,
    entity: row.entity || undefined,
    status:
      behind.length > 0 ? 'below' : consensus.result === 'ready' || execution.result === 'ready' ? 'ready' : 'unknown',
    behind,
  };
}

/** A version below the minimum and how many of a group's blocks ran it */
interface BehindCount extends BehindVersion {
  blocks: number;
}

/** A group of proposers, an entity or one unlabeled withdrawal address, with blocks below the minimum */
export interface ReachOutGroup {
  key: string;
  blocks: number;
  /** Blocks with a checked client: below the minimum or ready */
  known: number;
  below: number;
  /** Slot time of the latest below-minimum block (unix seconds) */
  lastBelow: number;
  behind: BehindCount[];
}

/** Labels dora gives one operator under different names, by lowercase label */
const ENTITY_ALIASES: Record<string, string> = { ssvlabs: 'ssv' };

/**
 * The key an entity label groups under: lowercase, so dora's range and depositor labels for one operator, such as
 * "lodestar" and "Lodestar", land together, and aliased the same way.
 */
export function entityKey(entity: string): string {
  const lower = entity.trim().toLowerCase();
  return ENTITY_ALIASES[lower] ?? lower;
}

/**
 * Groups checked blocks by `groupOf`, leaving out blocks it returns no key for, and keeps the groups with any block
 * below the minimum, with how many of their blocks lag, when the last did, and which versions.
 */
export function toReachOutGroups(
  blocks: CheckedBlock[],
  groupOf: (block: CheckedBlock) => string | undefined
): ReachOutGroup[] {
  const byKey = new Map<string, CheckedBlock[]>();
  for (const block of blocks) {
    const key = groupOf(block);
    if (key !== undefined) byKey.set(key, [...(byKey.get(key) ?? []), block]);
  }
  const groups: ReachOutGroup[] = [];
  for (const [key, list] of byKey) {
    const belowBlocks = list.filter(block => block.status === 'below');
    if (belowBlocks.length === 0) continue;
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
      lastBelow: Math.max(...belowBlocks.map(block => block.time)),
      behind: [...behind.values()].sort((a, b) => b.blocks - a.blocks || a.client.localeCompare(b.client)),
    });
  }
  return groups;
}

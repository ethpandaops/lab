import type { DimValidatorLabel } from '@/api/types.gen';
import type { EntityGroup } from '@/pages/ethereum/entities/constants';

/** The label validators without one for a role carry */
export const UNATTRIBUTED = 'unknown';

/** Entities that bucket unrelated validators rather than name an operator; left out of concentration figures */
export const AGGREGATE_ENTITIES = new Set(['unknown', 'solo_stakers']);

/** A whale cluster's label: whale_ and its withdrawal address, or the start of one in a retired name */
const WHALE = /^whale_(0x[0-9a-f]+)$/i;
/** A Rocket Pool node operator's label: its node address */
const ROCKET_POOL_NODE = /^rocket-pool\/node\/(0x[0-9a-f]{40})$/i;

const shortAddress = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;

/**
 * A label as people read it: its display name, "Whale 0xc7b9…250f" for a whale cluster and "Rocket Pool node 0x1a2b…3c4d"
 * for a Rocket Pool node that have none of their own, and "Unattributed" for validators without a label.
 */
export function formatLabel(id: string, displayName?: string): string {
  if (id === UNATTRIBUTED) return 'Unattributed';
  if (displayName && displayName !== id) return displayName;
  const address = WHALE.exec(id)?.[1];
  if (address) return address.length === 42 ? `Whale ${shortAddress(address)}` : `Whale ${address}…`;
  const node = ROCKET_POOL_NODE.exec(id)?.[1];
  if (node) return `Rocket Pool node ${shortAddress(node)}`;
  return displayName || id;
}

/** A label's name as people read it, from the labels loaded for its role */
export function labelName(labels: ReadonlyMap<string, DimValidatorLabel>, id: string): string {
  return formatLabel(id, labels.get(id)?.display_name);
}

const loadedNames = new Map<string, string>();

/** An entity or operator page's name for its title and breadcrumb: the display name once the page has loaded it */
export function entityPageName(entity: string, group: EntityGroup = 'entity'): string {
  return loadedNames.get(`${group}:${entity}`) ?? formatLabel(entity);
}

/** Records a loaded display name; true when it changes what `entityPageName` returns */
export function setEntityPageName(entity: string, displayName: string, group: EntityGroup = 'entity'): boolean {
  const key = `${group}:${entity}`;
  if (loadedNames.get(key) === displayName) return false;
  loadedNames.set(key, displayName);
  return true;
}

/** A table column's accessor and sort that keep the Unattributed row last whichever way the column sorts */
export function unattributedLast<T, V>(
  id: (row: T) => string,
  value: (row: T) => V
): { accessorFn: (row: T) => V | undefined; sortUndefined: 'last' } {
  return { accessorFn: row => (id(row) === UNATTRIBUTED ? undefined : value(row)), sortUndefined: 'last' };
}

/** Rows with the Unattributed one moved to the end */
export const withUnattributedLast = <T>(rows: T[], id: (row: T) => string): T[] => [
  ...rows.filter(row => id(row) !== UNATTRIBUTED),
  ...rows.filter(row => id(row) === UNATTRIBUTED),
];

/** Where a label comes from, in plain words */
const LABEL_SOURCE_NAMES: Readonly<Record<string, string>> = {
  stakalytics: 'Stakalytics',
  rocketpool: 'Rocket Pool registry',
  cartographoor: 'Testnet node name',
  dora: 'Dora validator name',
  address_seed: 'Known withdrawal address',
  address_match: 'Matching withdrawal address',
  whale_cluster: 'Shared withdrawal address',
};

/** How a label is known, in plain words */
const LABEL_BASIS_NAMES: Readonly<Record<string, string>> = {
  derived: 'derived from onchain data',
  asserted: 'self-reported',
  inferred: 'inferred',
  legacy: 'from an earlier label list',
};

/** Where the label comes from and how it is known, such as "Stakalytics, self-reported"; undefined without a source */
export function labelSourceText(label?: Pick<DimValidatorLabel, 'source' | 'basis'>): string | undefined {
  if (!label?.source) return undefined;
  const source = LABEL_SOURCE_NAMES[label.source] ?? label.source;
  const basis = label.basis && (LABEL_BASIS_NAMES[label.basis] ?? label.basis);
  return basis ? `${source}, ${basis}` : source;
}

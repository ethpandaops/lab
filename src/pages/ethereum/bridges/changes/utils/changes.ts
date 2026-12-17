import type { FctBridgeContractChange } from '@/api/types.gen';
import { BRIDGE_CHAIN_IDS, CHANGE_TYPES, type BridgeChain, type ChangeType } from '@/pages/ethereum/bridges/constants';
import { coversChain } from '@/pages/ethereum/bridges/utils/bridges';

/** Roles named first when a sentence lists only some of the contracts it covers */
const ROLE_ORDER = [
  'portal',
  'eth_lockbox',
  'bridge',
  'rollup',
  'dispute_game_factory',
  'anchor_state_registry',
  'system_config',
  'outbox',
  'inbox',
  'sequencer_inbox',
  'l1_standard_bridge',
  'superchain_config',
];

export interface ChangeEvent {
  transactionHash: string;
  /** Unix seconds */
  time: number;
  chains: string[];
  types: ChangeType[];
  sentence: string;
}

const LISTED = 3;

/** "A", "A and B", "A, B and C" */
function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The distinct labels of `rows`, most important role first */
function labels(rows: FctBridgeContractChange[]): string[] {
  const rank = (role: string | undefined): number => {
    const index = ROLE_ORDER.indexOf(role ?? '');
    return index < 0 ? ROLE_ORDER.length : index;
  };
  return [
    ...new Set(
      [...rows].sort((a, b) => rank(a.role) - rank(b.role)).map(row => row.label || row.address || 'Unlisted contract')
    ),
  ];
}

/**
 * The contracts of `rows` around a verb: "OptimismPortal and SystemConfig upgraded", or past three, "11 contracts
 * upgraded, including OptimismPortal, ETHLockbox and SystemConfig"
 */
function contracts(rows: FctBridgeContractChange[], phrase: (subject: string) => string): string {
  const names = labels(rows);
  const count = new Set(rows.map(row => row.address)).size;
  return count > LISTED || count > names.length
    ? `${phrase(`${count} contracts`)}, including ${list(names.slice(0, LISTED))}`
    : phrase(list(names));
}

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';

/**
 * Whether a proxy got its first implementation, rather than replacing one. Only the proxy slot reads carry the
 * previous implementation; upgrade events such as a factory setting a game implementation leave it empty.
 */
const isDeploy = (row: FctBridgeContractChange): boolean =>
  !!row.event_name?.endsWith('_slot_set') && (!row.previous_value || row.previous_value === ZERO_ADDRESS);

/**
 * Owner and admin changes that end where they started within the transaction, such as a re-initialization that sets
 * the same owner again
 */
function isNoOp(row: FctBridgeContractChange, group: FctBridgeContractChange[]): boolean {
  if (row.change_type !== 'owner' && row.change_type !== 'admin') return false;
  const same = group
    .filter(other => other.address === row.address && other.change_type === row.change_type)
    .sort((a, b) => (a.log_index ?? 0) - (b.log_index ?? 0) || (a.item_index ?? 0) - (b.item_index ?? 0));
  return same[0]?.previous_value === same[same.length - 1]?.new_value;
}

function clause(type: ChangeType, rows: FctBridgeContractChange[]): string {
  const many = new Set(rows.map(row => row.address)).size > 1;
  switch (type) {
    case 'upgrade': {
      const deployed = rows.filter(isDeploy);
      const upgraded = rows.filter(row => !isDeploy(row));
      return [
        ...(upgraded.length ? [contracts(upgraded, subject => `${subject} upgraded`)] : []),
        ...(deployed.length ? [contracts(deployed, subject => `${subject} deployed`)] : []),
      ].join('. ');
    }
    case 'custody':
      return contracts(rows, subject => `Custody moved on ${subject}`);
    case 'pause':
      return contracts(rows, subject => `${subject} paused`);
    case 'unpause':
      return contracts(rows, subject => `${subject} unpaused`);
    case 'owner':
      return contracts(rows, subject => `${many ? 'Owners' : 'Owner'} changed on ${subject}`);
    case 'admin':
      return contracts(rows, subject => `${many ? 'Admins' : 'Admin'} changed on ${subject}`);
    case 'permission':
      return contracts(rows, subject => `Permissions changed on ${subject}`);
    case 'verifier':
      return contracts(rows, subject => `Verifier changed on ${subject}`);
    case 'game_type':
      return contracts(rows, subject => `Dispute game types changed on ${subject}`);
    case 'dvn_config': {
      const apps = new Set(rows.map(row => row.subject)).size;
      return `DVN settings changed for ${apps.toLocaleString('en-US')} ${apps === 1 ? 'app' : 'apps'}`;
    }
    case 'config':
      return contracts(rows, subject => `Config changed on ${subject}`);
    case 'initialize':
      return contracts(rows, subject => `${subject} initialized`);
  }
}

/**
 * The changes covering `chain` (every chain when unset), one event per transaction, newest first. Each event is one
 * plain sentence per kind of change; a contract initialized in the transaction that upgraded it counts only as
 * upgraded, since an upgrade usually initializes the new code, and an owner or admin set back to where it started is
 * left out.
 */
export function changeEvents(rows: FctBridgeContractChange[], chain: BridgeChain | undefined): ChangeEvent[] {
  const byTransaction = new Map<string, FctBridgeContractChange[]>();
  for (const row of rows) {
    if (!row.transaction_hash || !coversChain(row, chain)) continue;
    const group = byTransaction.get(row.transaction_hash) ?? [];
    group.push(row);
    byTransaction.set(row.transaction_hash, group);
  }
  const events: ChangeEvent[] = [];
  for (const [transactionHash, group] of byTransaction) {
    const upgraded = new Set(group.filter(row => row.change_type === 'upgrade').map(row => row.address));
    const shown = group.filter(
      row => !(row.change_type === 'initialize' && upgraded.has(row.address)) && !isNoOp(row, group)
    );
    if (!shown.length) continue;
    const types = (Object.keys(CHANGE_TYPES) as ChangeType[]).filter(type =>
      shown.some(row => row.change_type === type)
    );
    const chains = [...new Set(shown.flatMap(row => [row.chain ?? '', ...(row.shared_with ?? [])]).filter(Boolean))];
    chains.sort((a, b) => BRIDGE_CHAIN_IDS.indexOf(a as BridgeChain) - BRIDGE_CHAIN_IDS.indexOf(b as BridgeChain));
    events.push({
      transactionHash,
      time: Math.max(...group.map(row => row.block_date_time ?? 0)),
      chains,
      types,
      sentence: `${types
        .map(type =>
          clause(
            type,
            shown.filter(row => row.change_type === type)
          )
        )
        .join('. ')}.`,
    });
  }
  return events.sort((a, b) => b.time - a.time);
}

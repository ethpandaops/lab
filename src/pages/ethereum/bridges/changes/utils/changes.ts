import type { FctBridgeContractChange } from '@/api/types.gen';
import { BRIDGE_CHAIN_IDS, CHANGE_TYPES, type BridgeChain, type ChangeType } from '@/pages/ethereum/bridges/constants';
import { chainName, coversChain } from '@/pages/ethereum/bridges/utils/bridges';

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
  /** Plain sentences; for a transaction that takes more than three, a summary of them */
  sentence: string;
  /** Each sentence, when `sentence` summarizes more than three */
  details?: string[];
}

/** Sentences a transaction may take before its entry is summarized */
const ITEMIZED = 3;

/** Singular and plural nouns of each kind of change, for a summary's counts */
const COUNT_NOUNS: Record<ChangeType, [string, string]> = {
  upgrade: ['upgrade', 'upgrades'],
  custody: ['custody change', 'custody changes'],
  pause: ['pause', 'pauses'],
  unpause: ['unpause', 'unpauses'],
  owner: ['owner change', 'owner changes'],
  admin: ['admin change', 'admin changes'],
  permission: ['permission change', 'permission changes'],
  verifier: ['verifier change', 'verifier changes'],
  game_type: ['dispute game change', 'dispute game changes'],
  dvn_config: ['DVN setting change', 'DVN setting changes'],
  config: ['config change', 'config changes'],
  initialize: ['initialization', 'initializations'],
  app_settings: ['app setting change', 'app setting changes'],
};

type EventCount = 'address' | 'subject' | 'event';

/** Nouns of the events that read on their own, and what a summary counts for each: contracts, game types, or events */
const EVENT_NOUNS: Record<string, [string, string, EventCount]> = {
  upgrade_announced: ['upgrade announced', 'upgrades announced', 'address'],
  upgrade_cancelled: ['upgrade cancelled', 'upgrades cancelled', 'address'],
  upgrade_executed: ['governance action', 'governance actions', 'address'],
  implementation_set: ['new game implementation', 'new game implementations', 'subject'],
  retirement_timestamp_set: ['game retirement', 'game retirements', 'address'],
  dispute_game_blacklisted: ['blacklisted game', 'blacklisted games', 'event'],
  respected_game_type_set: ['respected game type change', 'respected game type changes', 'address'],
  portal_authorized: ['portal authorization', 'portal authorizations', 'address'],
  lockbox_authorized: ['lockbox authorization', 'lockbox authorizations', 'address'],
  owner_function_called: ['admin action', 'admin actions', 'address'],
  target_call_executed: ['admin action', 'admin actions', 'address'],
  desert_mode: ['desert mode entry', 'desert mode entries', 'address'],
};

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
  const from = same[0]?.previous_value;
  return !!from && from === same[same.length - 1]?.new_value;
}

/**
 * Whether a row is one LayerZero app's own setting rather than a protocol change: its subject names the app
 * (`app@eid`), or the contract isn't in the bridge registry
 */
const isAppSetting = (row: FctBridgeContractChange): boolean =>
  row.chain === 'layerzero' && (!row.role || (!!row.subject && !row.subject.startsWith('@')));

/** The app of a LayerZero setting: the part of its subject before `@`, or the contract that set it */
const appOf = (row: FctBridgeContractChange): string => row.subject?.split('@')[0] || row.address || '';

/** The distinct values, in numeric order */
const numeric = (values: (string | undefined)[]): string[] =>
  [...new Set(values.map(value => value || '?'))].sort((a, b) => Number(a) - Number(b));

/** "game type 0", or "game types 0, 1 and 4" */
function gameTypes(values: (string | undefined)[]): string {
  const types = numeric(values);
  return `${types.length === 1 ? 'game type' : 'game types'} ${list(types)}`;
}

/** Events that read differently from the rest of their change type, with the sentence each makes */
const EVENT_PHRASES: Record<string, (subject: string, rows: FctBridgeContractChange[]) => string> = {
  upgrade_announced: subject => `Upgrade announced on ${subject}`,
  upgrade_cancelled: subject => `Upgrade cancelled on ${subject}`,
  upgrade_executed: subject => `Governance action executed through ${subject}`,
  implementation_set: (subject, rows) =>
    `New dispute game implementation for ${gameTypes(rows.map(row => row.subject))} on ${subject}`,
  retirement_timestamp_set: subject => `Earlier dispute games retired on ${subject}`,
  dispute_game_blacklisted: (subject, rows) =>
    `${rows.length === 1 ? 'Dispute game' : `${rows.length} dispute games`} blacklisted on ${subject}`,
  respected_game_type_set: (subject, rows) =>
    `Respected game type set to ${list(numeric(rows.map(row => row.new_value)))} on ${subject}`,
  portal_authorized: subject => `Portal authorized on ${subject}`,
  lockbox_authorized: subject => `Lockbox authorized on ${subject}`,
  owner_function_called: subject => `Admin action on ${subject}`,
  target_call_executed: subject => `Admin action on ${subject}`,
  desert_mode: subject => `${subject} entered desert mode: exits by proof only`,
};

/** Events of a marked change type that can't move funds or stop withdrawals on their own */
const NOT_MARKED = new Set([
  'upgrade_announced',
  'upgrade_cancelled',
  'upgrade_executed',
  'implementation_set',
  'portal_authorized',
  'lockbox_authorized',
]);
const MARKED_TYPES = new Set<string>(['upgrade', 'custody', 'pause', 'unpause', 'verifier']);
const MARKED_EVENTS = new Set(['retirement_timestamp_set', 'dispute_game_blacklisted', 'desert_mode']);

/**
 * Whether a change can move funds or stop withdrawals, and so marks the ETH held chart: upgrades, custody moves,
 * pauses, verifier changes, and retiring or blacklisting dispute games. Owner, admin and config changes, announced or
 * cancelled upgrades, and new game implementations stay on the Changes page.
 */
export const marksChart = (row: FctBridgeContractChange): boolean =>
  !isAppSetting(row) &&
  !NOT_MARKED.has(row.event_name ?? '') &&
  (MARKED_TYPES.has(row.change_type ?? '') || MARKED_EVENTS.has(row.event_name ?? ''));

function clauses(type: ChangeType, rows: FctBridgeContractChange[]): string[] {
  const many = new Set(rows.map(row => row.address)).size > 1;
  switch (type) {
    case 'upgrade': {
      const deployed = rows.filter(isDeploy);
      const upgraded = rows.filter(row => !isDeploy(row));
      return [
        ...(upgraded.length ? [contracts(upgraded, subject => `${subject} upgraded`)] : []),
        ...(deployed.length ? [contracts(deployed, subject => `${subject} deployed`)] : []),
      ];
    }
    case 'custody':
      return [contracts(rows, subject => `Custody moved on ${subject}`)];
    case 'pause':
      return [contracts(rows, subject => `${subject} paused`)];
    case 'unpause':
      return [contracts(rows, subject => `${subject} unpaused`)];
    case 'owner':
      return [contracts(rows, subject => `${many ? 'Owners' : 'Owner'} changed on ${subject}`)];
    case 'admin':
      return [contracts(rows, subject => `${many ? 'Admins' : 'Admin'} changed on ${subject}`)];
    case 'permission':
      return [contracts(rows, subject => `Permissions changed on ${subject}`)];
    case 'verifier':
      return [contracts(rows, subject => `Verifier changed on ${subject}`)];
    case 'game_type':
      return [contracts(rows, subject => `Dispute game types changed on ${subject}`)];
    case 'dvn_config': {
      const endpoints = new Set(rows.map(row => row.subject)).size;
      return [
        `Default DVN settings changed for ${endpoints.toLocaleString('en-US')} ${endpoints === 1 ? 'pathway' : 'pathways'}`,
      ];
    }
    case 'app_settings': {
      const apps = new Set(rows.map(appOf)).size;
      return [`Settings changed for ${apps.toLocaleString('en-US')} LayerZero ${apps === 1 ? 'app' : 'apps'}`];
    }
    case 'config':
      return [contracts(rows, subject => `Config changed on ${subject}`)];
    case 'initialize':
      return [contracts(rows, subject => `${subject} initialized`)];
  }
}

const typeOf = (row: FctBridgeContractChange): ChangeType =>
  isAppSetting(row) ? 'app_settings' : (row.change_type as ChangeType);

/** The sentences of one kind of change: its events that read on their own first, then the rest */
function sentences(type: ChangeType, rows: FctBridgeContractChange[]): string[] {
  const byEvent = new Map<string, FctBridgeContractChange[]>();
  const rest: FctBridgeContractChange[] = [];
  for (const row of rows) {
    if (type !== 'app_settings' && EVENT_PHRASES[row.event_name ?? '']) {
      byEvent.set(row.event_name ?? '', [...(byEvent.get(row.event_name ?? '') ?? []), row]);
    } else {
      rest.push(row);
    }
  }
  return [
    ...[...byEvent].map(([event, eventRows]) =>
      contracts(eventRows, subject => (EVENT_PHRASES[event] as (typeof EVENT_PHRASES)[string])(subject, eventRows))
    ),
    ...(rest.length ? clauses(type, rest) : []),
  ];
}

/**
 * "OP Mainnet + Unichain upgrade: 9 upgrades, 5 custody changes and 6 initializations". Each count is of the contracts
 * a sentence covers, so events that read on their own, such as a new game implementation, count apart from upgrades;
 * the entry is called an upgrade only when an existing contract was upgraded, not when it only deployed new ones.
 */
function summary(chains: string[], types: ChangeType[], rows: FctBridgeContractChange[]): string {
  const counts: string[] = [];
  const add = (count: number, [one, many]: [string, string, ...unknown[]]): void => {
    if (count > 0) counts.push(`${count.toLocaleString('en-US')} ${count === 1 ? one : many}`);
  };
  const distinct = (of: FctBridgeContractChange[], key: (row: FctBridgeContractChange) => string | undefined): number =>
    new Set(of.map(key)).size;
  let upgraded = 0;
  for (const type of types) {
    const ofType = rows.filter(row => typeOf(row) === type);
    const byNoun = new Map<string, FctBridgeContractChange[]>();
    for (const row of type === 'app_settings' ? [] : ofType) {
      const noun = EVENT_NOUNS[row.event_name ?? '']?.[0];
      if (noun) byNoun.set(noun, [...(byNoun.get(noun) ?? []), row]);
    }
    for (const nounRows of byNoun.values()) {
      const nouns = EVENT_NOUNS[nounRows[0]?.event_name ?? ''] as [string, string, EventCount];
      add(
        nouns[2] === 'event' ? nounRows.length : distinct(nounRows, row => row[nouns[2] as 'address' | 'subject']),
        nouns
      );
    }
    const rest = ofType.filter(row => type === 'app_settings' || !EVENT_NOUNS[row.event_name ?? '']);
    if (type === 'upgrade') {
      upgraded = distinct(
        rest.filter(row => !isDeploy(row)),
        row => row.address
      );
      add(upgraded, COUNT_NOUNS.upgrade);
      add(
        distinct(rest.filter(isDeploy), row => row.address),
        ['deployment', 'deployments']
      );
    } else {
      add(
        distinct(rest, row =>
          type === 'app_settings' ? appOf(row) : type === 'dvn_config' ? row.subject : row.address
        ),
        COUNT_NOUNS[type]
      );
    }
  }
  const subject = chains.length ? `${chains.map(chainName).join(' + ')} ` : '';
  return `${subject}${upgraded > 0 ? 'upgrade' : 'changes'}: ${list(counts)}.`;
}

/**
 * The changes covering `chain` (every chain when unset), one event per transaction, newest first. Each event is one
 * plain sentence per kind of change, or past three sentences a summary with each sentence apart; a contract initialized in the transaction that upgraded it counts only as
 * upgraded, since an upgrade usually initializes the new code, and an owner or admin set back to where it started is
 * left out. A LayerZero app's own settings make their own events, of kind `app_settings`.
 */
export function changeEvents(rows: FctBridgeContractChange[], chain: BridgeChain | undefined): ChangeEvent[] {
  const byTransaction = new Map<string, FctBridgeContractChange[]>();
  for (const row of rows) {
    if (!row.transaction_hash || !coversChain(row, chain)) continue;
    const key = `${row.transaction_hash}${isAppSetting(row) ? '|app' : ''}`;
    byTransaction.set(key, [...(byTransaction.get(key) ?? []), row]);
  }
  const events: ChangeEvent[] = [];
  for (const group of byTransaction.values()) {
    const upgraded = new Set(group.filter(row => row.change_type === 'upgrade').map(row => row.address));
    const shown = group.filter(
      row => !(row.change_type === 'initialize' && upgraded.has(row.address)) && !isNoOp(row, group)
    );
    if (!shown.length) continue;
    const types = (Object.keys(CHANGE_TYPES) as ChangeType[]).filter(type => shown.some(row => typeOf(row) === type));
    const chains = [...new Set(shown.flatMap(row => [row.chain ?? '', ...(row.shared_with ?? [])]).filter(Boolean))];
    chains.sort((a, b) => BRIDGE_CHAIN_IDS.indexOf(a as BridgeChain) - BRIDGE_CHAIN_IDS.indexOf(b as BridgeChain));
    const items = types.flatMap(type =>
      sentences(
        type,
        shown.filter(row => typeOf(row) === type)
      )
    );
    events.push({
      transactionHash: group[0]?.transaction_hash ?? '',
      time: Math.max(...group.map(row => row.block_date_time ?? 0)),
      chains,
      types,
      ...(items.length > ITEMIZED
        ? {
            sentence: summary(chains, types, shown),
            details: items.map(item => `${item.charAt(0).toUpperCase()}${item.slice(1)}.`),
          }
        : { sentence: `${items.join('. ')}.` }),
    });
  }
  return events.sort((a, b) => b.time - a.time);
}

/** Protocol changes, leaving out LayerZero apps' own settings */
export const protocolEvents = (events: ChangeEvent[]): ChangeEvent[] =>
  events.filter(event => !event.types.includes('app_settings'));

import type { FctBridgeContractChange } from '@/api/types.gen';
import {
  BRIDGE_CHAIN_IDS,
  CHANGE_GROUP_ORDER,
  CHANGE_GROUPS,
  DAY_SECONDS,
  type BridgeChain,
  type ChangeGroup,
} from '@/pages/ethereum/bridges/constants';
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
  /** The groups the transaction's changes fall in, most consequential first; the first is its main group */
  groups: ChangeGroup[];
  /** Whether any change can move funds, change which withdrawals pay out, or stop or restart them */
  affectsFunds: boolean;
  /** Plain sentences; for a transaction that takes more than three, a summary of them */
  sentence: string;
  /** Each sentence, when `sentence` summarizes more than three */
  details?: string[];
}

/** Kinds of change in the order a transaction's sentences list them, the `change_type` values of the table */
const CHANGE_TYPES = [
  'upgrade',
  'custody',
  'pause',
  'unpause',
  'safeguard',
  'owner',
  'admin',
  'permission',
  'verifier',
  'game_type',
  'dvn_config',
  'config',
  'initialize',
  'app_settings',
] as const;

type ChangeType = (typeof CHANGE_TYPES)[number];

/** Sentences a transaction may take before its entry is summarized */
const ITEMIZED = 3;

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

/** "0 days" or "21 days", from seconds */
const notice = (seconds: string): string => {
  const days = Math.round(Number(seconds) / DAY_SECONDS);
  return `${days.toLocaleString('en-US')} ${days === 1 ? 'day' : 'days'}`;
};

/** "2 minutes", "12 hours" or "3.5 days", from seconds */
const wait = (seconds: string): string => {
  const value = Number(seconds);
  const [size, unit] =
    value >= 2 * DAY_SECONDS ? [DAY_SECONDS, 'day'] : value >= 3600 ? [3600, 'hour'] : [60, 'minute'];
  const count = value / size;
  return `${count.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${unit}${count === 1 ? '' : 's'}`;
};

/** "on", "off" or "on and off": each switch of a transaction, in the order it makes them */
const switched = (rows: FctBridgeContractChange[]): string =>
  list(
    [...rows]
      .sort((a, b) => (a.log_index ?? 0) - (b.log_index ?? 0))
      .map(row => (row.new_value === 'true' ? 'on' : 'off'))
      .filter((state, i, states) => state !== states[i - 1])
  );

/**
 * The AddressManager entry that legacy OP Stack chains resolve their L1CrossDomainMessenger implementation through,
 * keccak256("OVM_L1CrossDomainMessenger"), so setting it upgrades the messenger
 */
const OVM_MESSENGER = '0x3b4a6791a6879d27c0ceeea3f78f8ebe66a01905f4a1290a8c6aff3e85f4665a';

const isMessengerSet = (row: FctBridgeContractChange): boolean =>
  row.event_name === 'address_set' && row.subject === OVM_MESSENGER;

/** SuperchainConfig's update type 0 sets the guardian, who can pause withdrawals on every chain it serves */
const isGuardianSet = (row: FctBridgeContractChange): boolean =>
  row.role === 'superchain_config' && row.event_name === 'config_update' && row.subject === '0';

/** The key of the sentence a row reads in apart from its change type: its event, or what the event does here */
const phraseOf = (row: FctBridgeContractChange): string =>
  isMessengerSet(row) ? 'messenger_set' : isGuardianSet(row) ? 'guardian_set' : (row.event_name ?? '');

/** Events that read differently from the rest of their change type, with the sentence each makes */
const EVENT_PHRASES: Record<string, (subject: string, rows: FctBridgeContractChange[]) => string> = {
  upgrade_announced: subject => `Upgrade announced on ${subject}`,
  upgrade_cancelled: subject => `Upgrade cancelled on ${subject}`,
  upgrade_executed: subject => `Governance action executed through ${subject}`,
  implementation_set: (subject, rows) =>
    `New dispute game implementation for ${gameTypes(rows.map(row => row.subject))} on ${subject}`,
  implementation_args_set: (subject, rows) =>
    `Dispute game settings changed for ${gameTypes(rows.map(row => row.subject))} on ${subject}`,
  notice_period: (subject, rows) =>
    `Upgrade notice set to ${list(numeric(rows.map(row => row.new_value)).map(notice))} on ${subject}`,
  messenger_set: subject => `New L1CrossDomainMessenger implementation set on ${subject}`,
  guardian_set: subject => `Guardian set on ${subject}`,
  retirement_timestamp_set: subject => `Earlier dispute games retired on ${subject}`,
  dispute_game_blacklisted: (subject, rows) =>
    `${rows.length === 1 ? 'Dispute game' : `${rows.length} dispute games`} blacklisted on ${subject}`,
  respected_game_type_set: (subject, rows) =>
    `Respected game type set to ${list(numeric(rows.map(row => row.new_value)))} on ${subject}`,
  portal_authorized: subject => `Portal authorized on ${subject}`,
  lockbox_authorized: subject => `Lockbox authorized on ${subject}`,
  owner_function_called: subject => `Admin action on ${subject}`,
  target_call_executed: subject => `Admin action on ${subject}`,
  optimistic_mode_set: (subject, rows) => `Optimistic mode switched ${switched(rows)} for ${subject}`,
  enforced_batch_mode_set: (subject, rows) => `Enforced batch mode switched ${switched(rows)} for ${subject}`,
  disabled_proof_systems_set: subject => `Required proof systems changed on ${subject}`,
  finalization_period_seconds_set: (subject, rows) =>
    `Withdrawal finalization period set to ${list(numeric(rows.map(row => row.new_value)).map(wait))} on ${subject}`,
  withdrawal_limit_set: subject => `Withdrawal limit changed on ${subject}`,
  state_root_set: subject => `State root replaced by the owner on ${subject}`,
  verification_key_set: subject => `Verification key changed on ${subject}`,
  desert_mode: subject => `${subject} entered desert mode: exits by proof only`,
};

/** The group of each event that belongs apart from its change type */
const EVENT_GROUPS: Record<string, ChangeGroup> = {
  upgrade_announced: 'upgrades',
  upgrade_cancelled: 'upgrades',
  upgrade_executed: 'upgrades',
  implementation_set: 'proof',
  implementation_args_set: 'proof',
  notice_period: 'upgrades',
  portal_authorized: 'control',
  lockbox_authorized: 'control',
  owner_function_called: 'control',
  target_call_executed: 'control',
  desert_mode: 'pauses',
};

/** The group of each `change_type` */
export const TYPE_GROUPS: Record<ChangeType, ChangeGroup> = {
  upgrade: 'upgrades',
  custody: 'control',
  owner: 'control',
  admin: 'control',
  permission: 'control',
  pause: 'pauses',
  unpause: 'pauses',
  safeguard: 'proof',
  verifier: 'proof',
  game_type: 'proof',
  dvn_config: 'proof',
  config: 'setup',
  initialize: 'setup',
  app_settings: 'apps',
};

/** The group a change falls in; a proxy that got its first implementation is setup, not an upgrade */
function groupOf(row: FctBridgeContractChange): ChangeGroup {
  if (isAppSetting(row)) return 'apps';
  if (row.change_type === 'upgrade' && isDeploy(row)) return 'setup';
  if (isGuardianSet(row)) return 'control';
  return EVENT_GROUPS[row.event_name ?? ''] ?? TYPE_GROUPS[row.change_type as ChangeType] ?? 'setup';
}

/** Contracts that hold funds or decide which withdrawals are released, whose upgrades can move funds */
const FUND_ROLES = new Set([
  'portal',
  'eth_lockbox',
  'l1_standard_bridge',
  'l1_cross_domain_messenger',
  'bridge',
  'outbox',
  'rollup',
  'l2_output_oracle',
  'governance',
  'verifier',
  'dispute_game_factory',
  'anchor_state_registry',
  'superchain_config',
]);

/** Contracts whose owner, admin or roles can upgrade the ones above */
const UPGRADE_ROLES = new Set(['upgrade_executor', 'proxy_admin']);

const GRANTS_POWER = new Set(['owner', 'admin', 'permission']);

/**
 * Whether a change can move funds, change which withdrawals pay out, or stop or restart them: a pause or unpause, a
 * custody move, any proof system change, an upgrade of a contract that holds funds or decides withdrawals, or a new
 * owner, admin, role or guardian on one of those or on a contract that can upgrade them
 */
export function affectsFunds(row: FctBridgeContractChange): boolean {
  const group = groupOf(row);
  const role = row.role ?? '';
  if (group === 'apps') return false;
  if (group === 'pauses' || group === 'proof' || row.change_type === 'custody' || isGuardianSet(row)) return true;
  if (GRANTS_POWER.has(row.change_type ?? '')) return FUND_ROLES.has(role) || UPGRADE_ROLES.has(role);
  if (isMessengerSet(row)) return true;
  return group === 'upgrades' && !EVENT_GROUPS[row.event_name ?? ''] && FUND_ROLES.has(role);
}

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
    case 'safeguard':
      return [contracts(rows, subject => `${many ? 'Safeguards' : 'Safeguard'} changed on ${subject}`)];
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
    const phrase = phraseOf(row);
    if (type !== 'app_settings' && EVENT_PHRASES[phrase]) {
      byEvent.set(phrase, [...(byEvent.get(phrase) ?? []), row]);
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

/** How a summary names each group's changes */
const GROUP_PHRASES: Record<ChangeGroup, string> = {
  upgrades: 'upgrades',
  control: 'control changes',
  pauses: 'pauses',
  proof: 'proof system changes',
  setup: 'config changes',
  apps: 'app setting changes',
};

/**
 * "OP Mainnet + Unichain upgrade: upgrades on 12 contracts, control changes on 4 and config changes on 9",
 * one clause per group with the contracts it touched. The entry is called an upgrade only when an existing contract
 * was upgraded, not when it only deployed new ones.
 */
function summary(chains: string[], groups: ChangeGroup[], rows: FctBridgeContractChange[]): string {
  const clauses = CHANGE_GROUP_ORDER.filter(group => groups.includes(group)).map((group, i) => {
    const ofGroup = rows.filter(row => groupOf(row) === group);
    const count = new Set(ofGroup.map(row => (group === 'apps' ? appOf(row) : row.address))).size;
    const noun = group === 'apps' ? (count === 1 ? 'app' : 'apps') : count === 1 ? 'contract' : 'contracts';
    return `${GROUP_PHRASES[group]} on ${count.toLocaleString('en-US')}${i === 0 ? ` ${noun}` : ''}`;
  });
  const upgraded = rows.some(
    row => groupOf(row) === 'upgrades' && row.change_type === 'upgrade' && !EVENT_GROUPS[row.event_name ?? '']
  );
  const subject = chains.length ? `${chains.map(chainName).join(' + ')} ` : '';
  return `${subject}${upgraded ? 'upgrade' : 'changes'}: ${list(clauses)}.`;
}

/**
 * The changes covering any of `chains` (every chain when unset), one event per transaction, newest first. Each event
 * is one plain sentence per kind of change, or past three sentences a summary with each sentence apart. A contract
 * initialized in the transaction that upgraded it counts only as upgraded, since an upgrade usually initializes the new
 * code, and an owner or admin set back to where it started is left out. A LayerZero app's own settings make their own events, in
 * the `apps` group.
 */
export function changeEvents(
  rows: FctBridgeContractChange[],
  chains: readonly BridgeChain[] | undefined
): ChangeEvent[] {
  const byTransaction = new Map<string, FctBridgeContractChange[]>();
  for (const row of rows) {
    if (!row.transaction_hash || !coversChain(row, chains)) continue;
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
    const types = CHANGE_TYPES.filter(type => shown.some(row => typeOf(row) === type));
    const groups = (Object.keys(CHANGE_GROUPS) as ChangeGroup[]).filter(group =>
      shown.some(row => groupOf(row) === group)
    );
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
      groups,
      affectsFunds: shown.some(affectsFunds),
      ...(items.length > ITEMIZED
        ? {
            sentence: summary(chains, groups, shown),
            details: items.map(item => `${item.charAt(0).toUpperCase()}${item.slice(1)}.`),
          }
        : { sentence: `${items.join('. ')}.` }),
    });
  }
  return events.sort((a, b) => b.time - a.time);
}

/** Protocol changes, leaving out LayerZero apps' own settings */
export const protocolEvents = (events: ChangeEvent[]): ChangeEvent[] =>
  events.filter(event => !event.groups.includes('apps'));

/** The groups in a `kinds` search param, such as "upgrades,control"; none means protocol changes of every group */
export const parseKinds = (kinds: string | undefined): ChangeGroup[] =>
  [...new Set((kinds ?? '').split(','))].filter((kind): kind is ChangeGroup => Object.hasOwn(CHANGE_GROUPS, kind));

/** The events with a change in any of `kinds`, or every protocol event when `kinds` is empty */
export const eventsOfKinds = (events: ChangeEvent[], kinds: ChangeGroup[]): ChangeEvent[] =>
  kinds.length ? events.filter(event => event.groups.some(group => kinds.includes(group))) : protocolEvents(events);

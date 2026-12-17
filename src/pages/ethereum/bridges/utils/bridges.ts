import type {
  FctBridgeContractChange,
  FctBridgeEscrowBalanceDaily,
  FctBridgeProofDaily,
  FctBridgeWithdrawalDaily,
} from '@/api/types.gen';
import { getDataVizColors } from '@/utils';
import { weiToEth } from '@/utils/ethereum';
import { BRIDGE_CHAIN_IDS, BRIDGE_CHAINS, DAY_SECONDS, type BridgeChain } from '@/pages/ethereum/bridges/constants';

const HOUR = 3600;

/** Names of the other systems the registry lists, such as the rollups that call proof verifiers */
const OTHER_NAMES: Record<string, string> = {
  agglayer: 'AggLayer',
  linea: 'Linea',
  scroll: 'Scroll',
  sp1: 'SP1 gateway',
  starknet: 'Starknet',
  zk_stack: 'ZK Stack',
  zksync_era: 'ZKsync Era',
};
const OTHER_IDS = Object.keys(OTHER_NAMES);

/** The display name of a bridge table's `chain` value, such as "OP Mainnet" for op_mainnet */
export function chainName(chain: string | undefined): string {
  if (!chain) return 'Unlisted';
  return (
    BRIDGE_CHAINS[chain as BridgeChain] ??
    OTHER_NAMES[chain] ??
    chain
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  );
}

/** The chart colour of a chain, the same on every Bridges chart; other systems take the slots after the bridges */
export function chainColor(chain: string | undefined): string {
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const bridge = BRIDGE_CHAIN_IDS.indexOf(chain as BridgeChain);
  const other = OTHER_IDS.indexOf(chain ?? '');
  const slot = bridge >= 0 ? bridge : other >= 0 ? BRIDGE_CHAIN_IDS.length + other : palette.length - 1;
  return palette[slot % palette.length] as string;
}

/** Whether a row with `chain` and `shared_with` covers `selected`; every row does when nothing is selected */
export function coversChain(
  row: { chain?: string; shared_with?: string[] },
  selected: BridgeChain | undefined
): boolean {
  return !selected || row.chain === selected || (row.shared_with ?? []).includes(selected);
}

/**
 * A duration in the largest unit that keeps it readable: minutes below an hour, hours below two days, days above.
 *
 * @example
 * formatDuration(1920) // "32 min"
 * formatDuration(3590) // "1.0 h"
 * formatDuration(371520) // "4.3 d"
 */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  if (seconds < 2 * DAY_SECONDS) return `${(seconds / HOUR).toFixed(1)} h`;
  return `${(seconds / DAY_SECONDS).toFixed(1)} d`;
}

/** A relative change as a signed percentage with one decimal, such as "+3.2%" or "−1.1%" */
export function formatChange(from: number, to: number): string {
  const change = (to / from - 1) * 100;
  const sign = change < 0 ? '−' : '+';
  return `${sign}${Math.abs(change).toFixed(1)}%`;
}

/** The latest day any row has, the last day a daily table has written */
export function latestDay(rows: { day_start_date?: string }[]): string | undefined {
  return rows.reduce<string | undefined>(
    (latest, row) => (row.day_start_date && (!latest || row.day_start_date > latest) ? row.day_start_date : latest),
    undefined
  );
}

/** The days of `days` a daily table has written: up to its latest row, so a day still being processed isn't read as empty */
export function writtenDays(days: string[], rows: { day_start_date?: string }[]): string[] {
  const last = latestDay(rows);
  return last ? days.filter(day => day <= last) : [];
}

/**
 * ETH each chain's bridge held at the end of each day: the sum of its custody contracts' ETH balances. A contract
 * shared by several chains counts once, under the chain it is listed with. Token balances are left out.
 */
export function ethHeldByDay(rows: FctBridgeEscrowBalanceDaily[]): Map<string, Map<string, number>> {
  const byDay = new Map<string, Map<string, number>>();
  for (const row of rows) {
    if (!row.is_custody || row.token_address || !row.day_start_date || !row.chain) continue;
    const day = byDay.get(row.day_start_date) ?? new Map<string, number>();
    day.set(row.chain, (day.get(row.chain) ?? 0) + weiToEth(row.balance ?? '0'));
    byDay.set(row.day_start_date, day);
  }
  return byDay;
}

/** The chains whose ETH `chain`'s custody contracts also hold on `day`, such as unichain for op_mainnet */
export function sharedChains(rows: FctBridgeEscrowBalanceDaily[], chain: string, day: string): string[] {
  return [
    ...new Set(
      rows
        .filter(row => row.day_start_date === day && row.chain === chain && row.is_custody && !row.token_address)
        .flatMap(row => row.shared_with ?? [])
    ),
  ];
}

/** The chain whose custody contracts also hold `chain`'s ETH on `day`, such as op_mainnet for unichain */
export function sharedCustodian(rows: FctBridgeEscrowBalanceDaily[], chain: string, day: string): string | undefined {
  return rows.find(
    row => row.day_start_date === day && row.is_custody && !row.token_address && row.shared_with?.includes(chain)
  )?.chain;
}

export interface ChainProofs {
  chain: string;
  /** Other chains the same proofs secure */
  sharedWith: string[];
  kind: string;
  created: number;
  contested: number;
  resolvedFor: number;
  resolvedAgainst: number;
  /** Mean seconds between creations over the window */
  averageGap: number | null;
  /** Longest seconds between two creations, or since the latest one when that is longer */
  longestGap: number | null;
}

/**
 * Each chain, shared set and kind of proof over the written `days`: created, contested and resolved counts, the mean
 * gap between creations from its first day in the window on, so a factory that started mid-window isn't averaged
 * over days before it existed, and the longest gap, counting the time from the latest creation to `nowSeconds` so a
 * chain that stopped proving shows it. Proofs of a factory shared with `chain` are kept when filtering to it.
 */
export function chainProofs(
  rows: FctBridgeProofDaily[],
  chain: BridgeChain | undefined,
  days: string[],
  nowSeconds: number
): ChainProofs[] {
  const byKey = new Map<string, ChainProofs & { latest: number; first: string }>();
  for (const row of rows) {
    if (!row.chain || !row.kind || !coversChain(row, chain)) continue;
    const sharedWith = [...(row.shared_with ?? [])].sort();
    const key = `${row.chain}|${sharedWith.join(',')}|${row.kind}`;
    const entry = byKey.get(key) ?? {
      chain: row.chain,
      sharedWith,
      kind: row.kind,
      created: 0,
      contested: 0,
      resolvedFor: 0,
      resolvedAgainst: 0,
      averageGap: null,
      longestGap: null,
      latest: 0,
      first: row.day_start_date ?? '',
    };
    entry.created += row.created_count ?? 0;
    entry.contested += row.contested_count ?? 0;
    entry.resolvedFor += row.resolved_for_count ?? 0;
    entry.resolvedAgainst += row.resolved_against_count ?? 0;
    if (row.max_gap_seconds !== null && row.max_gap_seconds !== undefined) {
      entry.longestGap = Math.max(entry.longestGap ?? 0, row.max_gap_seconds);
    }
    entry.latest = Math.max(entry.latest, row.latest_created_date_time ?? 0);
    if (row.day_start_date && row.day_start_date < entry.first) entry.first = row.day_start_date;
    byKey.set(key, entry);
  }
  return [...byKey.values()]
    .map(({ latest, first, ...entry }) => ({
      ...entry,
      averageGap: entry.created > 0 ? (days.filter(day => day >= first).length * DAY_SECONDS) / entry.created : null,
      longestGap: latest ? Math.max(entry.longestGap ?? 0, nowSeconds - latest) : entry.longestGap,
    }))
    .sort(
      (a, b) =>
        BRIDGE_CHAIN_IDS.indexOf(a.chain as BridgeChain) - BRIDGE_CHAIN_IDS.indexOf(b.chain as BridgeChain) ||
        a.sharedWith.length - b.sharedWith.length ||
        a.kind.localeCompare(b.kind)
    );
}

/** "OP Mainnet + Unichain" for proofs of a shared factory, else the chain's name */
export const proofsChainName = (row: Pick<ChainProofs, 'chain' | 'sharedWith'>): string =>
  [row.chain, ...row.sharedWith].map(chainName).join(' + ');

export interface ProofCadence {
  kind: string;
  /** Mean seconds between creations over the window */
  averageGap: number | null;
  /** Longest seconds between two creations, or since the latest one */
  longestGap: number | null;
}

/**
 * How often proofs were made for `chain`: its kinds of proof with their mean and longest gap. Its own proofs and
 * those of a factory it shares count together, since both secure its withdrawals.
 */
export function proofCadence(
  rows: FctBridgeProofDaily[],
  chain: BridgeChain,
  days: string[],
  nowSeconds: number
): ProofCadence[] {
  const byKind = new Map<string, FctBridgeProofDaily[]>();
  for (const row of rows) {
    if (!row.kind || !coversChain(row, chain)) continue;
    byKind.set(row.kind, [...(byKind.get(row.kind) ?? []), { ...row, chain, shared_with: [] }]);
  }
  return [...byKind].map(([kind, kindRows]) => {
    const [merged] = chainProofs(kindRows, chain, days, nowSeconds);
    return { kind, averageGap: merged?.averageGap ?? null, longestGap: merged?.longestGap ?? null };
  });
}

/** The plain name of a proof kind, such as "Dispute game" */
export function proofKindName(kind: string | undefined): string {
  switch (kind) {
    case 'dispute_game':
      return 'Dispute game';
    case 'assertion':
      return 'Assertion';
    case 'lighter_batch':
      return 'Batch';
    default:
      return kind ?? '';
  }
}

/** The latest row for each chain, by day */
export function latestByChain(rows: FctBridgeWithdrawalDaily[]): Map<string, FctBridgeWithdrawalDaily> {
  const latest = new Map<string, FctBridgeWithdrawalDaily>();
  for (const row of rows) {
    if (!row.chain) continue;
    const current = latest.get(row.chain);
    if (!current || (row.day_start_date ?? '') > (current.day_start_date ?? '')) latest.set(row.chain, row);
  }
  return latest;
}

/** Whether a chain proves withdrawals on Ethereum before finalizing them: its daily rows count proofs */
export const hasProofStep = (rows: FctBridgeWithdrawalDaily[], chain: string): boolean =>
  rows.some(row => row.chain === chain && row.proven_count !== null && row.proven_count !== undefined);

/** The time of the latest contract change covering `chain`, in unix seconds */
export function lastChange(rows: FctBridgeContractChange[], chain: BridgeChain): number | undefined {
  let latest: number | undefined;
  for (const row of rows) {
    if (coversChain(row, chain) && row.block_date_time && (latest === undefined || row.block_date_time > latest)) {
      latest = row.block_date_time;
    }
  }
  return latest;
}

import type {
  FctArbitrumAssertion,
  FctBridgeContractChange,
  FctBridgeEscrowBalanceDaily,
  FctBridgeProofDaily,
  FctBridgeWithdrawalDaily,
  FctOpDisputeGame,
  FctOpWithdrawal,
} from '@/api/types.gen';
import type { BadgeColor } from '@/components/Elements/Badge';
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

/** Palette slot of each chain, picked so no two chains on one chart look alike */
const COLOR_SLOTS: Record<BridgeChain, number> = {
  base: 0,
  arbitrum_one: 1,
  op_mainnet: 2,
  unichain: 3,
  robinhood_chain: 4,
  lighter: 5,
  layerzero: 7,
};
const PROVEN_SLOT = 6;
const FIRST_OTHER_SLOT = 8;

/** The chart colour of a chain, the same on every Bridges chart; other systems take the slots after the bridges */
export function chainColor(chain: string | undefined): string {
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const other = OTHER_IDS.indexOf(chain ?? '');
  const slot = COLOR_SLOTS[chain as BridgeChain] ?? (other >= 0 ? FIRST_OTHER_SLOT + other : palette.length - 1);
  return palette[slot % palette.length] as string;
}

/** The chart colour of a chain's proven withdrawals, apart from every chain's own colour */
export function provenColor(): string {
  return getDataVizColors().CHART_CATEGORICAL_COLORS[PROVEN_SLOT] as string;
}

/** The name of what holds a chain's ETH: LayerZero's is Stargate's native ETH pool */
export const custodyName = (chain: string): string =>
  chain === 'layerzero' ? 'Stargate (LayerZero)' : chainName(chain);

/** How the Bridges tables show a dispute game's or an assertion's status */
export const CLAIM_STATUS: Record<string, { label: string; color: BadgeColor }> = {
  in_progress: { label: 'In progress', color: 'blue' },
  challenger_wins: { label: 'Challenger won', color: 'red' },
  defender_wins: { label: 'Defender won', color: 'green' },
  pending: { label: 'Pending', color: 'blue' },
  confirmed: { label: 'Confirmed', color: 'green' },
  rejected: { label: 'Rejected', color: 'red' },
  superseded: { label: 'Superseded', color: 'gray' },
};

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

/** A dispute game or an assertion, the claim each rollup posts so withdrawals can be proven against it */
export interface Claim {
  chain: string;
  /** Other chains a shared factory's game secures */
  sharedWith: string[];
  kind: 'dispute_game' | 'assertion';
  /** Game address, or assertion hash */
  id: string;
  /** Transaction that made an assertion; a game links to its own address */
  transactionHash?: string;
  /** Unix seconds */
  created: number;
  /** Moves posted against a game, or rival assertions with the same parent */
  challenges: number;
  status: string;
  outcome: 'for' | 'against' | 'open';
}

const OUTCOMES: Record<string, Claim['outcome']> = {
  defender_wins: 'for',
  confirmed: 'for',
  challenger_wins: 'against',
  rejected: 'against',
};

/** Dispute games and assertions as claims, oldest first */
export function toClaims(games: FctOpDisputeGame[], assertions: FctArbitrumAssertion[]): Claim[] {
  return [
    ...games.map(game => ({
      chain: game.chain ?? '',
      sharedWith: game.shared_with ?? [],
      kind: 'dispute_game' as const,
      id: game.game_address ?? '',
      created: game.created_date_time ?? 0,
      challenges: game.move_count ?? 0,
      status: game.status ?? '',
      outcome: OUTCOMES[game.status ?? ''] ?? 'open',
    })),
    ...assertions.map(assertion => ({
      chain: assertion.chain ?? '',
      sharedWith: [],
      kind: 'assertion' as const,
      id: assertion.assertion_hash ?? '',
      transactionHash: assertion.transaction_hash,
      created: assertion.block_date_time ?? 0,
      challenges: assertion.sibling_count ?? 0,
      status: assertion.status ?? '',
      outcome: OUTCOMES[assertion.status ?? ''] ?? 'open',
    })),
  ].sort((a, b) => a.created - b.created);
}

/** Whether a claim drew a challenge: a game with a move, or an assertion with a rival or a rejection */
export const isContested = (claim: Claim): boolean => claim.challenges > 0 || claim.status === 'rejected';

/** What a chain posts on Ethereum to prove its state: a claim, or a Lighter batch */
export type ProofKind = Claim['kind'] | 'lighter_batch';

export interface ChainProofs {
  chain: string;
  /** Other chains the same proofs secure */
  sharedWith: string[];
  kind: ProofKind;
  created: number;
  contested: number;
  /** Of those created, resolved for and against the claim so far */
  resolvedFor: number;
  resolvedAgainst: number;
  /** Mean seconds between consecutive creations */
  averageGap: number | null;
  /** Unix seconds of the latest creation, set when a later factory took over from this one */
  replacedAfter?: number;
  /**
   * Longest seconds between two creations, counting the time from its latest to the newest claim of any chain, so a
   * chain that stopped posting shows it while Lab's own lag doesn't; a replaced factory doesn't count that time
   */
  longestGap: number | null;
}

/**
 * Each chain, shared set and kind of claim: created, contested and resolved counts, and the mean and longest gap
 * between creations. A shared factory's games get their own entry; filtering to `chain` keeps them along with its own.
 */
export function chainProofs(claims: Claim[], chain: BridgeChain | undefined): ChainProofs[] {
  const newest = Math.max(0, ...claims.map(claim => claim.created));
  const byKey = new Map<string, Claim[]>();
  for (const claim of claims) {
    if (!coversChain({ chain: claim.chain, shared_with: claim.sharedWith }, chain)) continue;
    const key = `${claim.chain}|${[...claim.sharedWith].sort().join(',')}|${claim.kind}`;
    byKey.set(key, [...(byKey.get(key) ?? []), claim]);
  }
  return [...byKey.values()]
    .map(group => summarize(group, newest, retired(group, claims)))
    .sort(
      (a, b) =>
        BRIDGE_CHAIN_IDS.indexOf(a.chain as BridgeChain) - BRIDGE_CHAIN_IDS.indexOf(b.chain as BridgeChain) ||
        a.sharedWith.length - b.sharedWith.length ||
        a.kind.localeCompare(b.kind)
    );
}

/**
 * Whether a later claim of the same kind secures the group's chain, as when a chain moved to a shared dispute game
 * factory and its own stopped creating games
 */
function retired(group: Claim[], claims: Claim[]): boolean {
  const { chain, kind } = group[0] as Claim;
  const last = Math.max(...group.map(claim => claim.created));
  return claims.some(
    claim => claim.kind === kind && claim.created > last && (claim.chain === chain || claim.sharedWith.includes(chain))
  );
}

function summarize(group: Claim[], newest: number, isRetired: boolean): ChainProofs {
  const times = group.map(claim => claim.created).sort((a, b) => a - b);
  const gaps = times.slice(1).map((time, i) => time - (times[i] as number));
  const first = times[0] as number;
  const last = times[times.length - 1] as number;
  return {
    chain: group[0]?.chain ?? '',
    sharedWith: [...(group[0]?.sharedWith ?? [])].sort(),
    kind: group[0]?.kind ?? 'dispute_game',
    created: group.length,
    contested: group.filter(isContested).length,
    resolvedFor: group.filter(claim => claim.outcome === 'for').length,
    resolvedAgainst: group.filter(claim => claim.outcome === 'against').length,
    averageGap: gaps.length ? (last - first) / gaps.length : null,
    ...(isRetired ? { replacedAfter: last } : {}),
    longestGap: isRetired && !gaps.length ? null : Math.max(isRetired ? 0 : newest - last, ...gaps),
  };
}

/** "OP Mainnet + Unichain" for proofs of a shared factory, else the chain's name */
export const proofsChainName = (row: { chain: string; sharedWith: string[] }): string =>
  [row.chain, ...row.sharedWith].map(chainName).join(' + ');

export interface ProofCadence {
  kind: ProofKind;
  averageGap: number | null;
  longestGap: number | null;
}

/**
 * How often `chain` proposed state: its kinds of claim with their mean and longest gap, measured up to the newest claim
 * of any chain. Its own claims and those of a factory it shares count together, since both secure its withdrawals.
 */
export function proofCadence(claims: Claim[], chain: BridgeChain): ProofCadence[] {
  const newest = Math.max(0, ...claims.map(claim => claim.created));
  const merged = claims
    .filter(claim => coversChain({ chain: claim.chain, shared_with: claim.sharedWith }, chain))
    .map(claim => ({ ...claim, chain, sharedWith: [] }));
  return [...new Set(merged.map(claim => claim.kind))].map(kind => {
    const { averageGap, longestGap } = summarize(
      merged.filter(claim => claim.kind === kind),
      newest,
      false
    );
    return { kind, averageGap, longestGap };
  });
}

/** The plain name of a kind of claim */
export const proofKindName = (kind: ProofKind): string =>
  ({ dispute_game: 'Dispute game', assertion: 'Assertion', lighter_batch: 'Batch' })[kind];

/**
 * Lighter's batches over the written `days`, one row like chainProofs gives for claims: how many, the mean gap from its
 * first day in the window on, and the longest gap, counting the time from its latest batch to `newest`
 */
export function batchProofs(rows: FctBridgeProofDaily[], days: string[], newest: number): ChainProofs[] {
  const batches = rows.filter(row => row.kind === 'lighter_batch' && row.chain);
  if (!batches.length) return [];
  const first = batches.reduce(
    (min, row) => ((row.day_start_date ?? '') < min ? (row.day_start_date ?? '') : min),
    '~'
  );
  const sum = (field: 'created_count' | 'contested_count' | 'resolved_for_count' | 'resolved_against_count'): number =>
    batches.reduce((total, row) => total + (row[field] ?? 0), 0);
  const created = sum('created_count');
  const latest = Math.max(0, ...batches.map(row => row.latest_created_date_time ?? 0));
  const gaps = batches.map(row => row.max_gap_seconds ?? 0);
  return [
    {
      chain: batches[0]?.chain ?? '',
      sharedWith: [],
      kind: 'lighter_batch',
      created,
      contested: sum('contested_count'),
      resolvedFor: sum('resolved_for_count'),
      resolvedAgainst: sum('resolved_against_count'),
      averageGap: created > 0 ? (days.filter(day => day >= first).length * DAY_SECONDS) / created : null,
      longestGap: Math.max(latest ? Math.max(0, newest - latest) : 0, ...gaps),
    },
  ];
}

/** Whether a chain proves withdrawals on Ethereum before finalizing them: its daily rows count proofs */
export const hasProofStep = (rows: FctBridgeWithdrawalDaily[], chain: string): boolean =>
  rows.some(row => row.chain === chain && row.proven_count !== null && row.proven_count !== undefined);

/** The time of the latest contract change covering `chain`, in unix seconds */
export function lastChange(rows: FctBridgeContractChange[], chain: BridgeChain): number | undefined {
  const times = rows.filter(row => coversChain(row, chain) && row.block_date_time).map(row => row.block_date_time ?? 0);
  return times.length ? Math.max(...times) : undefined;
}

export interface FinalizationTimes {
  chain: string;
  finalized: number;
  /** Seconds from proof to finalization, over the withdrawals one account proved; null when there are none */
  median: number | null;
  p90: number | null;
}

/** The nearest-rank quantile of sorted values */
const quantile = (sorted: number[], q: number): number | null =>
  sorted.length ? (sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))] as number) : null;

/**
 * Each chain's withdrawals finalized in [start, end): how many, and the median and p90 time from their proof to
 * finalization. The times count only withdrawals one account proved, since the portal keeps a proof per account and
 * the timing would otherwise start from whichever proof came last, not the one the finalization used.
 */
export function finalizationTimes(withdrawals: FctOpWithdrawal[], start: number, end: number): FinalizationTimes[] {
  const byChain = new Map<string, { finalized: number; durations: number[] }>();
  for (const withdrawal of withdrawals) {
    const finalized = withdrawal.finalized_date_time;
    const proven = withdrawal.last_proven_date_time;
    if (!withdrawal.finalized || !finalized || finalized < start || finalized >= end || !withdrawal.chain) continue;
    const entry = byChain.get(withdrawal.chain) ?? { finalized: 0, durations: [] };
    entry.finalized += 1;
    if (proven && (withdrawal.proof_submitters?.length ?? 0) <= 1) entry.durations.push(finalized - proven);
    byChain.set(withdrawal.chain, entry);
  }
  return [...byChain].map(([chain, { finalized, durations }]) => {
    const sorted = durations.sort((a, b) => a - b);
    return { chain, finalized, median: quantile(sorted, 0.5), p90: quantile(sorted, 0.9) };
  });
}

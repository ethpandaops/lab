import type { FctValidatorStakeByWithdrawalAddressDaily } from '@/api/types.gen';
import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import { OUTSIDE_TABLE_ETH, type HolderView, type MergeMode } from '@/pages/ethereum/post-quantum/orbit/constants';

import { byCoreStake, holderOf, type CoreEntity } from './core';

const GWEI = 1e9;

/** Validators of one entity that withdraw to one address */
export interface AddressGroup {
  entity: string;
  /** Whose the address is, who decides whether it merges */
  organisation: string;
  validators: number;
  eth: number;
  /** 0x02 validators at the group's address, whoever holds them, which a merge needs as its target */
  compoundingValidators: number;
  /** Each validator at 512 ETH or more, largest first */
  largeEth: number[];
}

/**
 * Address groups from one day of the withdrawal-address table, at its latest snapshot epoch, skipping rows of zeros a
 * rewrite leaves behind. A merge needs a 0x02 validator anywhere at the address, so each group counts the 0x02
 * validators of its whole address, whoever holds them.
 */
export function addressGroups(rows: FctValidatorStakeByWithdrawalAddressDaily[], view: HolderView): AddressGroup[] {
  const latest = Math.max(0, ...rows.map(row => row.epoch ?? 0));
  const current = rows.filter(row => row.validator_count && (row.epoch ?? 0) === latest);
  const compounding = new Map<string, number>();
  for (const row of current) {
    const address = row.withdrawal_address ?? '';
    compounding.set(address, (compounding.get(address) ?? 0) + (row.compounding_validator_count ?? 0));
  }
  return current.map(row => ({
    entity: holderOf(row, view),
    organisation: row.organisation || UNATTRIBUTED,
    validators: row.validator_count ?? 0,
    eth: (row.effective_balance ?? 0) / GWEI,
    compoundingValidators: compounding.get(row.withdrawal_address ?? '') ?? 0,
    largeEth: (row.large_effective_balances ?? []).map(b => b / GWEI),
  }));
}

/** One entity's active validators, so an exit can take all of them out */
export interface EntityTotal {
  entity: string;
  validators: number;
}

export interface ForkRulesScenario {
  coreSize: number;
  maxBalanceEth: number;
  merge: MergeMode;
  /** Organisations that merge when `merge` is 'chosen' */
  mergers: string[];
  /** Entities that miss key registration and are exited at the fork */
  exits: string[];
}

export interface ForkRulesCore {
  entities: CoreEntity[];
  coreEth: number;
}

/**
 * Validators after a merge folds a group's stake into as few as possible of at most `maxEth`, largest first. A group
 * merges only into a 0x02 validator it already has.
 */
export function mergeGroup(group: AddressGroup, maxEth: number): number[] | null {
  if (group.compoundingValidators === 0 || group.eth <= 0) return null;
  const full = Math.floor(group.eth / maxEth);
  const rest = group.eth - full * maxEth;
  return [...Array.from({ length: full }, () => maxEth), ...(rest > 0 ? [rest] : [])];
}

/**
 * The core if the fork happened with today's validators: exited entities' stake leaves, merging groups fold into validators of at most the new max
 * effective balance, and the largest validators take the seats. Everyone else is assumed to register a key.
 */
export function forkRulesCore(
  groups: AddressGroup[],
  totals: EntityTotal[],
  activeValidators: number,
  scenario: ForkRulesScenario
): ForkRulesCore {
  const exits = new Set(scenario.exits);
  const mergers = new Set(scenario.mergers);
  const merges = (group: AddressGroup): boolean =>
    scenario.merge === 'all' || (scenario.merge === 'chosen' && mergers.has(group.organisation));

  let validators = activeValidators;
  for (const total of totals) {
    if (exits.has(total.entity)) validators -= total.validators;
  }

  const outside = { count: validators, eth: OUTSIDE_TABLE_ETH };
  const buckets: Bucket[] = [];
  for (const group of groups) {
    if (exits.has(group.entity)) continue;
    outside.count -= group.validators;
    const merged = merges(group) ? mergeGroup(group, scenario.maxBalanceEth) : null;
    if (merged) {
      for (const eth of merged) buckets.push({ entity: group.entity, eth, count: 1 });
      continue;
    }
    for (const eth of group.largeEth) buckets.push({ entity: group.entity, eth, count: 1 });
    const unlisted = group.validators - group.largeEth.length;
    const unlistedEth = group.eth - group.largeEth.reduce((sum, eth) => sum + eth, 0);
    if (unlisted > 0 && unlistedEth > 0) {
      buckets.push({ entity: group.entity, eth: unlistedEth / unlisted, count: unlisted });
    }
  }
  if (outside.count > 0) buckets.push({ entity: UNATTRIBUTED, ...outside });

  const byEntity = new Map<string, CoreEntity>();
  for (const { bucket, taken } of fillSeats(buckets, scenario.coreSize)) {
    const row = byEntity.get(bucket.entity) ?? {
      entity: bucket.entity,
      seats: 0,
      coreEth: 0,
      total: null,
    };
    row.seats += taken;
    row.coreEth += taken * bucket.eth;
    byEntity.set(bucket.entity, row);
  }
  const entities = [...byEntity.values()].sort(byCoreStake);
  return {
    entities,
    coreEth: entities.reduce((sum, e) => sum + e.coreEth, 0),
  };
}

/** The seats one bucket takes */
interface Seats {
  bucket: Bucket;
  taken: number;
}

/** Validators of one entity at one effective balance */
interface Bucket {
  entity: string;
  eth: number;
  count: number;
}

/**
 * The largest validators until the core is full. When the last seats fall among validators of the same balance, the
 * per-epoch hash picks among them, so each bucket at that balance gets its share of those seats.
 */
function fillSeats(buckets: Bucket[], coreSize: number): Seats[] {
  const byBalance = new Map<number, Bucket[]>();
  for (const bucket of [...buckets].sort((a, b) => b.eth - a.eth || a.entity.localeCompare(b.entity))) {
    const tied = byBalance.get(bucket.eth);
    if (tied) tied.push(bucket);
    else byBalance.set(bucket.eth, [bucket]);
  }
  const seats: Seats[] = [];
  let left = coreSize;
  for (const tied of byBalance.values()) {
    if (left <= 0) break;
    const count = tied.reduce((sum, b) => sum + b.count, 0);
    if (count <= left) {
      for (const bucket of tied) seats.push({ bucket, taken: bucket.count });
      left -= count;
      continue;
    }
    const shares = tied.map(bucket => ({ bucket, exact: (left * bucket.count) / count }));
    const taken = shares.map(s => Math.floor(s.exact));
    let rest = left - taken.reduce((sum, n) => sum + n, 0);
    const byRemainder = shares
      .map((_, k) => k)
      .sort((a, b) => ((shares[b]?.exact ?? 0) % 1) - ((shares[a]?.exact ?? 0) % 1));
    for (const j of byRemainder) {
      if (rest-- <= 0) break;
      taken[j] = (taken[j] ?? 0) + 1;
    }
    shares.forEach((s, k) => {
      if (taken[k]) seats.push({ bucket: s.bucket, taken: taken[k] });
    });
    left = 0;
  }
  return seats;
}

import type {
  FctValidatorConsolidationByEntityDaily,
  FctValidatorQueueByWithdrawalAddressDaily,
  FctValidatorStakeByEntityDaily,
  FctValidatorStakeByWithdrawalAddressDaily,
} from '@/api/types.gen';
import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import { crossings, isAggregate, type CoreEntity } from '@/pages/ethereum/pqai/orbit/utils/core';
import { consolidationChurnEth, EPOCHS_PER_DAY, exitChurnEth } from '@/utils/churn';
import { SPEC, specEth } from '@/utils/consensus-spec';

import { mergedByFork, type MergeHistory, type Staker } from './merging';
import { holderBehind, isCommunity, ownerOf, type Behind, type CountBy, type Decider, type LabelKinds } from './owners';
import { draw, hash } from './random';
import { registeredByFork } from './registration';

const GWEI = 1e9;
const MIN_VALIDATOR_ETH = 32;
/** Max effective balance until the fork */
const MAX_BEFORE_FORK_ETH = specEth(SPEC.MAX_EFFECTIVE_BALANCE_ELECTRA);
/** ETH of deposits the chain can activate per epoch, Gloas's cap included */
const ACTIVATION_CHURN_ETH = specEth(SPEC.MAX_PER_EPOCH_ACTIVATION_CHURN_LIMIT_GLOAS);
/** Largest owners or organisations whose merging is a choice of its own; everyone else merges address by address */
export const LARGEST = 20;
/** Runs behind a result unless a reader asks for another number */
export const RUNS = 1000;
/** Runs a first result shows while the rest go on, so a slider can move without waiting */
export const FIRST_RUNS = 200;
/** Holders whose share of the core is kept for each run */
const SHARED = 25;
/** Validators this large count as large new stake, and show how full their holder makes a merged one */
const LARGE_ETH = 1024;
const MERGED_ETH = 512;
/** Large validators a holder needs before its own habit counts and not everyone's average */
const HABIT = 5;
/** ETH in small validators a staker needs for its merging to be worth following */
const SMALLEST_STAKER_ETH = 2000;
/** The days `spread` is measured over */
const STRAY_DAYS = 126;
/** Runs averaged for the one line the timeline draws until the fork */
const EXPECTED_RUNS = 100;

/** Validators that share a withdrawal address and everyone behind them. Only ones with the same operator merge into one */
export interface StakeGroup extends Behind {
  /** Tells withdrawal addresses apart, the same one for every group at an address and on every day */
  seed: number;
  /** Whether the group is one withdrawal address. The rest of an operator's validators, one per address, is not */
  oneAddress: boolean;
  /** Validators without a balance of their own in `largeEth`, and their stake */
  smallCount: number;
  smallEth: number;
  /** Balances of the validators listed one by one */
  largeEth: number[];
  /** Queued consolidations into the group */
  arrivingEth: number;
  /** Pending deposits: the validators they start, one balance each, and what lands on the ones there */
  deposits: { starting: number[]; eth: number };
}

/** The validators the simulation starts from */
export interface SimulationInput {
  groups: StakeGroup[];
  /** Who merges before the fork, and what stakers in each position did in the past */
  stakers: Staker[];
  mergeHistory: MergeHistory;
  /** How full a holder makes a merged validator, as a share of the maximum: its own habit, or everyone's average */
  fullness: { average: number; own: Readonly<Record<string, number>> };
  /** ETH a day that deposits add and exits take: what we expect until the fork, and what the last month saw */
  deposited: Flow;
  exited: Flow;
  /** Share of newly deposited ETH that arrives in large validators */
  largeDeposits: number;
  /** Active validators on the day, and those of them that won't be there at the fork */
  active: {
    validators: number;
    eth: number;
    /** 0x00 validators, which the fork exits */
    legacy: number;
    exiting: Waiting;
    consolidating: Waiting;
  };
}

/** ETH a day */
export interface Flow {
  expected: number;
  lastMonth: number;
}

/** Validators in a queue to leave */
interface Waiting {
  validators: number;
  eth: number;
}

/** Which of the largest merge: as many as `count`, picked anew each run or from one end of the list */
export interface MergerCount {
  count: number;
  pick: 'random' | 'largest' | 'smallest';
}

export interface SimulationParams {
  /** Days from the snapshot to the fork */
  days: number;
  /** Merging, deposits and exits until the fork, as a share of what we expect */
  consolidationPace: number;
  entryPace: number;
  exitPace: number;
  /** Which daily deposits and exits those shares are of */
  flow: keyof Flow;
  /** Whether owners or organisations decide who merges */
  decider: Decider;
  /** Whether each of Lido's node operators counts, and decides, on its own */
  splitLido: boolean;
  /** Whether validators in Lido's community module merge like any others */
  communityMerges: boolean;
  /** Which of the largest merge, or the ones that always do by name */
  mergers: MergerCount | readonly string[];
  /** Share of its stake each of the largest merges, and the ones that merge another share */
  mergedShare: number;
  mergedShares: Readonly<Record<string, number>>;
  /** Chance that any other withdrawal address merges */
  othersChance: number;
  /** Days stakers have to register the new key each validator needs, or null when all make it. The rest exit */
  registerDays: number | null;
  /** Max effective balance after the fork */
  maxBalanceEth: number;
  coreSize: number;
  /** Draws another set of runs. The same seed always draws the same ones */
  seed: number;
  /**
   * How far runs stray from the model on the way to the fork, in how many small validators there are and in how many
   * large ones. It grows with the square root of the time to the fork.
   */
  spread: number;
  /** Days from the snapshot to Glamsterdam, which raises how much can leave a day */
  glamsterdam: number;
}

/** A value's middle run and the range the middle 90% of runs fall in */
export interface Spread {
  median: number;
  low: number;
  high: number;
}

interface SimulatedHolder {
  entity: string;
  /** Share of the core's stake */
  share: Spread;
  /** Its validators after merging, in and out of the core */
  validators: Spread;
  /** Its stake at the fork, which merging doesn't change */
  eth: number;
  /** Share of runs in which the holder is among the fewest that pass ⅓, ½ and ⅔ */
  passing: number[];
}

interface SimulatedRun {
  coreEth: number;
  coreShare: number;
  validators: number;
  smallestSeatEth: number;
  /** Fewest holders that pass ⅓, ½ and ⅔ of the core, or null when every named holder together falls short */
  needed: Array<number | null>;
}

export interface SimulationResult {
  runs: SimulatedRun[];
  coreEth: Spread;
  /** Share of all stake in the core */
  coreShare: Spread;
  validators: Spread;
  smallestSeatEth: Spread;
  holders: SimulatedHolder[];
  /** The first `SHARED` holders' shares of the core in each run, one run after another */
  shares: Float32Array<ArrayBuffer>;
  /** Largest owners or organisations at the fork, whose merging the params decide */
  largest: string[];
  /** If every validator with a new key voted: their stake in the average run, and the fewest that pass ⅓, ½ and ⅔ */
  everyone: { eth: number; needed: Array<number | null> };
  /** Active validators from the snapshot to the fork, before anything merges */
  timeline: Array<{ day: number; validators: number }>;
}

const label = (value: string | undefined): string => value || UNATTRIBUTED;
export const pairKey = (organisation: string, operatorOrganisation: string): string =>
  `${organisation}\n${operatorOrganisation}`;
const sum = (values: readonly number[]): number => values.reduce((total, v) => total + v, 0);

type Keyed = Pick<
  FctValidatorStakeByWithdrawalAddressDaily,
  'withdrawal_address' | 'organisation' | 'allocator' | 'operator_organisation' | 'operator' | 'principal' | 'custodian'
>;
const groupKey = (row: Keyed): string =>
  [
    row.withdrawal_address,
    row.organisation,
    row.allocator,
    row.operator_organisation,
    row.operator,
    row.principal,
    row.custodian,
  ].join('\n');

/** The rows of the latest snapshot in `rows`: a day rewritten while it is read can hold an earlier one too */
function latestSnapshot<T extends { epoch?: number }>(rows: T[]): T[] {
  const latest = rows.reduce((max, row) => Math.max(max, row.epoch ?? 0), 0);
  return rows.filter(row => (row.epoch ?? 0) === latest);
}

/** Takes `leaving` balances out of `large`, one for one */
function without(large: number[], leaving: number[]): number[] {
  const left = [...large];
  for (const eth of leaving) {
    const at = left.indexOf(eth);
    if (at >= 0) left.splice(at, 1);
  }
  return left;
}

/**
 * What pending deposits do at an address. Ones for about one validator's stake each start new validators, and larger ones
 * land like consolidations do.
 */
function deposits(queue: FctValidatorQueueByWithdrawalAddressDaily | undefined): StakeGroup['deposits'] {
  const deposited = (queue?.deposit_amount ?? 0) / GWEI;
  const each = Math.max(MIN_VALIDATOR_ETH, deposited / Math.max(1, queue?.deposit_count ?? 0));
  if (each >= 2 * MIN_VALIDATOR_ETH) return { starting: [], eth: deposited };
  const starting = Array.from({ length: Math.floor(deposited / each + 1e-9) }, () => each);
  return { starting, eth: Math.max(0, deposited - sum(starting)) };
}

export interface SimulationRows {
  kinds: LabelKinds;
  addresses: FctValidatorStakeByWithdrawalAddressDaily[];
  entities: FctValidatorStakeByEntityDaily[];
  queues: FctValidatorQueueByWithdrawalAddressDaily[];
  /** What each entity merged, on every day since it became possible */
  consolidations: FctValidatorConsolidationByEntityDaily[];
  mergeHistory: MergeHistory;
  deposited: Flow;
  exited: Flow;
  largeDeposits: number;
  /** First day of the stretch before the snapshot */
  recentFrom: string;
}

/**
 * The validators that can sit in the first core, and the pace their stake moves at. Validators already exiting are
 * left out, since the first core only takes ones that aren't, and so are the sources of queued consolidations, whose
 * stake is counted at its target: the fork applies every consolidation still queued. 0x00 validators can't register a
 * post-quantum key, so the fork exits them.
 */
export function simulationInput(rows: SimulationRows): SimulationInput {
  const queues = new Map(latestSnapshot(rows.queues).map(row => [groupKey(row), row]));
  const listed = new Map<string, { count: number; eth: number }>();
  const groups: StakeGroup[] = [];
  const list = (organisation: string, operator: string, count: number, eth: number): void => {
    const entry = listed.get(pairKey(organisation, operator)) ?? { count: 0, eth: 0 };
    listed.set(pairKey(organisation, operator), { count: entry.count + count, eth: entry.eth + eth });
  };

  for (const row of latestSnapshot(rows.addresses)) {
    if (!row.validator_count) continue;
    const key = groupKey(row);
    const queue = queues.get(key);
    queues.delete(key);
    const eth = (row.effective_balance ?? 0) / GWEI;
    const leavingCount = (queue?.exit_count ?? 0) + (queue?.active_consolidation_source_count ?? 0);
    const leavingEth =
      ((queue?.exit_effective_balance ?? 0) + (queue?.active_consolidation_source_effective_balance ?? 0)) / GWEI;
    const large = (row.large_effective_balances ?? []).map(b => b / GWEI);
    const largeEth = without(
      large,
      (queue?.exit_large_effective_balances ?? []).map(b => b / GWEI)
    );
    const count = Math.max(0, row.validator_count - leavingCount);
    const smallCount = Math.max(0, count - largeEth.length);
    groups.push({
      seed: hash(row.withdrawal_address ?? ''),
      owner: ownerOf(row, rows.kinds),
      organisation: label(row.organisation),
      operatorOrganisation: label(row.operator_organisation),
      operator: label(row.operator),
      oneAddress: true,
      smallCount,
      smallEth: smallCount > 0 ? Math.max(0, eth - leavingEth - sum(largeEth)) : 0,
      largeEth,
      arrivingEth: (queue?.consolidation_target_effective_balance ?? 0) / GWEI,
      deposits: deposits(queue),
    });
    list(label(row.organisation), label(row.operator_organisation), row.validator_count, eth);
  }

  for (const row of queues.values()) {
    if (!row.withdrawal_address) continue;
    const [organisation, operator] = [label(row.organisation), label(row.operator_organisation)];
    const eth = ((row.exit_effective_balance ?? 0) + (row.active_consolidation_source_effective_balance ?? 0)) / GWEI;
    list(organisation, operator, (row.exit_count ?? 0) + (row.active_consolidation_source_count ?? 0), eth);
    const arrivingEth = (row.consolidation_target_effective_balance ?? 0) / GWEI;
    const pending = deposits(row);
    if (pending.starting.length === 0 && arrivingEth + pending.eth < MIN_VALIDATOR_ETH) continue;
    groups.push({
      seed: hash(row.withdrawal_address),
      owner: ownerOf(row, rows.kinds),
      organisation,
      operatorOrganisation: operator,
      operator: label(row.operator),
      oneAddress: true,
      smallCount: 0,
      smallEth: 0,
      largeEth: [],
      arrivingEth,
      deposits: pending,
    });
  }

  const totals = new Map<string, { organisation: string; operator: string; count: number; eth: number }>();
  for (const row of latestSnapshot(rows.entities)) {
    if (row.credential_type === '0x00') continue;
    const [organisation, operator] = [label(row.organisation), label(row.operator_organisation)];
    const key = pairKey(organisation, operator);
    const total = totals.get(key) ?? { organisation, operator, count: 0, eth: 0 };
    total.count += row.active_validator_count ?? 0;
    total.eth += (row.active_effective_balance ?? 0) / GWEI;
    totals.set(key, total);
  }
  for (const [key, total] of totals) {
    const count = total.count - (listed.get(key)?.count ?? 0);
    const eth = total.eth - (listed.get(key)?.eth ?? 0);
    if (count <= 0 || eth <= 0) continue;
    groups.push({
      seed: 0,
      owner: ownerOf(total, rows.kinds),
      organisation: total.organisation,
      operatorOrganisation: total.operator,
      operator: total.operator,
      oneAddress: false,
      smallCount: count,
      smallEth: Math.max(eth, count),
      largeEth: [],
      arrivingEth: 0,
      deposits: { starting: [], eth: 0 },
    });
  }

  const entities = latestSnapshot(rows.entities);
  const waiting = latestSnapshot(rows.queues);
  const validatorsOf = (table: FctValidatorStakeByEntityDaily[]): number =>
    sum(table.map(row => row.active_validator_count ?? 0));
  return {
    groups,
    stakers: stakersOf(rows, groups),
    mergeHistory: rows.mergeHistory,
    fullness: fullness(groups),
    deposited: rows.deposited,
    exited: rows.exited,
    largeDeposits: rows.largeDeposits,
    active: {
      validators: validatorsOf(entities),
      eth: sum(entities.map(row => (row.active_effective_balance ?? 0) / GWEI)),
      legacy: validatorsOf(entities.filter(row => row.credential_type === '0x00')),
      exiting: {
        validators: sum(waiting.map(row => row.exit_count ?? 0)),
        eth: sum(waiting.map(row => (row.exit_effective_balance ?? 0) / GWEI)),
      },
      consolidating: {
        validators: sum(waiting.map(row => row.active_consolidation_source_count ?? 0)),
        eth: sum(waiting.map(row => (row.active_consolidation_source_effective_balance ?? 0) / GWEI)),
      },
    },
  };
}

/** Whether a group has small validators, and others at the address for them to merge with */
const canMergeSmall = (g: StakeGroup): boolean =>
  g.oneAddress &&
  g.smallCount > 0 &&
  g.smallCount + g.largeEth.length >= 2 &&
  g.smallEth / g.smallCount < 2 * MIN_VALIDATOR_ETH;

/**
 * Who merges before the fork. The queue holds what was asked for, so stake still in it counts as merged over the last
 * stretch, with what the queue moved in that time. Only merges of 32 ETH validators count, since those are what is
 * predicted: `merged_effective_balance` is nearly all stake that already sat in large validators.
 */
function stakersOf(rows: SimulationRows, groups: StakeGroup[]): Staker[] {
  const stakers = new Map<string, Staker>();
  const at = (organisation: string, operatorOrganisation: string): Staker => {
    const key = pairKey(organisation, operatorOrganisation);
    const staker = stakers.get(key) ?? { organisation, operatorOrganisation, smallEth: 0, recentEth: 0, mergedEth: 0 };
    stakers.set(key, staker);
    return staker;
  };
  for (const g of groups) if (canMergeSmall(g)) at(g.organisation, g.operatorOrganisation).smallEth += g.smallEth;
  for (const row of rows.consolidations) {
    const eth = (row.consolidated_effective_balance ?? 0) / GWEI;
    const staker = at(label(row.organisation), label(row.operator_organisation));
    staker.mergedEth += eth;
    if ((row.day_start_date ?? '') >= rows.recentFrom) staker.recentEth += eth;
  }
  for (const row of latestSnapshot(rows.queues)) {
    const eth = (row.consolidation_source_effective_balance ?? 0) / GWEI;
    if (eth <= 0) continue;
    const staker = at(label(row.organisation), label(row.operator_organisation));
    staker.mergedEth += eth;
    staker.recentEth += eth;
  }
  return [...stakers.values()].filter(s => s.smallEth >= SMALLEST_STAKER_ETH);
}

/** How full each organisation's large validators are, weighted by stake, against today's maximum */
function fullness(groups: StakeGroup[]): SimulationInput['fullness'] {
  const totals = new Map<string, { count: number; eth: number; squared: number }>();
  for (const { organisation, largeEth } of groups) {
    const total = totals.get(organisation) ?? { count: 0, eth: 0, squared: 0 };
    for (const eth of largeEth) {
      if (eth < MERGED_ETH) continue;
      total.count += 1;
      total.eth += eth;
      total.squared += eth * eth;
    }
    totals.set(organisation, total);
  }
  const known = [...totals].filter(([, t]) => t.count >= HABIT);
  const eth = sum(known.map(([, t]) => t.eth));
  const full = (squared: number, of: number): number => Math.min(1, squared / of / MAX_BEFORE_FORK_ETH);
  return {
    average: eth > 0 ? full(sum(known.map(([, t]) => t.squared)), eth) : 1,
    own: Object.fromEntries(known.map(([organisation, t]) => [organisation, full(t.squared, t.eth)])),
  };
}

/** Validators at one balance: [balance in ETH, how many]. A projected count need not be whole */
type Validators = Array<[eth: number, count: number]>;

const stakeOf = (validators: Validators): number => validators.reduce((total, [eth, count]) => total + eth * count, 0);
const countOf = (validators: Validators): number => validators.reduce((total, [, count]) => total + count, 0);

/** `eth` in as few validators of at most `maxEth` as it takes, or in 32 ETH ones when it is too little for a larger one */
function packed(eth: number, maxEth: number): Validators {
  const full = Math.floor(eth / maxEth);
  const rest = eth - full * maxEth;
  const validators: Validators = full > 0 ? [[maxEth, full]] : [];
  if (rest > MIN_VALIDATOR_ETH) validators.push([rest, 1]);
  else if (rest > 0) validators.push([MIN_VALIDATOR_ETH, rest / MIN_VALIDATOR_ETH]);
  return validators;
}

/** `validators` after `eth` lands on them: the largest fill up first, and what doesn't fit forms new ones */
function withArriving(validators: Validators, eth: number): Validators {
  if (eth <= 0) return validators;
  const result: Validators = [];
  let left = eth;
  for (const [balance, count] of [...validators].sort((a, b) => b[0] - a[0])) {
    const room = (MAX_BEFORE_FORK_ETH - balance) * count;
    if (balance < 2 * MIN_VALIDATOR_ETH || room <= 0 || left <= 0) {
      result.push([balance, count]);
      continue;
    }
    const filled = Math.min(room, left);
    result.push([balance + filled / count, count]);
    left -= filled;
  }
  return left > 0 ? [...result, ...packed(left, MAX_BEFORE_FORK_ETH)] : result;
}

/** `validators` without `eth` of their stake, smallest first */
function withoutStake(validators: Validators, eth: number): Validators {
  let left = eth;
  return [...validators]
    .sort((a, b) => a[0] - b[0])
    .flatMap(([balance, count]): Validators => {
      const taken = Math.min(count, left / balance);
      left -= taken * balance;
      return count - taken > 1e-9 ? [[balance, count - taken]] : [];
    });
}

/** A group's validators on the day of the fork, with none of its small ones merged since the snapshot */
interface ForkGroup {
  group: StakeGroup;
  validators: Validators;
  /** Whether it is an address with more than one validator on the day of the snapshot, so it has something to merge */
  canMerge: boolean;
}

/** `validators` with every count times `by(eth)` */
const scaled = (validators: Validators, by: (eth: number) => number): Validators =>
  validators.map(([eth, count]) => [eth, count * by(eth)]);

/**
 * Every group at the fork, with the queues settled and stake added and taken since the snapshot. Pending deposits land
 * where they were sent, and later ones as more of the validators stakers already run, large and small, all no faster
 * than the chain activates them. Exits take the same share of everyone's stake, smallest validators first.
 */
function groupsAtFork(input: SimulationInput, params: SimulationParams): ForkGroup[] {
  const { days } = params;
  const room = ACTIVATION_CHURN_ETH * EPOCHS_PER_DAY * days;
  const pending = sum(input.groups.map(g => g.deposits.eth + sum(g.deposits.starting)));
  const landed = pending > 0 ? Math.min(1, room / pending) : 0;
  const settled = input.groups.map((group): ForkGroup => {
    const own: Validators = group.largeEth.map(eth => [eth, 1]);
    if (landed > 0) own.push(...group.deposits.starting.map((eth): [number, number] => [eth, landed]));
    if (group.smallCount > 0) own.push([group.smallEth / group.smallCount, group.smallCount]);
    const validators = withArriving(own, group.arrivingEth + group.deposits.eth * landed);
    return { group, validators, canMerge: group.oneAddress && countOf(validators) >= 2 };
  });

  const total = sum(settled.map(e => stakeOf(e.validators)));
  if (total <= 0) return [];
  const added = Math.max(0, Math.min(room - pending, input.deposited[params.flow] * params.entryPace * days));
  const isLarge = (eth: number): boolean => eth >= LARGE_ETH;
  const large = sum(settled.map(e => stakeOf(e.validators.filter(([eth]) => isLarge(eth)))));
  const addedLarge = large <= 0 ? 0 : large >= total ? added : added * input.largeDeposits;
  const growth = [1 + (added - addedLarge) / Math.max(1, total - large), 1 + addedLarge / Math.max(1, large)] as const;
  const exited = Math.min(1, (input.exited[params.flow] * params.exitPace * days) / (total + added));
  return settled
    .map(e => {
      const grown = added > 0 ? scaled(e.validators, eth => growth[isLarge(eth) ? 1 : 0]) : e.validators;
      return { ...e, validators: exited > 0 ? withoutStake(grown, stakeOf(grown) * exited) : grown };
    })
    .filter(e => e.validators.length > 0);
}

/** Validators of one holder that merge at the fork together or not at all, before and after they merge */
interface Part {
  holder: number;
  /** Validators before the fork, each group's with the staker that merges its small ones on the way there */
  apart: Array<{ validators: Validators; staker: number; size: number }>;
  /** What the ones that merge become, and how much of what is apart they take, smallest first. Null when they never do */
  merged: { validators: Validators; eth: number } | null;
  /** ETH in validators smaller than `size`, all of it before any merged on the way to the fork */
  below: { eth: number; size: number };
  /** Which of the largest decides whether they merge, or null when their withdrawal address does */
  decider: string | null;
  /** What tells its decision apart from others': the withdrawal address, and the node operator where each decides */
  seed: number;
  /** Who registers its new keys, and at which withdrawal address */
  organisation: string;
  address: number;
}

/** Validators of many parts end to end, so a run can walk them without following objects */
class FlatValidators {
  readonly eth: number[] = [];
  readonly count: number[] = [];
  readonly holder: number[] = [];
  /** How the count changes once a staker has merged all its small validators, and which staker's merging does it */
  readonly change: number[] = [];
  readonly staker: number[] = [];

  add(holder: number, eth: number, count: number, change = 0, staker = 0): void {
    this.eth.push(eth);
    this.count.push(count);
    this.holder.push(holder);
    this.change.push(change);
    this.staker.push(staker);
  }

  get length(): number {
    return this.eth.length;
  }
}

const MISS = hash('miss');
/** Steps that spread the runs evenly between 0 and 1, and over both together, so the middle run is the model's */
const SMALL_STEP = 0.7548776662466927;
const LARGE_STEP = 0.5698402909980532;

/** What a run's number of validators is of the model's after `days`, for a `number` from 0 to 1. Half are above it */
function strayed(days: number, spread: number, number: number): number {
  const odds = Math.min(0.995, Math.max(0.005, number));
  return (odds / (1 - odds)) ** (spread * Math.sqrt(days / STRAY_DAYS));
}

/** The validators of `eth` as its holder would merge it, or null when one validator already holds it */
const mergedOf = (eth: number, size: number): Part['merged'] =>
  eth <= MIN_VALIDATOR_ETH ? null : { validators: packed(eth, size), eth };

function spread(values: ArrayLike<number>): Spread {
  const sorted = Float64Array.from(values).sort();
  const at = (q: number): number => {
    const position = (sorted.length - 1) * q;
    const low = Math.floor(position);
    const from = sorted[low] ?? 0;
    return from + ((sorted[Math.ceil(position)] ?? from) - from) * (position - low);
  };
  return { median: at(0.5), low: at(0.05), high: at(0.95) };
}

/** Stake that has left a queue by `day`, where each fork lets another amount leave an epoch */
const leftQueue = (day: number, glamsterdam: number, perEpoch: (fork: 'electra' | 'gloas') => number): number =>
  EPOCHS_PER_DAY *
  (Math.min(day, glamsterdam) * perEpoch('electra') + Math.max(0, day - glamsterdam) * perEpoch('gloas'));

/** Points on the way to the fork, close enough together to show where a queue runs out */
const TIMELINE_POINTS = 40;

/**
 * Active validators from the snapshot, as recorded, to the `atFork` that can sit in the first core, with the 0x00
 * validators the fork exits and the ones still in a queue on top. Exiting and consolidating validators stay active
 * until their turn, so what leaves a day is capped by the chain and not by the pace at which stake joins the queues.
 */
function timelineTo(
  atFork: number,
  input: SimulationInput,
  params: SimulationParams,
  expected: Float64Array
): SimulationResult['timeline'] {
  const { active } = input;
  const { days } = params;
  /** ETH merged by a day, each staker's in the same share of what it has left every day */
  const joined = (day: number): number =>
    days > 0 ? sum(input.stakers.map((s, i) => s.smallEth * (1 - (1 - (expected[i] ?? 0)) ** (day / days)))) : 0;
  const merged = joined(days) * (1 / MIN_VALIDATOR_ETH - 1 / MAX_BEFORE_FORK_ETH);
  const start = active.validators - active.legacy - active.exiting.validators - active.consolidating.validators;
  const settled = (day: number): number => {
    if (days <= 0) return atFork;
    const consolidated = joined(days) > 0 ? joined(day) / joined(days) : 0;
    return start - merged * consolidated + (atFork - start + merged) * (day / days);
  };
  const queued = (waiting: Waiting, joining: number, left: number): number => {
    const eth = Math.max(0, waiting.eth + joining - left);
    return eth / (waiting.validators > 0 ? waiting.eth / waiting.validators : MIN_VALIDATOR_ETH);
  };
  const at = (day: number): number =>
    settled(day) +
    active.legacy +
    queued(
      active.exiting,
      input.exited[params.flow] * params.exitPace * day,
      leftQueue(day, params.glamsterdam, fork => exitChurnEth(active.eth, fork))
    ) +
    queued(
      active.consolidating,
      joined(day),
      leftQueue(day, params.glamsterdam, fork => consolidationChurnEth(active.eth, fork))
    );
  const points = Math.min(days, TIMELINE_POINTS);
  return Array.from({ length: points + 1 }, (_, i) => {
    const day = points > 0 ? Math.round((i / points) * days) : 0;
    return { day, validators: day === 0 ? active.validators : at(day) };
  });
}

/** The largest that merge in a run, or in every run when `pick` leaves nothing to chance */
function pickMergers(largest: readonly string[], { count, pick }: MergerCount, run: number, set: number): Set<string> {
  if (pick === 'largest') return new Set(largest.slice(0, count));
  if (pick === 'smallest') return new Set(largest.slice(Math.max(0, largest.length - count)));
  const drawn = largest.map(id => ({ id, number: draw(hash(id), run, set) })).sort((a, b) => a.number - b.number);
  return new Set(drawn.slice(0, count).map(({ id }) => id));
}

/** A simulation that can stop between runs */
export interface RunningSimulation {
  /** Runs finished, out of the ones asked for */
  readonly finished: number;
  readonly done: boolean;
  /** Does one more run, or nothing once done */
  advance: () => void;
  /** What the runs finished so far add up to */
  result: () => SimulationResult;
}

/**
 * The core on the day of the fork, over many runs that differ in who merges, before the fork and at it. At the fork each
 * merging owner or organisation folds its stake into validators as full as it makes them today, per operator, and so
 * does every other withdrawal address that merges. The largest validators then take the core's seats, and holders are
 * counted by `by`.
 */
export function simulation(
  input: SimulationInput,
  params: SimulationParams,
  by: CountBy,
  runs: number
): RunningSimulation {
  const groups = groupsAtFork(input, params);
  const deciderOf = (group: StakeGroup): string => holderBehind(group, params.decider, params.splitLido);
  const stakeBy = (holder: (group: StakeGroup) => string): Array<[string, number]> => {
    const stakes = new Map<string, number>();
    for (const { group, validators } of groups) {
      const id = holder(group);
      stakes.set(id, (stakes.get(id) ?? 0) + stakeOf(validators));
    }
    return [...stakes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const largest = stakeBy(deciderOf)
    .filter(([id]) => !isAggregate(id))
    .slice(0, LARGEST)
    .map(([id]) => id);
  const stakes = new Map(stakeBy(group => holderBehind(group, by, params.splitLido)));

  const holders: string[] = [];
  const holderIndex = new Map<string, number>();
  const indexOf = (group: StakeGroup): number => {
    const id = holderBehind(group, by, params.splitLido);
    const known = holderIndex.get(id);
    if (known !== undefined) return known;
    holderIndex.set(id, holders.length);
    return holders.push(id) - 1;
  };

  const mergedShares = mergedByFork(input.stakers, input.mergeHistory, params.days, params.consolidationPace);
  const stakerIndex = new Map(input.stakers.map((s, i) => [pairKey(s.organisation, s.operatorOrganisation), i]));
  const full = ({ organisation }: StakeGroup): number => input.fullness.own[organisation] ?? input.fullness.average;
  const maxEth = params.maxBalanceEth;
  /** Stakers with validators that can merge on the way to the fork */
  const moving = new Set<number>();
  const parts: Part[] = [];
  const pooled = new Map<string, { part: Part; eth: number; size: number }>();
  const large = new Set(largest);
  for (const { group, validators, canMerge: hasSeveral } of groups) {
    const mayMerge = params.communityMerges || !isCommunity(group);
    const holder = indexOf(group);
    const decider = deciderOf(group);
    const staker =
      hasSeveral && mayMerge ? (stakerIndex.get(pairKey(group.organisation, group.operatorOrganisation)) ?? -1) : -1;
    if (staker >= 0) moving.add(staker);
    const apart = { validators, staker, size: Math.round(MAX_BEFORE_FORK_ETH * full(group)) };
    const size = Math.round(maxEth * full(group));
    const eth = stakeOf(validators.filter(([each]) => each < size));
    if (large.has(decider) && mayMerge) {
      const key = [decider, holder, group.operator, group.organisation].join('\n');
      const pool = pooled.get(key);
      if (pool) {
        pool.part.apart.push(apart);
        pool.eth += eth;
      } else {
        pooled.set(key, {
          part: {
            holder,
            apart: [apart],
            merged: null,
            below: { eth: 0, size },
            decider,
            seed: 0,
            organisation: group.organisation,
            address: group.seed,
          },
          eth,
          size,
        });
      }
    } else {
      const splits = decider !== holderBehind(group, params.decider, false);
      const seed = splits ? group.seed ^ hash(group.operator) : group.seed;
      parts.push({
        holder,
        apart: [apart],
        merged: hasSeveral && mayMerge ? mergedOf(eth, size) : null,
        below: { eth, size },
        decider: null,
        seed,
        organisation: group.organisation,
        address: group.seed,
      });
    }
  }
  for (const { part, eth, size } of pooled.values()) {
    const share = params.mergedShares[part.decider ?? ''] ?? params.mergedShare;
    parts.push({ ...part, below: { eth, size }, merged: mergedOf(eth * share, size) });
  }

  const flat = new FlatValidators();
  const ranges = parts.map(({ holder, apart, merged, below, decider, seed, organisation, address }) => {
    const start = flat.length;
    const lines = apart.flatMap(({ validators, staker, size }) =>
      validators.flatMap(([eth, count]): Array<Parameters<FlatValidators['add']>> => {
        if (staker < 0 || eth >= 2 * MIN_VALIDATOR_ETH) return [[holder, eth, count]];
        const into = Math.max(eth, Math.min(size, eth * count));
        return [
          [holder, eth, count, -count, staker],
          [holder, into, 0, (eth * count) / into, staker],
        ];
      })
    );
    for (const line of lines.sort((a, b) => a[1] - b[1])) flat.add(...line);
    const end = flat.length;
    for (const [eth, count] of merged?.validators ?? []) flat.add(holder, eth, count);
    const stake = sum(apart.map(({ validators }) => stakeOf(validators)));
    const eth = merged?.eth ?? 0;
    return { decider, seed, start, end, mergedEnd: flat.length, eth, below, holder, stake, organisation, address };
  });
  const [ethOf, countIn, holderOf, changeOf, stakerOf] = [
    Float64Array.from(flat.eth),
    Float64Array.from(flat.count),
    Uint32Array.from(flat.holder),
    Float64Array.from(flat.change),
    Uint32Array.from(flat.staker),
  ];
  const binOf = Uint16Array.from(flat.eth, eth => Math.min(maxEth, Math.round(eth)));

  const seatsByBin = new Float64Array(maxEth + 1);
  /** Validators on each line in the run under way */
  const present = new Float64Array(flat.length);
  const coreEth = new Float64Array(holders.length);
  const seats = new Float64Array(holders.length);
  const results: SimulatedRun[] = [];
  const shares = holders.map(() => new Float64Array(runs));
  const validatorRuns = holders.map(() => new Float64Array(runs));
  const passing = holders.map(() => [0, 0, 0]);
  /** Each holder's stake in the model with a new key, added up over the runs */
  const registeredEth = new Float64Array(holders.length);

  const organisations = new Map<string, number>();
  for (const { group, validators } of groups) {
    organisations.set(group.organisation, (organisations.get(group.organisation) ?? 0) + stakeOf(validators));
  }
  const registers =
    params.registerDays === null
      ? null
      : registeredByFork(params.registerDays, organisation => organisations.get(organisation) ?? 0);
  const { mergers } = params;
  const advance = (): void => {
    const run = results.length;
    if (run >= runs) return;
    const merging = 'count' in mergers ? pickMergers(largest, mergers, run, params.seed) : new Set(mergers);
    const mergedBefore = mergedShares(run, params.seed);

    const strays = (step: number): number =>
      strayed(params.days, params.spread, (draw(MISS, 0, params.seed) + (run + 0.5) * step) % 1);
    const [strayedSmall, strayedLarge] = [strays(SMALL_STEP), strays(LARGE_STEP)];

    for (const range of ranges) {
      const { decider, seed, start, end, mergedEnd, eth, below, holder, stake, organisation, address } = range;
      const registered = registers ? registers(organisation, address, run, params.seed) : 1;
      registeredEth[holder] = (registeredEth[holder] ?? 0) + stake * registered;
      const merges =
        mergedEnd > end &&
        (decider === null ? draw(seed, run, params.seed) < params.othersChance : merging.has(decider));
      let left = 0;
      for (let i = start; i < end; i++) {
        const each = ethOf[i] ?? 0;
        const change = changeOf[i] ?? 0;
        const here =
          ((countIn[i] ?? 0) + (change === 0 ? 0 : change * (mergedBefore[stakerOf[i] ?? 0] ?? 0))) *
          (each < 2 * MIN_VALIDATOR_ETH ? strayedSmall : strayedLarge);
        if (each < below.size || change > 0) left += here * each;
        present[i] = here;
      }
      const ofModel = below.eth > 0 ? left / below.eth : 0;
      let taken = merges ? eth * ofModel : 0;
      for (let i = start; i < end; i++) {
        const each = ethOf[i] ?? 0;
        const here = present[i] ?? 0;
        const gone = taken > 0 ? Math.min(here, taken / each) : 0;
        taken -= gone * each;
        present[i] = here - gone > 1e-9 ? (here - gone) * registered : 0;
      }
      for (let i = end; i < mergedEnd; i++) present[i] = merges ? (countIn[i] ?? 0) * ofModel * registered : 0;
    }

    seatsByBin.fill(0);
    let validators = 0;
    let stake = 0;
    for (let i = 0; i < present.length; i++) {
      const here = present[i] ?? 0;
      if (here <= 0) continue;
      const at = binOf[i] ?? 0;
      seatsByBin[at] = (seatsByBin[at] ?? 0) + here;
      validators += here;
      stake += (ethOf[i] ?? 0) * here;
      const own = validatorRuns[holderOf[i] ?? 0];
      if (own) own[run] = (own[run] ?? 0) + here;
    }

    let left: number = params.coreSize;
    let cutoff = 0;
    let tiedShare = 1;
    for (let eth = maxEth; eth > 0; eth--) {
      const here = seatsByBin[eth] ?? 0;
      if (here <= 0) continue;
      cutoff = eth;
      if (here >= left) {
        tiedShare = left / here;
        break;
      }
      left -= here;
    }

    coreEth.fill(0);
    seats.fill(0);
    let core = 0;
    for (let i = 0; i < present.length; i++) {
      const here = present[i] ?? 0;
      const at = binOf[i] ?? 0;
      if (here <= 0 || at < cutoff) continue;
      const holder = holderOf[i] ?? 0;
      const taken = here * (at === cutoff ? tiedShare : 1);
      const eth = (ethOf[i] ?? 0) * taken;
      coreEth[holder] = (coreEth[holder] ?? 0) + eth;
      seats[holder] = (seats[holder] ?? 0) + taken;
      core += eth;
    }

    const inCore: CoreEntity[] = [];
    for (let i = 0; i < holders.length; i++) {
      const eth = coreEth[i] ?? 0;
      const own = shares[i];
      if (own) own[run] = core > 0 ? eth / core : 0;
      if (eth > 0) inCore.push({ entity: holders[i] ?? '', seats: seats[i] ?? 0, coreEth: eth, total: null });
    }
    const crossed = crossings(inCore, core);
    crossed.forEach((c, t) => {
      for (const e of c.entities ?? []) {
        const counts = passing[holderIndex.get(e.entity) ?? -1];
        if (counts) counts[t] = (counts[t] ?? 0) + 1;
      }
    });
    results.push({
      coreEth: core,
      coreShare: stake > 0 ? core / stake : 0,
      validators,
      smallestSeatEth: cutoff,
      needed: crossed.map(c => c.entities?.length ?? null),
    });
  };

  const expected = new Float64Array(input.stakers.length);
  for (let run = 0; run < EXPECTED_RUNS; run++) {
    const merged = mergedShares(run, params.seed);
    for (const i of moving) expected[i] = (expected[i] ?? 0) + (merged[i] ?? 0) / EXPECTED_RUNS;
  }
  /** Validators at the fork before any merge there, once stakers have merged some of their small ones */
  const countBefore = (merged: Float64Array): number =>
    sum(
      ranges.map(({ start, end }) => {
        let count = 0;
        for (let i = start; i < end; i++) {
          count += (countIn[i] ?? 0) + (changeOf[i] ?? 0) * (merged[stakerOf[i] ?? 0] ?? 0);
        }
        return count;
      })
    );
  const settled = {
    largest,
    timeline: timelineTo(countBefore(expected), input, params, expected),
  };

  const result = (): SimulationResult => {
    const finished = results.length;
    const ranked = holders
      .map((entity, i) => ({
        index: i,
        entity,
        share: spread(shares[i]?.subarray(0, finished) ?? []),
        passing: (passing[i] ?? []).map(n => n / finished),
      }))
      .filter(h => h.share.high > 0)
      .sort(
        (a, b) => b.share.median - a.share.median || b.share.high - a.share.high || a.entity.localeCompare(b.entity)
      );
    const kept = ranked.slice(0, SHARED);
    const sharesByRun = new Float32Array(finished * kept.length);
    kept.forEach((h, k) =>
      shares[h.index]?.subarray(0, finished).forEach((share, run) => (sharesByRun[run * kept.length + k] = share))
    );

    const everyone = holders.map(
      (entity, i): CoreEntity => ({ entity, seats: 0, coreEth: (registeredEth[i] ?? 0) / finished, total: null })
    );
    const stake = sum(everyone.map(h => h.coreEth));

    return {
      ...settled,
      everyone: { eth: stake, needed: crossings(everyone, stake).map(c => c.entities?.length ?? null) },
      runs: [...results],
      coreEth: spread(results.map(r => r.coreEth)),
      coreShare: spread(results.map(r => r.coreShare)),
      validators: spread(results.map(r => r.validators)),
      smallestSeatEth: spread(results.map(r => r.smallestSeatEth)),
      holders: ranked.map(({ index, entity, share, passing: passed }) => ({
        entity,
        share,
        validators: spread(validatorRuns[index]?.subarray(0, finished) ?? []),
        eth: stakes.get(entity) ?? 0,
        passing: passed,
      })),
      shares: sharesByRun,
    };
  };

  return {
    get finished() {
      return results.length;
    },
    get done() {
      return results.length >= runs;
    },
    advance,
    result,
  };
}

/** The result of every run */
export function simulate(
  input: SimulationInput,
  params: SimulationParams,
  by: CountBy,
  runs: number = RUNS
): SimulationResult {
  const running = simulation(input, params, by, runs);
  while (!running.done) running.advance();
  return running.result();
}

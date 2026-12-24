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

import { holderBehind, isCommunity, ownerOf, type Behind, type CountBy, type Decider, type LabelKinds } from './owners';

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

/** Validators that share a withdrawal address and everyone behind them. Only ones with the same operator merge into one */
export interface StakeGroup extends Behind {
  /** Tells withdrawal addresses apart, the same one for every group at an address and on every day */
  seed: number;
  /** Whether the group is one withdrawal address. The rest of an operator's validators, one per address, is not */
  oneAddress: boolean;
  /** Validators without a balance of their own in `largeEth`, and their stake */
  smallCount: number;
  smallEth: number;
  /** Balances of the validators listed one by one, with the ones queued deposits are about to start */
  largeEth: number[];
  /** Queued consolidations into the group, and pending deposits too large for a validator each */
  arrivingEth: number;
}

/** ETH that an organisation's validators at one operator organisation consolidated a day over the last month */
interface Pace {
  organisation: string;
  operatorOrganisation: string;
  consolidatingEth: number;
}

/** The validators the simulation starts from */
export interface SimulationInput {
  groups: StakeGroup[];
  paces: Pace[];
  /** ETH deposited, and that started to exit, a day over the last month */
  depositedPerDay: number;
  exitedPerDay: number;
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
  /** Consolidations, deposits and exits until the fork, as a share of the last month's pace */
  consolidationPace: number;
  entryPace: number;
  exitPace: number;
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
  /** Max effective balance after the fork */
  maxBalanceEth: number;
  coreSize: number;
  /** Draws another set of runs. The same seed always draws the same ones */
  seed: number;
  /** Days from the snapshot to Glamsterdam, which raises how much can leave a day */
  glamsterdam: number;
}

/** A value's middle run and the range nine in ten runs fall in */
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
  /** If every validator voted, as today: all stake at the fork, and the fewest holders that pass ⅓, ½ and ⅔ of it */
  everyone: { eth: number; needed: Array<number | null> };
  /** Active validators from the snapshot to the fork, before anything merges */
  timeline: Array<{ day: number; validators: number }>;
}

const label = (value: string | undefined): string => value || UNATTRIBUTED;
const pairKey = (organisation: string, operatorOrganisation: string): string =>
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

/** A whole number from `text`, the same every time, that tells different texts apart */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  return value >>> 0;
}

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
 * What waits in the queues for an address. Deposits for about one validator's stake each start new validators, and larger
 * ones land like consolidations do.
 */
function arriving(queue: FctValidatorQueueByWithdrawalAddressDaily | undefined): { started: number[]; eth: number } {
  const consolidating = (queue?.consolidation_target_effective_balance ?? 0) / GWEI;
  const deposited = (queue?.deposit_amount ?? 0) / GWEI;
  const each = Math.max(MIN_VALIDATOR_ETH, deposited / Math.max(1, queue?.deposit_count ?? 0));
  if (each >= 2 * MIN_VALIDATOR_ETH) return { started: [], eth: consolidating + deposited };
  const started = Array.from({ length: Math.floor(deposited / each + 1e-9) }, () => each);
  return { started, eth: consolidating + Math.max(0, deposited - sum(started)) };
}

export interface SimulationRows {
  kinds: LabelKinds;
  addresses: FctValidatorStakeByWithdrawalAddressDaily[];
  entities: FctValidatorStakeByEntityDaily[];
  queues: FctValidatorQueueByWithdrawalAddressDaily[];
  consolidations: FctValidatorConsolidationByEntityDaily[];
  /** ETH that joined the consolidation queue, was deposited, and started to exit, a day over the last month */
  requestedPerDay: number;
  depositedPerDay: number;
  exitedPerDay: number;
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
    const { started, eth: arrivingEth } = arriving(queue);
    groups.push({
      seed: hash(row.withdrawal_address ?? ''),
      owner: ownerOf(row, rows.kinds),
      organisation: label(row.organisation),
      operatorOrganisation: label(row.operator_organisation),
      operator: label(row.operator),
      oneAddress: true,
      smallCount,
      smallEth: smallCount > 0 ? Math.max(0, eth - leavingEth - sum(largeEth)) : 0,
      largeEth: [...largeEth, ...started],
      arrivingEth,
    });
    list(label(row.organisation), label(row.operator_organisation), row.validator_count, eth);
  }

  for (const row of queues.values()) {
    if (!row.withdrawal_address) continue;
    const [organisation, operator] = [label(row.organisation), label(row.operator_organisation)];
    const eth = ((row.exit_effective_balance ?? 0) + (row.active_consolidation_source_effective_balance ?? 0)) / GWEI;
    list(organisation, operator, (row.exit_count ?? 0) + (row.active_consolidation_source_count ?? 0), eth);
    const { started, eth: arrivingEth } = arriving(row);
    if (started.length === 0 && arrivingEth < MIN_VALIDATOR_ETH) continue;
    groups.push({
      seed: hash(row.withdrawal_address),
      owner: ownerOf(row, rows.kinds),
      organisation,
      operatorOrganisation: operator,
      operator: label(row.operator),
      oneAddress: true,
      smallCount: 0,
      smallEth: 0,
      largeEth: started,
      arrivingEth,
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
    });
  }

  const entities = latestSnapshot(rows.entities);
  const waiting = latestSnapshot(rows.queues);
  const validatorsOf = (table: FctValidatorStakeByEntityDaily[]): number =>
    sum(table.map(row => row.active_validator_count ?? 0));
  return {
    groups,
    paces: entityPaces(rows),
    depositedPerDay: rows.depositedPerDay,
    exitedPerDay: rows.exitedPerDay,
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

/**
 * Each entity's stake that consolidates a day. The queue moves less than joins it, so who consolidates comes from what
 * it moved and still holds, and how much from what joined it.
 */
function entityPaces(rows: SimulationRows): Pace[] {
  const paces = new Map<string, Pace>();
  const add = (organisation: string, operatorOrganisation: string, eth: number): void => {
    const key = pairKey(organisation, operatorOrganisation);
    const total = (paces.get(key)?.consolidatingEth ?? 0) + eth;
    paces.set(key, { organisation, operatorOrganisation, consolidatingEth: total });
  };
  for (const row of rows.consolidations) {
    const gwei = (row.consolidated_effective_balance ?? 0) + (row.merged_effective_balance ?? 0);
    add(label(row.organisation), label(row.operator_organisation), gwei / GWEI);
  }
  for (const row of latestSnapshot(rows.queues)) {
    const gwei = row.consolidation_source_effective_balance ?? 0;
    add(label(row.organisation), label(row.operator_organisation), gwei / GWEI);
  }
  const all = sum([...paces.values()].map(p => p.consolidatingEth));
  return [...paces.values()].map(p => ({
    ...p,
    consolidatingEth: all > 0 ? (p.consolidatingEth / all) * rows.requestedPerDay : 0,
  }));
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

/** A group's validators on the day of the fork, before anything merges */
interface ForkGroup {
  group: StakeGroup;
  validators: Validators;
  /** Whether it is an address with more than one validator on the day of the snapshot, so it has something to merge */
  canMerge: boolean;
}

/**
 * Every group at the fork, with the queues settled and stake moved at the last month's pace since the snapshot. Each
 * entity consolidates at its own pace until its small validators run out. What deposits add beyond exits, or exits take
 * beyond deposits, is spread over everyone by stake, so it changes how much is staked and not who holds it.
 */
function groupsAtFork(input: SimulationInput, params: SimulationParams): ForkGroup[] {
  const settled = input.groups.map(group => {
    const own: Validators = group.largeEth.map(eth => [eth, 1]);
    if (group.smallCount > 0) own.push([group.smallEth / group.smallCount, group.smallCount]);
    const validators = withArriving(own, group.arrivingEth);
    return { group, validators, canMerge: group.oneAddress && countOf(validators) >= 2 };
  });

  const byEntity = new Map<string, ForkGroup[]>();
  for (const entry of settled) {
    const key = pairKey(entry.group.organisation, entry.group.operatorOrganisation);
    const entries = byEntity.get(key);
    if (entries) entries.push(entry);
    else byEntity.set(key, [entry]);
  }

  const total = sum(settled.map(e => stakeOf(e.validators)));
  if (total <= 0) return [];
  const deposited = Math.min(input.depositedPerDay * params.entryPace, ACTIVATION_CHURN_ETH * EPOCHS_PER_DAY);
  const change = Math.max(-1, ((deposited - input.exitedPerDay * params.exitPace) * params.days) / total);
  if (change < 0) {
    for (const e of settled) e.validators = withoutStake(e.validators, stakeOf(e.validators) * -change);
  }

  for (const pace of input.paces) {
    const entries = byEntity.get(pairKey(pace.organisation, pace.operatorOrganisation)) ?? [];
    const consolidating = pace.consolidatingEth * params.consolidationPace * params.days;
    const small = (e: ForkGroup): number =>
      e.canMerge ? stakeOf(e.validators.filter(([eth]) => eth < 2 * MIN_VALIDATOR_ETH)) : 0;
    const available = sum(entries.map(small));
    if (consolidating <= 0 || available <= 0) continue;
    const share = Math.min(1, consolidating / available);
    for (const e of entries) {
      const moving = small(e) * share;
      if (moving > 0) e.validators = withArriving(withoutStake(e.validators, moving), moving);
    }
  }

  const growth = 1 + Math.max(0, change);
  return settled
    .filter(e => e.validators.length > 0)
    .map(e => ({ ...e, validators: e.validators.map(([eth, count]): [number, number] => [eth, count * growth]) }));
}

/** Validators of one holder that merge together or not at all, before and after they merge */
interface Part {
  holder: number;
  apart: Validators;
  /** Null when they never merge */
  merged: Validators | null;
  /** Which of the largest decides whether they merge, or null when their withdrawal address does */
  decider: string | null;
  /** What tells its decision apart from others': the withdrawal address, and the node operator where each decides */
  seed: number;
}

/** Validators of many parts end to end, so a run can walk them without following objects */
class FlatValidators {
  readonly eth: Float64Array;
  readonly count: Float64Array;
  readonly bin: Uint16Array;
  private size = 0;

  constructor(length: number) {
    this.eth = new Float64Array(length);
    this.count = new Float64Array(length);
    this.bin = new Uint16Array(length);
  }

  /** Adds a part's validators and returns where they start and end */
  add(validators: Validators, maxEth: number): [start: number, end: number] {
    const start = this.size;
    for (const [eth, count] of validators) {
      this.eth[this.size] = eth;
      this.count[this.size] = count;
      this.bin[this.size] = Math.min(maxEth, Math.round(eth));
      this.size += 1;
    }
    return [start, this.size];
  }
}

/**
 * A number from 0 to 1 for `seed` in a run of a `set` of runs. It depends on nothing else, so changing a choice only changes the result
 * through that choice: raising a chance adds merges to a run and never swaps them for others.
 */
function draw(seed: number, run: number, set: number): number {
  let value = Math.imul(seed ^ Math.imul(run + 1, 0x9e3779b1) ^ Math.imul(set, 0x5bd1e995), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 16), 0xc2b2ae35);
  value = Math.imul(value ^ (value >>> 13), 0x27d4eb2f);
  return ((value ^ (value >>> 16)) >>> 0) / 2 ** 32;
}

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

/** Stake of merging validators: `share` of what is below the new maximum, smallest first, and the rest as it was */
function mergedPart(validators: Validators, share: number, maxEth: number): Validators {
  const movable = stakeOf(validators.filter(([eth]) => eth < maxEth)) * share;
  if (movable < 2 * MIN_VALIDATOR_ETH) return validators;
  return [...withoutStake(validators, movable), ...packed(movable, maxEth)];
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
function timelineTo(atFork: number, input: SimulationInput, params: SimulationParams): SimulationResult['timeline'] {
  const { active } = input;
  const { days } = params;
  const small = new Map<string, number>();
  for (const g of input.groups) {
    if (!g.oneAddress || g.smallCount < 2) continue;
    const key = pairKey(g.organisation, g.operatorOrganisation);
    small.set(key, (small.get(key) ?? 0) + g.smallEth);
  }
  const joined = (day: number): number =>
    sum(
      input.paces.map(p =>
        Math.min(
          small.get(pairKey(p.organisation, p.operatorOrganisation)) ?? 0,
          p.consolidatingEth * params.consolidationPace * day
        )
      )
    );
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
      input.exitedPerDay * params.exitPace * day,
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
 * The core on the day of the fork, over many runs that differ in who merges. Within a run each merging owner or
 * organisation folds its stake into validators of at most the new maximum, per operator, and so does every other
 * withdrawal address that merges. The largest validators then take the core's seats, and holders are counted by `by`.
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

  const maxEth = params.maxBalanceEth;
  const parts: Part[] = [];
  const pooled = new Map<string, Part>();
  const large = new Set(largest);
  for (const { group, validators, canMerge: hasSeveral } of groups) {
    const canMerge = hasSeveral && (params.communityMerges || !isCommunity(group));
    const holder = indexOf(group);
    const decider = deciderOf(group);
    if (large.has(decider) && (params.communityMerges || !isCommunity(group))) {
      const key = `${decider}\n${holder}\n${group.operator}`;
      const part = pooled.get(key);
      if (part) part.apart.push(...validators);
      else pooled.set(key, { holder, apart: [...validators], merged: null, decider, seed: 0 });
    } else {
      const splits = decider !== holderBehind(group, params.decider, false);
      const seed = splits ? group.seed ^ hash(group.operator) : group.seed;
      const merged = canMerge ? packed(stakeOf(validators), maxEth) : null;
      parts.push({ holder, apart: validators, merged, decider: null, seed });
    }
  }
  for (const part of pooled.values()) {
    const share = params.mergedShares[part.decider ?? ''] ?? params.mergedShare;
    parts.push({ ...part, merged: mergedPart(part.apart, share, maxEth) });
  }

  const flat = new FlatValidators(sum(parts.map(p => p.apart.length + (p.merged?.length ?? 0))));
  const ranges = parts.map(({ holder, apart, merged, decider, seed }) => ({
    holder,
    decider,
    seed,
    apart: flat.add(apart, maxEth),
    merged: merged && flat.add(merged, maxEth),
  }));

  const seatsByBin = new Float64Array(maxEth + 1);
  const coreEth = new Float64Array(holders.length);
  const seats = new Float64Array(holders.length);
  const starts = new Uint32Array(parts.length);
  const ends = new Uint32Array(parts.length);
  const results: SimulatedRun[] = [];
  const shares = holders.map(() => new Float64Array(runs));
  const validatorRuns = holders.map(() => new Float64Array(runs));
  const passing = holders.map(() => [0, 0, 0]);

  const { mergers } = params;
  const advance = (): void => {
    const run = results.length;
    if (run >= runs) return;
    const merging = 'count' in mergers ? pickMergers(largest, mergers, run, params.seed) : new Set(mergers);

    seatsByBin.fill(0);
    let validators = 0;
    let stake = 0;
    ranges.forEach(({ holder, decider, seed, apart, merged }, p) => {
      const merges =
        merged && (decider === null ? draw(seed, run, params.seed) < params.othersChance : merging.has(decider));
      const own = validatorRuns[holder];
      const [start, end] = merges ? merged : apart;
      starts[p] = start;
      ends[p] = end;
      for (let i = start; i < end; i++) {
        const here = flat.count[i] ?? 0;
        const at = flat.bin[i] ?? 0;
        seatsByBin[at] = (seatsByBin[at] ?? 0) + here;
        validators += here;
        if (own) own[run] = (own[run] ?? 0) + here;
        stake += (flat.eth[i] ?? 0) * here;
      }
    });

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
    ranges.forEach(({ holder }, p) => {
      const end = ends[p] ?? 0;
      for (let i = starts[p] ?? 0; i < end; i++) {
        const at = flat.bin[i] ?? 0;
        if (at < cutoff) continue;
        const taken = (flat.count[i] ?? 0) * (at === cutoff ? tiedShare : 1);
        const eth = (flat.eth[i] ?? 0) * taken;
        coreEth[holder] = (coreEth[holder] ?? 0) + eth;
        seats[holder] = (seats[holder] ?? 0) + taken;
        core += eth;
      }
    });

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

  const everyone = [...stakes].map(([entity, eth]): CoreEntity => ({ entity, seats: 0, coreEth: eth, total: null }));
  const total = sum([...stakes.values()]);
  const settled = {
    largest,
    everyone: { eth: total, needed: crossings(everyone, total).map(c => c.entities?.length ?? null) },
    timeline: timelineTo(sum(groups.map(g => countOf(g.validators))), input, params),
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

    return {
      ...settled,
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

import type {
  FctValidatorConsolidationByEntityDaily,
  FctValidatorQueueByWithdrawalAddressDaily,
  FctValidatorStakeByEntityDaily,
  FctValidatorStakeByWithdrawalAddressDaily,
} from '@/api/types.gen';
import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import type { CoreSize, HolderView } from '@/pages/ethereum/pqai/orbit/constants';
import { EPOCHS_PER_DAY } from '@/utils/churn';

import { crossings, holderOf, isAggregate, type CoreEntity } from '@/pages/ethereum/pqai/orbit/utils/core';

const GWEI = 1e9;
const MIN_VALIDATOR_ETH = 32;
/** Max effective balance until the fork */
const MAX_BEFORE_FORK_ETH = 2048;
/** ETH of deposits the chain can activate per epoch, Gloas's cap included */
const ACTIVATION_CHURN_ETH = 256;
/** Largest organisations whose merging is a choice of its own; everyone else merges address by address */
export const LARGEST = 20;
/** Runs behind every result */
export const RUNS = 200;
/** Holders whose share of the core is kept for each run */
const SHARED = 25;

/** Validators that share a withdrawal address, an organisation and an operator */
export interface StakeGroup {
  /** Tells withdrawal addresses apart, the same one for every group at an address and on every day */
  seed: number;
  organisation: string;
  operatorOrganisation: string;
  /** Who runs the keys: only validators with the same operator merge into one */
  operator: string;
  /** Whether the group is one withdrawal address. The rest of an operator's validators, one per address, is not */
  oneAddress: boolean;
  /** Validators without a balance of their own in `largeEth`, and their stake */
  smallCount: number;
  smallEth: number;
  /** Balances of the validators listed one by one */
  largeEth: number[];
  /** Queued consolidations into the group, and pending deposits */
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
}

export interface SimulationParams {
  /** Days from the snapshot to the fork */
  days: number;
  /** Consolidations, deposits and exits until the fork, as a share of the last month's pace */
  consolidationPace: number;
  entryPace: number;
  exitPace: number;
  /** How many of the largest organisations merge, a new pick each run, or the ones that always do */
  mergers: number | readonly string[];
  /** Share of a merging organisation's stake that merges */
  mergedShare: number;
  /** Chance that any other withdrawal address merges */
  othersChance: number;
  /** Max effective balance after the fork */
  maxBalanceEth: number;
  coreSize: CoreSize;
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
  /** Share of runs in which the holder is among the fewest that pass ⅓, ½ and ⅔ */
  passing: number[];
}

export interface SimulatedRun {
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
  /** Largest organisations at the fork, whose merging the params decide */
  largest: string[];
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

export interface SimulationRows {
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
    groups.push({
      seed: hash(row.withdrawal_address ?? ''),
      organisation: label(row.organisation),
      operatorOrganisation: label(row.operator_organisation),
      operator: label(row.operator),
      oneAddress: true,
      smallCount,
      smallEth: smallCount > 0 ? Math.max(0, eth - leavingEth - sum(largeEth)) : 0,
      largeEth,
      arrivingEth: ((queue?.consolidation_target_effective_balance ?? 0) + (queue?.deposit_amount ?? 0)) / GWEI,
    });
    list(label(row.organisation), label(row.operator_organisation), row.validator_count, eth);
  }

  for (const row of queues.values()) {
    if (!row.withdrawal_address) continue;
    const [organisation, operator] = [label(row.organisation), label(row.operator_organisation)];
    const eth = ((row.exit_effective_balance ?? 0) + (row.active_consolidation_source_effective_balance ?? 0)) / GWEI;
    list(organisation, operator, (row.exit_count ?? 0) + (row.active_consolidation_source_count ?? 0), eth);
    const arrivingEth = ((row.consolidation_target_effective_balance ?? 0) + (row.deposit_amount ?? 0)) / GWEI;
    if (arrivingEth < MIN_VALIDATOR_ETH) continue;
    groups.push({
      seed: hash(row.withdrawal_address),
      organisation,
      operatorOrganisation: operator,
      operator: label(row.operator),
      oneAddress: true,
      smallCount: 0,
      smallEth: 0,
      largeEth: [],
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

  return {
    groups,
    paces: entityPaces(rows),
    depositedPerDay: rows.depositedPerDay,
    exitedPerDay: rows.exitedPerDay,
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
}

/**
 * Every group at the fork, with the queues settled and stake moved at the last month's pace since the snapshot. Each
 * entity consolidates at its own pace until its small validators run out. Exits and deposits are spread over everyone
 * by stake, so they change how much is staked and not who holds it.
 */
function groupsAtFork(input: SimulationInput, params: SimulationParams): ForkGroup[] {
  const settled = input.groups.map(group => {
    const own: Validators = group.largeEth.map(eth => [eth, 1]);
    if (group.smallCount > 0) own.push([group.smallEth / group.smallCount, group.smallCount]);
    return { group, validators: withArriving(own, group.arrivingEth) };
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
  const exiting = Math.min(1, (input.exitedPerDay * params.exitPace * params.days) / total);
  if (exiting > 0) {
    for (const e of settled) e.validators = withoutStake(e.validators, stakeOf(e.validators) * exiting);
  }

  for (const pace of input.paces) {
    const entries = byEntity.get(pairKey(pace.organisation, pace.operatorOrganisation)) ?? [];
    const consolidating = pace.consolidatingEth * params.consolidationPace * params.days;
    const small = (e: ForkGroup): number =>
      e.group.oneAddress
        ? stakeOf(e.validators.filter(([eth, count]) => eth < 2 * MIN_VALIDATOR_ETH && count >= 2))
        : 0;
    const available = sum(entries.map(small));
    if (consolidating <= 0 || available <= 0) continue;
    const share = Math.min(1, consolidating / available);
    for (const e of entries) {
      const moving = small(e) * share;
      if (moving >= 2 * MIN_VALIDATOR_ETH) e.validators = withArriving(withoutStake(e.validators, moving), moving);
    }
  }

  const entering =
    Math.min(input.depositedPerDay * params.entryPace, ACTIVATION_CHURN_ETH * EPOCHS_PER_DAY) * params.days;
  const growth = 1 + entering / total;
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
  /** The large organisation that decides whether they merge, or null when their withdrawal address does */
  organisation: string | null;
  /** The withdrawal address's seed */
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
 * A number from 0 to 1 for `seed` in a run. It depends on nothing else, so changing a choice only changes the result
 * through that choice: raising a chance adds merges to a run and never swaps them for others.
 */
function draw(seed: number, run: number): number {
  let value = Math.imul(seed ^ Math.imul(run + 1, 0x9e3779b1), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 16), 0xc2b2ae35);
  value = Math.imul(value ^ (value >>> 13), 0x27d4eb2f);
  return ((value ^ (value >>> 16)) >>> 0) / 2 ** 32;
}

function spread(values: number[]): Spread {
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

/**
 * The core on the day of the fork, over many runs that differ in who merges. Within a run each merging organisation
 * folds its stake into validators of at most the new maximum, per operator, and so does every other withdrawal address
 * that merges. The largest validators then take the core's seats, and holders are counted as `view` says.
 */
export function simulate(
  input: SimulationInput,
  params: SimulationParams,
  view: HolderView,
  runs: number = RUNS
): SimulationResult {
  const groups = groupsAtFork(input, params);
  const stakeByOrganisation = new Map<string, number>();
  for (const { group, validators } of groups) {
    stakeByOrganisation.set(
      group.organisation,
      (stakeByOrganisation.get(group.organisation) ?? 0) + stakeOf(validators)
    );
  }
  const largest = [...stakeByOrganisation]
    .filter(([id]) => !isAggregate(id))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, LARGEST)
    .map(([id]) => id);

  const holders: string[] = [];
  const holderIndex = new Map<string, number>();
  const indexOf = (group: StakeGroup): number => {
    const id = holderOf({ organisation: group.organisation, operator_organisation: group.operatorOrganisation }, view);
    const known = holderIndex.get(id);
    if (known !== undefined) return known;
    holderIndex.set(id, holders.length);
    return holders.push(id) - 1;
  };

  const maxEth = params.maxBalanceEth;
  const parts: Part[] = [];
  const pooled = new Map<string, Part>();
  const large = new Set(largest);
  for (const { group, validators } of groups) {
    const holder = indexOf(group);
    if (large.has(group.organisation)) {
      const key = `${group.organisation}\n${holder}\n${group.operator}`;
      const part = pooled.get(key);
      if (part) part.apart.push(...validators);
      else pooled.set(key, { holder, apart: [...validators], merged: null, organisation: group.organisation, seed: 0 });
    } else {
      const merges = group.oneAddress && countOf(validators) >= 2;
      const merged = merges ? packed(stakeOf(validators), maxEth) : null;
      parts.push({ holder, apart: validators, merged, organisation: null, seed: group.seed });
    }
  }
  for (const part of pooled.values()) {
    parts.push({ ...part, merged: mergedPart(part.apart, params.mergedShare, maxEth) });
  }

  const flat = new FlatValidators(sum(parts.map(p => p.apart.length + (p.merged?.length ?? 0))));
  const ranges = parts.map(({ holder, apart, merged, organisation, seed }) => ({
    holder,
    organisation,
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
  const passing = holders.map(() => [0, 0, 0]);

  const chosen = typeof params.mergers === 'number' ? null : new Set(params.mergers);
  const count = typeof params.mergers === 'number' ? params.mergers : 0;
  const organisationSeeds = largest.map(id => ({ id, seed: hash(id) }));
  for (let run = 0; run < runs; run++) {
    const merging =
      chosen ??
      new Set(
        organisationSeeds
          .map(({ id, seed }) => ({ id, number: draw(seed, run) }))
          .sort((a, b) => a.number - b.number)
          .slice(0, count)
          .map(({ id }) => id)
      );

    seatsByBin.fill(0);
    let validators = 0;
    let stake = 0;
    ranges.forEach(({ organisation, seed, apart, merged }, p) => {
      const merges =
        merged && (organisation === null ? draw(seed, run) < params.othersChance : merging.has(organisation));
      const [start, end] = merges ? merged : apart;
      starts[p] = start;
      ends[p] = end;
      for (let i = start; i < end; i++) {
        const here = flat.count[i] ?? 0;
        const at = flat.bin[i] ?? 0;
        seatsByBin[at] = (seatsByBin[at] ?? 0) + here;
        validators += here;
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
  }

  const ranked = holders
    .map((entity, i) => ({
      index: i,
      entity,
      share: spread([...(shares[i] ?? [])]),
      passing: (passing[i] ?? []).map(n => n / runs),
    }))
    .filter(h => h.share.high > 0)
    .sort((a, b) => b.share.median - a.share.median || b.share.high - a.share.high || a.entity.localeCompare(b.entity));
  const kept = ranked.slice(0, SHARED);
  const sharesByRun = new Float32Array(runs * kept.length);
  kept.forEach((h, k) => shares[h.index]?.forEach((share, run) => (sharesByRun[run * kept.length + k] = share)));

  return {
    runs: results,
    coreEth: spread(results.map(r => r.coreEth)),
    coreShare: spread(results.map(r => r.coreShare)),
    validators: spread(results.map(r => r.validators)),
    smallestSeatEth: spread(results.map(r => r.smallestSeatEth)),
    holders: ranked.map(({ entity, share, passing: passed }) => ({ entity, share, passing: passed })),
    shares: sharesByRun,
    largest,
  };
}

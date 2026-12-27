import type {
  FctValidatorStakeByEntityDaily,
  FctValidatorStakeByWithdrawalAddressDaily,
  FctValidatorTopNByAttributionDaily,
} from '@/api/types.gen';
import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import { CORE_SIZES } from '@/pages/ethereum/pqai/orbit/constants';
import {
  byCoreStake,
  coreDays,
  crossings,
  isAggregate,
  type CoreDay,
  type CoreEntity,
} from '@/pages/ethereum/pqai/orbit/utils/core';

import { holderBehind, ownerOf, type Behind, type CountBy, type Decider, type LabelKinds } from './owners';
import { LARGEST, type SimulationInput } from './simulation';

const GWEI = 1e9;

type Attributed = Pick<
  FctValidatorStakeByWithdrawalAddressDaily,
  'organisation' | 'allocator' | 'operator_organisation' | 'operator' | 'principal'
>;

const behindRow = (row: Attributed, kinds: LabelKinds): Behind => ({
  owner: ownerOf(row, kinds),
  organisation: row.organisation || UNATTRIBUTED,
  operatorOrganisation: row.operator_organisation || UNATTRIBUTED,
  operator: row.operator || UNATTRIBUTED,
});

/** Active stake on the day and who stands behind it */
export interface StakeToday extends Behind {
  validators: number;
  eth: number;
}

/**
 * All active stake on the day: each withdrawal address's, and what is left of each entity's, which is at addresses too
 * small to list or has 0x00 credentials
 */
export function stakeToday(
  addresses: FctValidatorStakeByWithdrawalAddressDaily[],
  entities: FctValidatorStakeByEntityDaily[],
  kinds: LabelKinds
): StakeToday[] {
  const left = new Map<string, StakeToday>();
  const add = (behind: Behind, validators: number, eth: number): void => {
    const key = `${behind.organisation}\n${behind.operatorOrganisation}`;
    const entry = left.get(key) ?? { ...behind, validators: 0, eth: 0 };
    left.set(key, { ...entry, validators: entry.validators + validators, eth: entry.eth + eth });
  };
  for (const row of entities) {
    add(behindRow(row, kinds), row.active_validator_count ?? 0, (row.active_effective_balance ?? 0) / GWEI);
  }
  const listed = addresses.map(row => ({
    ...behindRow(row, kinds),
    validators: row.validator_count ?? 0,
    eth: (row.effective_balance ?? 0) / GWEI,
  }));
  for (const { validators, eth, ...behind } of listed) add(behind, -validators, -eth);
  return [...listed, ...[...left.values()].filter(rest => rest.validators > 0 && rest.eth > 0)];
}

/** Each holder's validators and stake on the day */
export function holdersToday(
  stake: StakeToday[],
  by: CountBy,
  splitLido: boolean
): Map<string, { validators: number; eth: number }> {
  const holders = new Map<string, { validators: number; eth: number }>();
  for (const row of stake) {
    const id = holderBehind(row, by, splitLido);
    const holder = holders.get(id) ?? { validators: 0, eth: 0 };
    holders.set(id, { validators: holder.validators + row.validators, eth: holder.eth + row.eth });
  }
  return holders;
}

/** The core on the day, counted as the results are */
export interface TodayCore extends CoreDay {
  /** Active validators, in and out of the core */
  validators: number;
  /** Fewest holders that pass ⅓, ½ and ⅔ of the core, and of all stake, which is what counts today */
  needed: Array<number | null>;
  neededOfAll: Array<number | null>;
}

const fewest = (entities: CoreEntity[], eth: number): Array<number | null> =>
  crossings(entities, eth).map(c => c.entities?.length ?? null);

/** The rows of the day a simulation starts from that today's core is worked out from */
export interface TodayRows {
  cores: FctValidatorTopNByAttributionDaily[];
  addresses: FctValidatorStakeByWithdrawalAddressDaily[];
  stake: StakeToday[];
  /** Active validators, in and out of the core */
  validators: number;
  kinds: LabelKinds;
}

/**
 * The core of `size` validators on the day. The sizes under discussion are recorded; any other takes the largest
 * validators listed by withdrawal address, which hold 512 ETH or more.
 */
export function coreToday(rows: TodayRows, size: number, by: CountBy, splitLido: boolean): TodayCore | null {
  const holder = (row: Attributed): string => holderBehind(behindRow(row, rows.kinds), by, splitLido);
  const recorded = CORE_SIZES.some(s => s === size);
  const core = recorded
    ? coreDays(
        rows.cores.flatMap(row => (row.top_n === size ? [{ ...row, organisation: holder(row) }] : [])),
        { by: 'organisation', split: [], splitBy: 'organisation' }
      ).at(-1)
    : largestListed(rows, size, holder);
  if (!core) return null;
  const all = [...holdersToday(rows.stake, by, splitLido)].map(
    ([entity, { eth }]): CoreEntity => ({ entity, seats: 0, coreEth: eth, total: null })
  );
  const networkEth = all.reduce((sum, e) => sum + e.coreEth, 0);
  return {
    ...core,
    networkEth,
    validators: rows.validators,
    needed: fewest(core.entities, core.coreEth),
    neededOfAll: fewest(all, networkEth),
  };
}

function largestListed(rows: TodayRows, size: number, holder: (row: Attributed) => string): CoreDay | null {
  const validators = rows.addresses
    .flatMap(row => {
      const id = holder(row);
      return (row.large_effective_balances ?? []).map(gwei => ({ id, eth: gwei / GWEI }));
    })
    .sort((a, b) => b.eth - a.eth)
    .slice(0, size);
  const smallest = validators.at(-1);
  const [first] = rows.addresses;
  if (!smallest || !first || validators.length < size) return null;
  const entities = new Map<string, CoreEntity>();
  for (const { id, eth } of validators) {
    const entity = entities.get(id) ?? { entity: id, seats: 0, coreEth: 0, total: null };
    entities.set(id, { ...entity, seats: entity.seats + 1, coreEth: entity.coreEth + eth });
  }
  return {
    day: first.day_start_date ?? '',
    epoch: first.epoch ?? 0,
    coreEth: validators.reduce((sum, v) => sum + v.eth, 0),
    networkEth: 0,
    minEth: smallest.eth,
    entities: [...entities.values()].sort(byCoreStake),
  };
}

/** The largest owners or organisations a reader can choose from, largest first: the ones the simulation decides for */
export function largestDeciders(
  input: Pick<SimulationInput, 'groups'>,
  decider: Decider,
  splitLido: boolean
): string[] {
  const stake = new Map<string, number>();
  for (const group of input.groups) {
    const id = holderBehind(group, decider, splitLido);
    const eth = group.largeEth.reduce((sum, own) => sum + own, group.smallEth + group.arrivingEth);
    if (!isAggregate(id)) stake.set(id, (stake.get(id) ?? 0) + eth);
  }
  return [...stake]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, LARGEST)
    .map(([id]) => id);
}

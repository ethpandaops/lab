import type {
  FctValidatorConsolidationByEntityDaily,
  FctValidatorExitByEntityDaily,
  FctValidatorOperationDaily,
  FctValidatorQueueByWithdrawalAddressDaily,
  FctValidatorStakeByEntityDaily,
  FctValidatorStakeByWithdrawalAddressDaily,
} from '../../src/api/types.gen.ts';
import {
  POSITIONS,
  positions,
  STRETCH_DAYS,
  type MergeHistory,
  type Position,
} from '../../src/pages/ethereum/pqai/simulator/utils/merging.ts';
import { pairKey, type SimulationInput } from '../../src/pages/ethereum/pqai/simulator/utils/simulation.ts';
import { inputOn as pageInput } from '../../src/pages/ethereum/pqai/simulator/utils/tables.ts';
import { each, rows } from './api.ts';
import { addDays } from './days.ts';
import { labelKinds } from './labels.ts';

const GWEI = 1e9;
const GENESIS = 1_606_824_023;
const EPOCH_SECONDS = 384;
const EPOCHS_PER_DAY = 225;
const DAY_MS = 86_400_000;
/**
 * The first snapshot, once validators could hold more than 32 ETH and merge. The others follow from it whatever the last
 * day is, so measuring again later doesn't change what an older link opens
 */
const FIRST_DAY = '2025-05-14';
const ELECTRA_EPOCH = 364_032;
/** Days between the snapshots history is rebuilt on */
const STEP_DAYS = 14;
const SMALL_ETH = 64;
const LARGE_ETH = 1024;
/** How long deposits are looked back over for the sizes new stake comes in */
const NEW_STAKE_DAYS = 90;
/** Validators read in one request, few enough for a page */
const BATCH = 8000;
const EVENT_BATCH = 100_000;
const SLOTS_PER_EPOCH = 32;
const NEVER = Infinity;

const ROLES = ['organisation', 'allocator', 'operator_organisation', 'operator', 'principal', 'custodian'] as const;
type Roles = Record<(typeof ROLES)[number], string>;

interface Validator {
  address: string;
  roles: Roles;
  active: number;
  exit: number;
  withdrawable: number;
  /** Epoch it could hold more than 32 ETH, and replaced its 0x00 credentials */
  compounds: number;
  replaced: number;
  /** Epoch it asked to exit, or to merge and into which validator */
  leaves: number;
  merges: number;
  target: number;
  mergedEth: number;
  /** ETH on each snapshot, when it was ever more than 32 */
  balances: Map<string, number> | null;
}

/** The last epoch of a day */
const epochOf = (day: string): number =>
  Math.floor((Date.parse(day) / 1000 + DAY_MS / 1000 - GENESIS) / EPOCH_SECONDS) - 1;

type Event = { validator_index: number; epoch: number; amount: number | null; counterparty_validator_index: number };

/** Every validator since they could merge, with what each did and when, to rebuild what the page reads on any past day */
export interface History {
  /** Snapshots, oldest first */
  days: string[];
  /** What the page would have read on a snapshot, knowing only the stretches that were over */
  inputOn: (day: string) => SimulationInput;
  stretches: Array<{ start: string } & MergeHistory[number]>;
  largeDepositsOn: (day: string) => number;
  /** ETH deposited, and ETH that asked to exit, or to merge out of a small validator, after one day and up to another */
  movedBetween: (after: string, to: string) => { deposited: number; exited: number; merged: number };
}

export async function readHistory(lastDay: string): Promise<History> {
  const days: string[] = [];
  for (let day = FIRST_DAY; day <= lastDay; day = addDays(day, STEP_DAYS)) days.push(day);

  const validators = new Map<number, Validator>();
  const known = new Map<string, string>();
  const intern = (text: string): string => known.get(text) ?? (known.set(text, text), text);

  const ranges = async (work: (range: Record<string, number>) => Promise<number>): Promise<void> => {
    let from = 0;
    let done = false;
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        while (!done) {
          const start = from;
          from += BATCH;
          if ((await work({ validator_index_gte: start, validator_index_lt: start + BATCH })) === 0) done = true;
        }
      })
    );
  };
  console.log('Reading validators');
  await ranges(async range => {
    const found = await rows<{
      validator_index: number;
      withdrawal_address: string | null;
      credential_type: string;
      activation_epoch: number | null;
      exit_epoch: number | null;
      withdrawable_epoch: number | null;
    }>('dim_validator', range);
    for (const v of found) {
      if ((v.exit_epoch ?? NEVER) < ELECTRA_EPOCH) continue;
      validators.set(v.validator_index, {
        address: intern(v.withdrawal_address ?? ''),
        roles: {
          organisation: '',
          allocator: '',
          operator_organisation: '',
          operator: '',
          principal: '',
          custodian: '',
        },
        active: v.activation_epoch ?? NEVER,
        exit: v.exit_epoch ?? NEVER,
        withdrawable: v.withdrawable_epoch ?? NEVER,
        compounds: v.credential_type === '0x02' ? 0 : NEVER,
        replaced: v.credential_type === '0x00' ? NEVER : 0,
        leaves: NEVER,
        merges: NEVER,
        target: -1,
        mergedEth: 0,
        balances: null,
      });
    }
    return found.length;
  });
  const count = [...validators.keys()].reduce((most, index) => Math.max(most, index), 0) + 1;
  console.log(`${validators.size} validators, reading who is behind them`);
  const roles = new Map<string, Roles>();
  await ranges(async range => {
    const found = await rows<Roles & { validator_index: number; to_epoch: number | null }>(
      'dim_validator_attribution',
      range
    );
    for (const row of found) {
      const v = validators.get(row.validator_index);
      if (!v || row.to_epoch !== null) continue;
      const named = Object.fromEntries(ROLES.map(role => [role, row[role] || 'unknown'])) as Roles;
      const key = ROLES.map(role => named[role]).join('\n');
      v.roles = roles.get(key) ?? (roles.set(key, named), named);
    }
    return found.length;
  });
  for (const v of validators.values()) {
    if (!v.roles.organisation) v.roles = { ...v.roles, ...Object.fromEntries(ROLES.map(role => [role, 'unknown'])) };
  }

  console.log('Reading what they did');
  /** Events of a type in the order of validators, from when they still matter for one that could merge */
  const events = async (type: string, from: number, on: (v: Validator, event: Event) => void): Promise<void> => {
    const starts = Array.from({ length: Math.ceil(count / EVENT_BATCH) }, (_, i) => i * EVENT_BATCH);
    await each(starts, async start => {
      const found = await rows<Event>('fct_validator_event', {
        validator_index_gte: start,
        validator_index_lt: start + EVENT_BATCH,
        event_type_eq: type,
        slot_gte: from * SLOTS_PER_EPOCH,
      });
      for (const event of found) {
        const v = validators.get(event.validator_index);
        if (v) on(v, event);
      }
    });
  };
  const recent = ELECTRA_EPOCH - NEW_STAKE_DAYS * EPOCHS_PER_DAY;
  await events('consolidation_source', recent, (v, e) => {
    if (e.epoch >= v.merges) return;
    v.merges = e.epoch;
    v.target = e.counterparty_validator_index;
    v.mergedEth = (e.amount ?? 32 * GWEI) / GWEI;
  });
  await events('switch_to_compounding', recent, (v, e) => {
    v.compounds = v.compounds === 0 ? e.epoch : Math.min(v.compounds, e.epoch);
  });
  await events('bls_to_execution_change', 0, (v, e) => (v.replaced = e.epoch));
  for (const type of ['voluntary_exit', 'exit_request']) {
    await events(type, recent, (v, e) => (v.leaves = Math.min(v.leaves, e.epoch)));
  }
  const deposits: Array<{ index: number; epoch: number; eth: number }> = [];
  for (const type of ['deposit', 'top_up']) {
    await events(type, recent, (_, e) => {
      deposits.push({ index: e.validator_index, epoch: e.epoch, eth: (e.amount ?? 0) / GWEI });
    });
  }
  deposits.sort((a, b) => b.epoch - a.epoch);

  console.log('Reading balances');
  const large = [...validators].filter(([, v]) => v.compounds !== NEVER).map(([index]) => index);
  const batches = Array.from({ length: Math.ceil(large.length / 200) }, (_, i) => large.slice(i * 200, (i + 1) * 200));
  await each(batches, async batch => {
    const found = await rows<{ validator_index: number; day_start_date: string; effective_balance: number | null }>(
      'fct_validator_balance_daily',
      { validator_index_in_values: batch.join(','), day_start_date_in_values: days.join(',') }
    );
    for (const row of found) {
      const v = validators.get(row.validator_index);
      if (v && row.effective_balance) (v.balances ??= new Map()).set(row.day_start_date, row.effective_balance / GWEI);
    }
  });

  console.log('Reading daily totals');
  const since = { day_start_date_ne: '2020-12-01' };
  const consolidations = await rows<FctValidatorConsolidationByEntityDaily>(
    'fct_validator_consolidation_by_entity_daily',
    {
      ...since,
      consolidated_effective_balance_gt: 0,
    }
  );
  const exits = await rows<FctValidatorExitByEntityDaily>('fct_validator_exit_by_entity_daily', since);
  const operations = await rows<FctValidatorOperationDaily>('fct_validator_operation_daily', {
    ...since,
    operation_in_values: 'deposit,top_up',
  });
  const queued = new Map(
    (await rows<{ day_start_date: string; pending_deposit_amount: number }>('fct_validator_queue_daily', since)).map(
      q => [q.day_start_date, q.pending_deposit_amount / GWEI]
    )
  );
  const kinds = await labelKinds();

  const ethOn = (v: Validator, day: string): number => v.balances?.get(day) ?? 32;

  /** The page's own tables on a past day, for the validators there then */
  function tablesOn(day: string): {
    addresses: FctValidatorStakeByWithdrawalAddressDaily[];
    entities: FctValidatorStakeByEntityDaily[];
    queues: FctValidatorQueueByWithdrawalAddressDaily[];
  } {
    const epoch = epochOf(day);
    const addresses = new Map<
      string,
      Required<
        Pick<
          FctValidatorStakeByWithdrawalAddressDaily,
          'validator_count' | 'effective_balance' | 'large_effective_balances'
        >
      > &
        Roles
    >();
    const entities = new Map<string, FctValidatorStakeByEntityDaily>();
    const queues = new Map<string, FctValidatorQueueByWithdrawalAddressDaily>();
    const keyOf = (v: Validator): string => `${v.address}\n${ROLES.map(role => v.roles[role]).join('\n')}`;
    const queueOf = (v: Validator): FctValidatorQueueByWithdrawalAddressDaily => {
      const key = keyOf(v);
      const row = queues.get(key) ?? { epoch, withdrawal_address: v.address, ...v.roles };
      queues.set(key, row);
      return row;
    };
    const add = <K extends string>(row: { [key in K]?: number }, key: K, amount: number): void => {
      row[key] = ((row[key] as number | undefined) ?? 0) + amount;
    };
    for (const v of validators.values()) {
      if (v.active > epoch || v.withdrawable <= epoch) continue;
      const isActive = v.exit > epoch;
      const isSource = v.merges <= epoch;
      const eth = ethOn(v, day);
      const gwei = eth * GWEI;
      if (isSource) {
        const own = queueOf(v);
        add(own, 'consolidation_source_count', 1);
        add(own, 'consolidation_source_effective_balance', gwei);
        if (isActive) add(own, 'active_consolidation_source_count', 1);
        if (isActive) add(own, 'active_consolidation_source_effective_balance', gwei);
        const target = validators.get(v.target);
        if (target) add(queueOf(target), 'consolidation_target_effective_balance', gwei);
      }
      if (!isActive) continue;
      const credential_type = v.replaced > epoch ? '0x00' : v.compounds <= epoch ? '0x02' : '0x01';
      const entity = `${pairKey(v.roles.organisation, v.roles.operator_organisation)}\n${credential_type}`;
      const total = entities.get(entity) ?? {
        epoch,
        organisation: v.roles.organisation,
        operator_organisation: v.roles.operator_organisation,
        credential_type,
      };
      entities.set(entity, total);
      add(total, 'active_validator_count', 1);
      add(total, 'active_effective_balance', gwei);
      if (credential_type === '0x00') continue;
      const key = keyOf(v);
      const row = addresses.get(key) ?? {
        epoch,
        withdrawal_address: v.address,
        ...v.roles,
        validator_count: 0,
        effective_balance: 0,
        large_effective_balances: [] as number[],
      };
      addresses.set(key, row);
      row.validator_count += 1;
      row.effective_balance += gwei;
      if (eth >= 512) row.large_effective_balances.push(gwei);
      if (!isSource && v.leaves <= epoch) {
        const own = queueOf(v);
        add(own, 'exit_count', 1);
        add(own, 'exit_effective_balance', gwei);
        if (eth >= 512) (own.exit_large_effective_balances ??= []).push(gwei);
      }
    }
    // The newest deposits that add up to the recorded queue are the ones still in it
    let left = queued.get(day) ?? 0;
    for (const d of deposits) {
      if (d.epoch > epoch) continue;
      left -= d.eth;
      if (left < 0) break;
      const v = validators.get(d.index);
      if (!v) continue;
      add(queueOf(v), 'deposit_count', 1);
      add(queueOf(v), 'deposit_amount', d.eth * GWEI);
    }
    return {
      addresses: [...addresses.values()].filter(row => row.effective_balance >= SMALL_ETH * GWEI),
      entities: [...entities.values()],
      queues: [...queues.values()],
    };
  }

  /** Share of the ETH activated lately that came in large validators, leaving time for each to be on a snapshot */
  function largeDepositsOn(day: string): number {
    const to = epochOf(day) - STEP_DAYS * EPOCHS_PER_DAY;
    let [all, big] = [0, 0];
    for (const v of validators.values()) {
      if (v.active > to || v.active <= to - NEW_STAKE_DAYS * EPOCHS_PER_DAY) continue;
      const first = days.find(d => epochOf(d) >= v.active);
      const eth = first ? ethOn(v, first) : 32;
      all += eth;
      if (eth >= LARGE_ETH) big += eth;
    }
    return all > 0 ? big / all : 0;
  }

  const stretches: History['stretches'] = [];
  const inputs = new Map<string, SimulationInput>();
  function inputOn(day: string): SimulationInput {
    const made = inputs.get(day);
    if (made) return made;
    const input = pageInput(
      day,
      { kinds, ...tablesOn(day), consolidations, deposits: operations, exits },
      { through: day, stretches, largeDeposits: [{ day, share: largeDepositsOn(day) }], strays: [] }
    );
    inputs.set(day, input);
    return input;
  }

  /** Small validators that asked to merge after a day and up to another */
  const mergedBetween = (after: string, to: string): Validator[] =>
    [...validators.values()].filter(
      v => v.merges > epochOf(after) && v.merges <= epochOf(to) && v.mergedEth < SMALL_ETH
    );

  // Oldest first, so each input only knows the stretches before it
  for (const start of days) {
    const end = addDays(start, STRETCH_DAYS);
    if (end > lastDay) break;
    const { stakers } = inputOn(start);
    const merged = new Map<string, number>();
    for (const v of mergedBetween(start, end)) {
      const key = pairKey(v.roles.organisation, v.roles.operator_organisation);
      merged.set(key, (merged.get(key) ?? 0) + v.mergedEth);
    }
    const outcomes = Object.fromEntries(POSITIONS.map(p => [p, [0]])) as Record<Position, number[]>;
    positions(stakers).forEach((position, i) => {
      const staker = stakers[i];
      if (!staker) return;
      const eth = merged.get(pairKey(staker.organisation, staker.operatorOrganisation)) ?? 0;
      const share = Math.round(Math.min(1, eth / staker.smallEth) * 1000) / 1000;
      if (share > 0) outcomes[position].push(share);
      else outcomes[position][0] = (outcomes[position][0] ?? 0) + 1;
    });
    for (const position of POSITIONS) {
      const [idle = 0, ...shares] = outcomes[position];
      outcomes[position] = [idle, ...shares.sort((a, b) => a - b)];
    }
    stretches.push({ start, ...outcomes });
  }

  const movedBetween: History['movedBetween'] = (after, to) => {
    const within = (day: string | undefined): boolean => !!day && day > after && day <= to;
    const total = (gwei: number[]): number => gwei.reduce((sum, v) => sum + v, 0) / GWEI;
    return {
      deposited: total(operations.filter(o => within(o.day_start_date)).map(o => o.amount ?? 0)),
      exited: total(
        exits
          .filter(e => within(e.day_start_date))
          .map(e => (e.voluntary_exit_effective_balance ?? 0) + (e.exit_request_effective_balance ?? 0))
      ),
      merged: mergedBetween(after, to).reduce((sum, v) => sum + v.mergedEth, 0),
    };
  };

  return { days, inputOn, stretches, largeDepositsOn, movedBetween };
}

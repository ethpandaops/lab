/**
 * Looks at what the simulator page reads: whether its tables are fresh, agree with each other, and give about the same
 * default result as the day before. Fails with what looks wrong.
 */
import './alias.ts';

import type { SimulationResult } from '../../src/pages/ethereum/pqai/simulator/utils/simulation.ts';
import type { Tables } from '../../src/pages/ethereum/pqai/simulator/utils/tables.ts';

const { first, rows } = await import('./api.ts');
const { labelKinds } = await import('./labels.ts');
const { addDays, historyDays, processedThrough, recordedThrough } =
  await import('../../src/pages/ethereum/pqai/simulator/utils/history.ts');
const { STRETCH_DAYS } = await import('../../src/pages/ethereum/pqai/simulator/utils/merging.ts');
const { inputOn, sized } = await import('../../src/pages/ethereum/pqai/simulator/utils/tables.ts');
const { simulate, SMALLEST_STAKER_ETH } = await import('../../src/pages/ethereum/pqai/simulator/utils/simulation.ts');
const { DEFAULT_SCENARIO, paramsOf, tally, usualCounts } =
  await import('../../src/pages/ethereum/pqai/simulator/utils/scenario.ts');
const { SPEC } = await import('../../src/utils/consensus-spec.ts');

const GWEI = 1e9;
/** How old the newest full day may be, and how far apart totals of the same thing, and results a day apart */
const MAX_AGE_DAYS = 2;
const MAX_GAP = 0.01;
/** Stake at 0x00 credentials and at addresses with less than 64 ETH has no row by address */
const MAX_UNLISTED = 0.04;
/** Queues move between the snapshots their two tables are taken from */
const MAX_QUEUE_GAP = 0.05;
const MAX_JUMP = 0.1;
/** The ETH that could merge also changes with deposits and exits over the up to six weeks since the last stretch began */
const MAX_SHIFT = 0.2;
const RUNS = 500;
/** How much less often than the usual one, as a share of runs, an owner count came up before for its change to be news */
const CLEAR = 0.1;

const today = new Date().toISOString().slice(0, 10);
const wrong: string[] = [];
const problems = (): string => `The simulator's inputs look wrong:\n${wrong.map(line => `- ${line}`).join('\n')}`;
const sum = <T>(of: T[], eth: (row: T) => number | undefined): number =>
  of.reduce((total, row) => total + (eth(row) ?? 0), 0) / GWEI;
const whole = (value: number): string => Math.round(value).toLocaleString('en-US');
const compare = (what: string, a: number, b: number, most: number): void => {
  const gap = a === b ? 0 : Math.abs(a / b - 1);
  if (!(gap <= most)) {
    const [one, other] = [a, b].map(whole);
    wrong.push(`${what}: ${one} against ${other}`);
  }
};

const ADDRESSES = 'fct_validator_stake_by_withdrawal_address_daily';
const newest = await first<{ day_start_date: string }>(ADDRESSES, {
  day_start_date_in_values: [1, 2, 3, 4, 5, 6, 7].map(n => addDays(today, -n)).join(','),
  validator_count_gt: '0',
  order_by: 'day_start_date desc',
});
if (!newest) throw new Error(`${ADDRESSES} has nothing for a week`);
const day = newest.day_start_date;
if (day < addDays(today, -MAX_AGE_DAYS)) wrong.push(`The newest day in ${ADDRESSES} is ${day}`);

const past = { day_start_date_ne: today };
const [processed, consolidations, uptake, movement, deposits, exits, kinds, cores] = await Promise.all([
  rows<{ position: number; interval: number }>('admin_cbt_incremental', {
    database_eq: 'mainnet',
    table_eq: 'fct_validator_consolidation_by_entity_daily',
  }),
  rows<Tables['consolidations'][number]>('fct_validator_consolidation_by_entity_daily', {
    ...past,
    consolidated_effective_balance_gt: 0,
  }),
  rows<Tables['uptake'][number]>('fct_validator_consolidation_uptake_by_entity_daily', {
    day_start_date_in_values: historyDays(addDays(day, -STRETCH_DAYS)).join(','),
  }),
  rows<Tables['movement'][number]>('fct_validator_stake_movement_daily', past),
  rows<{ day_start_date: string; amount: number }>('fct_validator_operation_daily', {
    ...past,
    operation_in_values: 'deposit,top_up',
  }),
  rows<{
    day_start_date: string;
    voluntary_exit_effective_balance: number;
    exit_request_effective_balance: number;
  }>('fct_validator_exit_by_entity_daily', past),
  labelKinds(),
  rows('fct_validator_top_n_by_attribution_daily', { day_start_date_eq: day, top_n_eq: SPEC.CORE_SIZE }),
]);
if (cores.length === 0) wrong.push(`No core recorded on ${day}, so the page shows the day before's as today's`);

const history = { uptake, movement, consolidations };
const through = recordedThrough(day, history);
if (through === null) wrong.push("The first days of what stakers did aren't recorded, so the page shows no result");
else if (through !== day) wrong.push(`What stakers did is only recorded up to ${through}`);
const merged = processedThrough(processed);
if (merged === null || merged < day) wrong.push(`What stakers merged is only recorded up to ${merged ?? 'no day'}`);
const [firstExit = ''] = exits.map(e => e.day_start_date).sort();
// A few missing days only show against a month
for (const [from, over] of [
  [firstExit, ''],
  [addDays(day, 1 - 30), ' over the last 30 days'],
] as const) {
  const within = (on = ''): boolean => on >= from && on <= day;
  const since = movement.filter(m => within(m.day_start_date));
  compare(
    `ETH deposited in what stakers did against all deposits${over}`,
    sum(since, m => m.deposit_amount),
    sum(
      deposits.filter(d => within(d.day_start_date)),
      d => d.amount
    ),
    MAX_GAP
  );
  compare(
    `ETH exited in what stakers did against all exits${over}`,
    sum(since, m => m.exit_effective_balance),
    sum(
      exits.filter(e => within(e.day_start_date)),
      e => e.voluntary_exit_effective_balance + e.exit_request_effective_balance
    ),
    MAX_GAP
  );
}
const [stretch = ''] = historyDays(addDays(day, -STRETCH_DAYS)).slice(-1);
compare(
  `ETH asked to merge in the ${STRETCH_DAYS} days after ${stretch} by staker against all of it`,
  sum(
    uptake.filter(u => u.day_start_date === stretch),
    u => u.requested_effective_balance_next_28d
  ),
  sum(
    movement.filter(
      m => (m.day_start_date ?? '') > stretch && (m.day_start_date ?? '') <= addDays(stretch, STRETCH_DAYS)
    ),
    m => m.requested_consolidation_effective_balance
  ),
  MAX_GAP
);

const inputs = await Promise.all(
  [addDays(day, -1), day].map(async on => {
    const [addresses, entities, queues, credentials, totals] = await Promise.all([
      rows<Tables['addresses'][number]>(ADDRESSES, { day_start_date_eq: on, validator_count_gt: 0 }),
      rows<Tables['entities'][number]>('fct_validator_stake_by_entity_daily', { day_start_date_eq: on }),
      rows<Tables['queues'][number]>('fct_validator_queue_by_withdrawal_address_daily', { day_start_date_eq: on }),
      rows<{ active_effective_balance: number }>('fct_validator_count_by_credential_type_daily', {
        day_start_date_eq: on,
      }),
      rows<{ pending_consolidation_source_effective_balance: number }>('fct_validator_queue_daily', {
        day_start_date_eq: on,
      }),
    ]);
    if (on === day) {
      if (queues.length === 0) wrong.push(`No validator queues by address on ${on}`);
      const [byAddress, byOrganisation, all] = [
        sum(addresses, a => a.effective_balance),
        sum(entities, e => e.active_effective_balance),
        sum(credentials, c => c.active_effective_balance),
      ];
      compare('ETH by organisation against all staked ETH', byOrganisation, all, MAX_GAP);
      compare('ETH by withdrawal address against all staked ETH', byAddress, all, MAX_UNLISTED);
      compare(
        'ETH waiting to merge by address against the whole queue',
        sum(queues, q => q.consolidation_source_effective_balance),
        sum(totals, t => t.pending_consolidation_source_effective_balance),
        MAX_QUEUE_GAP
      );
      const [moved] = movement.filter(m => m.day_start_date === day);
      compare(
        'ETH in what stakers did against all staked ETH',
        (moved?.active_effective_balance ?? 0) / GWEI,
        all,
        MAX_GAP
      );
    }
    return { on, tables: { ...history, kinds, addresses, entities, queues } };
  })
);
const [before, now] = inputs;
if (!before || !now) throw new Error('No input');

function defaultOn({ on, tables }: typeof now): SimulationResult {
  const input = inputOn(on, tables);
  if (!input) throw new Error(problems());
  const glamsterdam = new Date((1_606_824_023 + SPEC.GLOAS_FORK_EPOCH * 384) * 1000).toISOString().slice(0, 10);
  const params = paramsOf(DEFAULT_SCENARIO, on, glamsterdam);
  return simulate(sized(input), params, DEFAULT_SCENARIO.by, RUNS);
}
const neededOf = (r: SimulationResult): Array<Array<number | null>> => r.runs.map(run => run.needed);
const describe = (r: SimulationResult): string =>
  [
    `${(r.coreEth.median / 3e6).toFixed(2)}M ETH (${(r.coreEth.low / 3e6).toFixed(2)}M to ${(r.coreEth.high / 3e6).toFixed(2)}M) to revert finality`,
    `${whole(r.validators.median)} validators (${whole(r.validators.low)} to ${whole(r.validators.high)})`,
    `${usualCounts(neededOf(r)).join(', ')} owners for ⅓, ½ and ⅔`,
  ].join(', ');

const input = inputOn(day, now.tables);
if (input) {
  compare(
    `ETH that could merge on ${stretch}, without what did since, against ${day}`,
    sum(
      uptake.filter(
        u => u.day_start_date === stretch && (u.consolidatable_effective_balance ?? 0) >= SMALLEST_STAKER_ETH * GWEI
      ),
      u => u.consolidatable_effective_balance
    ) -
      sum(
        movement.filter(m => (m.day_start_date ?? '') > stretch && (m.day_start_date ?? '') <= day),
        m => m.requested_consolidation_effective_balance
      ),
    input.stakers.reduce((total, staker) => total + staker.smallEth, 0),
    MAX_SHIFT
  );
  if (input.largeDeposits === 0) wrong.push('No new stake in large validators in what stakers did');
}

const result = defaultOn(now);
const dayBefore = defaultOn(before);
console.log(`Default on ${day}: ${describe(result)}`);
for (const [name, of] of [
  ['ETH in the core', 'coreEth'],
  ['Validators', 'validators'],
] as const) {
  const since = 'since the day before';
  compare(`${name} ${since}`, result[of].median, dayBefore[of].median, MAX_JUMP);
  compare(`Low end of ${name} ${since}`, result[of].low, dayBefore[of].low, MAX_JUMP);
  compare(`High end of ${name} ${since}`, result[of].high, dayBefore[of].high, MAX_JUMP);
}
// Only a near tie may change an owner count
usualCounts(neededOf(result)).forEach((count, i) => {
  const counts = tally(neededOf(dayBefore).map(n => n[i] ?? null));
  const [usual] = counts;
  const runs = counts.find(c => c.holders === count)?.runs ?? 0;
  if (usual && usual.holders !== count && usual.runs - runs > CLEAR * RUNS)
    wrong.push(`Owners for ${['⅓', '½', '⅔'][i]} of the core since the day before: ${count} against ${usual.holders}`);
});
if (wrong.length > 0) {
  console.error(problems());
  process.exitCode = 1;
}

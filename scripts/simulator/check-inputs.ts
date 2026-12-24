/**
 * Looks at what the simulator page reads: whether its tables are fresh, agree with each other, and give about the same
 * default result as the day before, and with the `measured.json` of another commit, `MEASURED_BASE` or the last one.
 * Fails with what looks wrong.
 */
import './alias.ts';

import { execFileSync } from 'node:child_process';

import measured from '../../src/pages/ethereum/pqai/simulator/data/measured.json' with { type: 'json' };
import type { SimulationResult } from '../../src/pages/ethereum/pqai/simulator/utils/simulation.ts';
import type { Measured, Tables } from '../../src/pages/ethereum/pqai/simulator/utils/tables.ts';

const { first, rows } = await import('./api.ts');
const { addDays } = await import('./days.ts');
const { labelKinds } = await import('./labels.ts');
const { DEPOSIT_DAYS, EXIT_DAYS } = await import('../../src/pages/ethereum/pqai/simulator/utils/flows.ts');
const { inputOn } = await import('../../src/pages/ethereum/pqai/simulator/utils/tables.ts');
const { simulate } = await import('../../src/pages/ethereum/pqai/simulator/utils/simulation.ts');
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
/** The monthly backtest rewrites what was measured, so a file older than this means it stopped */
const MAX_MEASURED_DAYS = 45;
const RUNS = 500;
/** How much less often than the usual one, as a share of runs, an owner count came up before for its change to be news */
const CLEAR = 0.1;
const MEASURED = 'src/pages/ethereum/pqai/simulator/data/measured.json';

const today = new Date().toISOString().slice(0, 10);
const wrong: string[] = [];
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
if (measured.through < addDays(today, -MAX_MEASURED_DAYS))
  wrong.push(`The last backtest ran up to ${measured.through}`);

const last = (days: number): string => Array.from({ length: days }, (_, i) => addDays(day, -i)).join(',');
const [consolidations, deposits, exits, kinds, cores] = await Promise.all([
  rows<Tables['consolidations'][number]>('fct_validator_consolidation_by_entity_daily', {
    day_start_date_ne: today,
    consolidated_effective_balance_gt: 0,
  }),
  rows<Tables['deposits'][number]>('fct_validator_operation_daily', {
    day_start_date_in_values: last(DEPOSIT_DAYS + 1),
    operation_in_values: 'deposit,top_up',
  }),
  rows<Tables['exits'][number]>('fct_validator_exit_by_entity_daily', {
    day_start_date_in_values: last(EXIT_DAYS + 1),
  }),
  labelKinds(),
  rows('fct_validator_top_n_by_attribution_daily', { day_start_date_eq: day, top_n_eq: SPEC.CORE_SIZE }),
]);
if (cores.length === 0) wrong.push(`No core recorded on ${day}, so the page shows the day before's as today's`);

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8', stdio: 'pipe' });
const base = process.env.MEASURED_BASE ?? 'HEAD';
/** What the page measured from the past at `base`, or null when it had no such file yet. Fails without that commit */
function measuredBefore(): Measured | null {
  git('rev-parse', '--verify', `${base}^{commit}`);
  if (!git('ls-tree', '--name-only', base, MEASURED)) return null;
  return JSON.parse(git('show', `${base}:${MEASURED}`));
}
const baseline = measuredBefore();
if (!baseline) console.log(`${base} has no ${MEASURED} yet to compare with`);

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
      for (const [name, table] of Object.entries({ deposits, exits })) {
        if (!table.some(row => row.day_start_date === day)) wrong.push(`No ${name} recorded on ${day}`);
      }
    }
    return { on, tables: { kinds, addresses, entities, queues, consolidations, deposits, exits } };
  })
);
const [before, now] = inputs;
if (!before || !now) throw new Error('No input');

function defaultOn({ on, tables }: typeof now, from: Measured): SimulationResult {
  const glamsterdam = new Date((1_606_824_023 + SPEC.GLOAS_FORK_EPOCH * 384) * 1000).toISOString().slice(0, 10);
  const params = paramsOf(DEFAULT_SCENARIO, on, glamsterdam);
  return simulate(inputOn(on, tables, from), params, DEFAULT_SCENARIO.by, RUNS);
}
const neededOf = (r: SimulationResult): Array<Array<number | null>> => r.runs.map(run => run.needed);
const describe = (r: SimulationResult): string =>
  [
    `${(r.coreEth.median / 3e6).toFixed(2)}M ETH (${(r.coreEth.low / 3e6).toFixed(2)}M to ${(r.coreEth.high / 3e6).toFixed(2)}M) to revert finality`,
    `${whole(r.validators.median)} validators (${whole(r.validators.low)} to ${whole(r.validators.high)})`,
    `${usualCounts(neededOf(r)).join(', ')} owners for ⅓, ½ and ⅔`,
  ].join(', ');

/** Compares a default result with another, where only a near tie may change an owner count */
function compareResults(what: string, from: SimulationResult, to: SimulationResult): void {
  for (const [name, of] of [
    ['ETH in the core', 'coreEth'],
    ['Validators', 'validators'],
  ] as const) {
    compare(`${name} ${what}`, to[of].median, from[of].median, MAX_JUMP);
    compare(`Low end of ${name} ${what}`, to[of].low, from[of].low, MAX_JUMP);
    compare(`High end of ${name} ${what}`, to[of].high, from[of].high, MAX_JUMP);
  }
  usualCounts(neededOf(to)).forEach((count, i) => {
    const counts = tally(neededOf(from).map(n => n[i] ?? null));
    const [usual] = counts;
    const runs = counts.find(c => c.holders === count)?.runs ?? 0;
    if (usual && usual.holders !== count && usual.runs - runs > CLEAR * RUNS)
      wrong.push(`Owners for ${['⅓', '½', '⅔'][i]} of the core ${what}: ${count} against ${usual.holders}`);
  });
}

const result = defaultOn(now, measured);
console.log(`Default on ${day}: ${describe(result)}`);
const dayBefore = defaultOn(before, measured);
compareResults('since the day before', dayBefore, result);
if (baseline && JSON.stringify(baseline) !== JSON.stringify(measured)) {
  const old = defaultOn(now, baseline);
  console.log(`With what was measured before: ${describe(old)}`);
  compareResults('since what was measured before', old, result);
}
if (wrong.length > 0) {
  console.error(`The simulator's inputs look wrong:\n${wrong.map(line => `- ${line}`).join('\n')}`);
  process.exitCode = 1;
}

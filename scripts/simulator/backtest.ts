/**
 * Runs the simulator from past days up to days that have been, and compares it with what happened. Then writes what
 * stakers did over each past stretch, which the page draws from. Fails when assuming nothing changes did better.
 */
import './alias.ts';

import { appendFileSync, writeFileSync } from 'node:fs';

import type {
  SimulationInput,
  SimulationParams,
  SimulationResult,
} from '../../src/pages/ethereum/pqai/simulator/utils/simulation.ts';

const { addDays } = await import('./days.ts');
const { readHistory } = await import('./history.ts');
const { simulate } = await import('../../src/pages/ethereum/pqai/simulator/utils/simulation.ts');
const { SPEC, specEth } = await import('../../src/utils/consensus-spec.ts');
const { first } = await import('./api.ts');

const MEASURED = new URL('../../src/pages/ethereum/pqai/simulator/data/measured.json', import.meta.url);
const HORIZONS = [56, 126];
/** Starts from days in the last year, when validators above 32 ETH already filled part of a core */
const YEAR = 365;
const RUNS = 200;

const newest = await first<{ day_start_date: string }>('fct_validator_stake_by_withdrawal_address_daily', {
  day_start_date_ne: new Date().toISOString().slice(0, 10),
  validator_count_gt: '0',
  order_by: 'day_start_date desc',
});
if (!newest) throw new Error('No snapshot recorded');
const lastDay = process.argv[2] ?? newest.day_start_date;
const history = await readHistory(lastDay);

/** The core with today's largest validator, and nobody merging at the end, since no fork has happened yet */
const at = (input: SimulationInput, days: number): SimulationResult => {
  const params: SimulationParams = {
    days,
    consolidationPace: 1,
    entryPace: 1,
    exitPace: 1,
    flow: 'expected',
    decider: 'owner',
    splitLido: false,
    communityMerges: false,
    mergers: [],
    mergedShare: 1,
    mergedShares: {},
    othersChance: 0,
    registerDays: null,
    maxBalanceEth: specEth(SPEC.MAX_EFFECTIVE_BALANCE_ELECTRA),
    coreSize: SPEC.CORE_SIZE,
    seed: 0,
    glamsterdam: 0,
  };
  return simulate(input, params, 'owner', days > 0 ? RUNS : 1);
};
const MEASURES = [
  { name: 'Validators', of: (r: SimulationResult) => r.validators },
  { name: 'ETH in the core', of: (r: SimulationResult) => r.coreEth },
];
const percent = (value: number): string => `${(100 * value).toFixed(1)}%`;
const mean = (values: number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length;

const lines = [`Simulator backtest up to ${lastDay}, average error:`, ''];
lines.push('| | Days ahead | Starts | Model | Nothing changes | Range held |', '|---|---|---|---|---|---|');
let lost = false;
for (const horizon of HORIZONS) {
  const starts = history.days.filter(d => addDays(d, horizon) <= lastDay && d >= addDays(lastDay, -YEAR));
  const tests = starts.map(start => {
    const input = history.inputOn(start);
    return { model: at(input, horizon), still: at(input, 0), actual: at(history.inputOn(addDays(start, horizon)), 0) };
  });
  for (const { name, of } of MEASURES) {
    const off = (key: 'model' | 'still'): number =>
      mean(tests.map(t => Math.abs(of(t[key]).median / of(t.actual).median - 1)));
    const held = mean(
      tests.map(t => Number(of(t.model).low <= of(t.actual).median && of(t.actual).median <= of(t.model).high))
    );
    lines.push(
      `| ${name} | ${horizon} | ${tests.length} | ${percent(off('model'))} | ${percent(off('still'))} | ${percent(held)} |`
    );
    lost ||= name === 'ETH in the core' && !(off('model') <= off('still'));
  }
}
const report = lines.join('\n');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);

const measured = {
  through: lastDay,
  largeDeposits: history.days.map(day => ({ day, share: Math.round(history.largeDepositsOn(day) * 100) / 100 })),
  stretches: history.stretches,
};
writeFileSync(MEASURED, `${JSON.stringify(measured)}\n`);
if (lost) {
  console.error('Assuming nothing changes was closer than the model on ETH in the core.');
  process.exitCode = 1;
}

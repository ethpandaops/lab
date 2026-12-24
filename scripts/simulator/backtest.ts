/**
 * Runs the simulator from past days up to days that have been, and compares it with what happened. Fails when assuming
 * nothing changes did better.
 */
import './alias.ts';

import type {
  SimulationInput,
  SimulationParams,
  SimulationResult,
} from '../../src/pages/ethereum/pqai/simulator/utils/simulation.ts';

const { readHistory } = await import('./history.ts');
const { simulate } = await import('../../src/pages/ethereum/pqai/simulator/utils/simulation.ts');
const { addDays, HORIZONS, straysOf } = await import('../../src/pages/ethereum/pqai/simulator/utils/history.ts');
const { inputOn, sized } = await import('../../src/pages/ethereum/pqai/simulator/utils/tables.ts');
const { SPEC, specEth } = await import('../../src/utils/consensus-spec.ts');
const { first } = await import('./api.ts');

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

interface Score {
  name: string;
  horizon: number;
  start: string;
  /** How far above what happened the model was, and assuming nothing changes */
  model: number;
  still: number;
  /** Whether the range held, or null when too few forecasts were over by the start to size it */
  held: boolean | null;
}
const inputs = new Map(
  history.days.map(day => {
    const input = inputOn(day, history.tablesOn(day));
    if (!input) throw new Error(`What stakers did up to ${day} isn't recorded`);
    return [day, { input: sized(input), wasSized: straysOf(input.forecasts) !== null }];
  })
);
const scores = HORIZONS.flatMap(horizon => history.days.map(start => ({ horizon, start }))).flatMap(
  ({ horizon, start }) => {
    const [from, to] = [inputs.get(start), inputs.get(addDays(start, horizon))];
    if (!from || !to) return [];
    const [model, still, actual] = [at(from.input, horizon), at(from.input, 0), at(to.input, 0)];
    return MEASURES.map(({ name, of }): Score => {
      const real = of(actual).median;
      const off = (result: SimulationResult): number => of(result).median / real - 1;
      const held = from.wasSized ? of(model).low <= real && real <= of(model).high : null;
      return { name, horizon, start, model: off(model), still: off(still), held };
    });
  }
);

const lines = [`Simulator backtest up to ${lastDay}. How far off the number was, and how often the range held it:`, ''];
lines.push(
  '| | Days ahead | Starts | Model | Nothing changes | Model minus real | Range held, of the starts it was sized for |',
  '|---|---|---|---|---|---|---|'
);
const heldOf = (among: Score[]): string => {
  const sized = among.filter(s => s.held !== null);
  return sized.length > 0 ? `${percent(mean(sized.map(s => Number(s.held))))} of ${sized.length}` : 'none sized';
};
const year = addDays(lastDay, -YEAR);
const half = addDays(lastDay, -Math.floor(YEAR / 2));
const PERIODS = [
  { title: 'since Electra', holds: () => true },
  { title: 'the last year', holds: (s: Score) => s.start >= year },
  { title: `since ${half}`, holds: (s: Score) => s.start >= half },
];
let lost = false;
for (const { title, holds } of PERIODS) {
  for (const { name } of MEASURES) {
    for (const horizon of HORIZONS) {
      const own = scores.filter(s => s.name === name && s.horizon === horizon && holds(s));
      const [model, still] = [mean(own.map(s => Math.abs(s.model))), mean(own.map(s => Math.abs(s.still)))];
      const bias = mean(own.map(s => s.model));
      lines.push(
        `| ${name}, ${title} | ${horizon} | ${own.length} | ${percent(model)} | ${percent(still)} | ${percent(bias)} | ${heldOf(own)} |`
      );
      lost ||= name === 'ETH in the core' && !(model <= still);
    }
  }
}
const newestStrays = inputs.get(history.days.at(-1) ?? '');
if (newestStrays?.wasSized) {
  const { deposits, exits, merging } = newestStrays.input.strays;
  lines.push(
    '',
    `Nine in ten times deposits and exits were off by at most ${(100 * deposits).toFixed(2)}% and ${(100 * exits).toFixed(2)}% of all stake a day, and merging by ${merging} times.`
  );
}
lines.push(
  '',
  `The range held ${heldOf(scores)}, and ${heldOf(scores.filter(s => s.start >= half))} since ${half}. Each start was sized only on forecasts that were over by then.`
);
console.log(lines.join('\n'));

if (lost) {
  console.error('Assuming nothing changes was closer than the model on ETH in the core.');
  process.exitCode = 1;
}

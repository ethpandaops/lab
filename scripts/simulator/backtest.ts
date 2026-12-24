/**
 * Runs the simulator from past days up to days that have been, and compares it with what happened. Then writes what
 * stakers did over each past stretch, which the page draws from. Fails when assuming nothing changes did better.
 */
import './alias.ts';

import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

import type {
  SimulationInput,
  SimulationParams,
  SimulationResult,
} from '../../src/pages/ethereum/pqai/simulator/utils/simulation.ts';
import type { Measured } from '../../src/pages/ethereum/pqai/simulator/utils/tables.ts';

const { addDays } = await import('./days.ts');
const { readHistory } = await import('./history.ts');
const { simulate } = await import('../../src/pages/ethereum/pqai/simulator/utils/simulation.ts');
const { SPREAD } = await import('../../src/pages/ethereum/pqai/simulator/utils/scenario.ts');
const { SPEC, specEth } = await import('../../src/utils/consensus-spec.ts');
const { first } = await import('./api.ts');

const MEASURED = new URL('../../src/pages/ethereum/pqai/simulator/data/measured.json', import.meta.url);
const HORIZONS = [56, 126];
/** Starts from days in the last year, when validators above 32 ETH already filled part of a core */
const YEAR = 365;
const RUNS = 200;
/** How far runs may stray from the model, tightest first, to see how often each range holds what happened */
const SPREADS = [0.02, 0.03, 0.04, 0.06, 0.08, SPREAD, 0.12];

const newest = await first<{ day_start_date: string }>('fct_validator_stake_by_withdrawal_address_daily', {
  day_start_date_ne: new Date().toISOString().slice(0, 10),
  validator_count_gt: '0',
  order_by: 'day_start_date desc',
});
if (!newest) throw new Error('No snapshot recorded');
const lastDay = process.argv[2] ?? newest.day_start_date;
const history = await readHistory(lastDay);

/** The core with today's largest validator, and nobody merging at the end, since no fork has happened yet */
const at = (input: SimulationInput, days: number, spread = SPREAD): SimulationResult => {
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
    spread,
    glamsterdam: 0,
  };
  return simulate(input, params, 'owner', days > 0 ? RUNS : 1);
};
const MEASURES = [
  { name: 'Validators', of: (r: SimulationResult) => r.validators },
  { name: 'ETH in the core', of: (r: SimulationResult) => r.coreEth },
];
/** How often a range should hold */
const AIM = 0.9;
const percent = (value: number): string => `${(100 * value).toFixed(1)}%`;
const mean = (values: number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length;

interface Score {
  name: string;
  horizon: number;
  start: string;
  end: string;
  /** How far off the model was, and assuming nothing changes */
  model: number;
  still: number;
  /** Whether the range held, for each of `SPREADS` */
  held: boolean[];
}
const scores = HORIZONS.flatMap(horizon =>
  history.days
    .filter(start => addDays(start, horizon) <= lastDay && start >= addDays(lastDay, -YEAR))
    .flatMap(start => {
      const end = addDays(start, horizon);
      const input = history.inputOn(start);
      const [model, still, actual] = [at(input, horizon), at(input, 0), at(history.inputOn(end), 0)];
      const strayed = SPREADS.map(spread => at(input, horizon, spread));
      return MEASURES.map(({ name, of }): Score => {
        const real = of(actual).median;
        const off = (result: SimulationResult): number => Math.abs(of(result).median / real - 1);
        const held = strayed.map(result => of(result).low <= real && real <= of(result).high);
        return { name, horizon, start, end, model: off(model), still: off(still), held };
      });
    })
);
/** How often the range held in `among`, with the spread at `index` */
const holds = (among: Score[], index: number): number => mean(among.map(s => Number(s.held[index])));

const lines = [`Simulator backtest up to ${lastDay}, average error:`, ''];
lines.push('| | Days ahead | Starts | Model | Nothing changes | Range held |', '|---|---|---|---|---|---|');
let lost = false;
for (const horizon of HORIZONS) {
  for (const { name } of MEASURES) {
    const own = scores.filter(s => s.name === name && s.horizon === horizon);
    const [model, still] = [mean(own.map(s => s.model)), mean(own.map(s => s.still))];
    const held = percent(holds(own, SPREADS.indexOf(SPREAD)));
    lines.push(`| ${name} | ${horizon} | ${own.length} | ${percent(model)} | ${percent(still)} | ${held} |`);
    lost ||= name === 'ETH in the core' && !(model <= still);
  }
}

const half = addDays(lastDay, -Math.floor(YEAR / 2));
const [older, recent] = [scores.filter(s => s.start < half), scores.filter(s => s.start >= half)];
/** The tightest spread that held often enough in `among`, or the widest when none did */
const sizedOn = (among: Score[]): number => {
  const enough = SPREADS.findIndex((_, i) => holds(among, i) >= AIM);
  return enough < 0 ? SPREADS.length - 1 : enough;
};
/** Each start sized only on forecasts that were over by then */
const unseen = recent.map(s => Number(s.held[sizedOn(scores.filter(past => past.end <= s.start))]));
const once = sizedOn(scores.filter(s => s.end <= half));
lines.push(
  '',
  `How often the range held for starts before ${half} and since, by how far runs stray:`,
  '',
  '| Spread | Before | Since | Both |',
  '|---|---|---|---|',
  ...SPREADS.map(
    (spread, i) =>
      `| ${spread}${spread === SPREAD ? ', in use' : ''} | ${[older, recent, scores].map(among => percent(holds(among, i))).join(' | ')} |`
  ),
  '',
  `On days it wasn't sized on, the range held ${percent(mean(unseen))} of the time since ${half}, sized for each start on the forecasts over by then, and ${percent(holds(recent, once))} sized once on the ones over by that day (${SPREADS[once]}).`
);
const report = lines.join('\n');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);

/**
 * What was measured before stays as it is, though labels have changed since, so an older day still opens on what it did.
 * Empty its lists to measure everything again
 */
const kept = JSON.parse(readFileSync(MEASURED, 'utf8')) as Measured;
const lastStart = kept.stretches.at(-1)?.start ?? '';
const lastShare = kept.largeDeposits.at(-1)?.day ?? '';
const measured: Measured = {
  through: lastDay > kept.through ? lastDay : kept.through,
  stretches: [...kept.stretches, ...history.stretches.filter(s => s.start > lastStart)],
  largeDeposits: [
    ...kept.largeDeposits,
    ...history.days
      .filter(day => day > lastShare)
      .map(day => ({ day, share: Math.round(history.largeDepositsOn(day) * 100) / 100 })),
  ],
};
writeFileSync(MEASURED, `${JSON.stringify(measured)}\n`);
if (lost) {
  console.error('Assuming nothing changes was closer than the model on ETH in the core.');
  process.exitCode = 1;
}

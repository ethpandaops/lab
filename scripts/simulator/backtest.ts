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
  Strays,
} from '../../src/pages/ethereum/pqai/simulator/utils/simulation.ts';
import type { Measured } from '../../src/pages/ethereum/pqai/simulator/utils/tables.ts';

const { addDays } = await import('./days.ts');
const { readHistory } = await import('./history.ts');
const { simulate } = await import('../../src/pages/ethereum/pqai/simulator/utils/simulation.ts');
const { STRAYS } = await import('../../src/pages/ethereum/pqai/simulator/utils/scenario.ts');
const { mergedByFork } = await import('../../src/pages/ethereum/pqai/simulator/utils/merging.ts');
const { SPEC, specEth } = await import('../../src/utils/consensus-spec.ts');
const { first } = await import('./api.ts');

const MEASURED = new URL('../../src/pages/ethereum/pqai/simulator/data/measured.json', import.meta.url);
const HORIZONS = [56, 126];
const YEAR = 365;
const RUNS = 200;
/** Forecasts that must be over before a start for its range to be sized on them */
const ENOUGH = 10;
/** Runs averaged for how much merging we expect */
const EXPECTED_RUNS = 100;

const newest = await first<{ day_start_date: string }>('fct_validator_stake_by_withdrawal_address_daily', {
  day_start_date_ne: new Date().toISOString().slice(0, 10),
  validator_count_gt: '0',
  order_by: 'day_start_date desc',
});
if (!newest) throw new Error('No snapshot recorded');
const lastDay = process.argv[2] ?? newest.day_start_date;
const history = await readHistory(lastDay);

/** The core with today's largest validator, and nobody merging at the end, since no fork has happened yet */
const at = (input: SimulationInput, days: number, strays = STRAYS): SimulationResult => {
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
    strays,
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

/**
 * How far off what we expected was in the `days` after `start`: of deposits and exits as a share of all stake a day, and
 * how many times as much, or as little, was merged
 */
function missed(start: string, days: number): Strays {
  const end = addDays(start, days);
  const before = history.inputOn(start);
  const moved = history.movedBetween(start, end);
  const merged = mergedByFork(before.stakers, before.mergeHistory, days, 1);
  let expected = 0;
  for (let run = 0; run < EXPECTED_RUNS; run++) {
    merged(run, 0).forEach((share, i) => (expected += ((before.stakers[i]?.smallEth ?? 0) * share) / EXPECTED_RUNS));
  }
  const off = (sum: number, daily: number): number => Math.abs(sum / days - daily) / before.active.eth;
  return {
    deposits: off(moved.deposited, before.deposited.expected),
    exits: off(moved.exited, before.exited.expected),
    merging: expected > 0 ? Math.exp(Math.abs(Math.log(Math.max(1, moved.merged) / expected))) : 1,
  };
}

interface Forecast {
  horizon: number;
  start: string;
  end: string;
  missed: Strays;
}
const forecasts = HORIZONS.flatMap(horizon =>
  history.days
    .filter(start => addDays(start, horizon) <= lastDay)
    .map((start): Forecast => ({ horizon, start, end: addDays(start, horizon), missed: missed(start, horizon) }))
);
/** How far off nine in ten of `among` were at most */
function sizedOn(among: Forecast[]): Strays {
  const reach = (what: keyof Strays): number => {
    const misses = among.map(f => f.missed[what]).sort((a, b) => a - b);
    return misses[Math.round(0.9 * (misses.length - 1))] ?? 0;
  };
  return { deposits: reach('deposits'), exits: reach('exits'), merging: reach('merging') };
}

interface Score {
  name: string;
  horizon: number;
  start: string;
  /** How far above what happened the model was, and assuming nothing changes */
  model: number;
  still: number;
  held: boolean;
  /** Whether the range held when sized only on forecasts over by the start, or null when too few were */
  unseen: boolean | null;
}
const scores = forecasts.flatMap(({ horizon, start, end }) => {
  const input = history.inputOn(start);
  const [model, still, actual] = [at(input, horizon), at(input, 0), at(history.inputOn(end), 0)];
  const past = forecasts.filter(f => f.end <= start);
  const blind = past.length >= ENOUGH ? at(input, horizon, sizedOn(past)) : null;
  return MEASURES.map(({ name, of }): Score => {
    const real = of(actual).median;
    const off = (result: SimulationResult): number => of(result).median / real - 1;
    const holds = (result: SimulationResult): boolean => of(result).low <= real && real <= of(result).high;
    const unseen = blind && holds(blind);
    return { name, horizon, start, model: off(model), still: off(still), held: holds(model), unseen };
  });
});

const lines = [`Simulator backtest up to ${lastDay}. How far off the number was, and how often the range held it:`, ''];
lines.push(
  '| | Days ahead | Starts | Model | Nothing changes | Model minus real | Range held |',
  '|---|---|---|---|---|---|---|'
);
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
      const [bias, held] = [mean(own.map(s => s.model)), mean(own.map(s => Number(s.held)))];
      lines.push(
        `| ${name}, ${title} | ${horizon} | ${own.length} | ${percent(model)} | ${percent(still)} | ${percent(bias)} | ${percent(held)} |`
      );
      lost ||= name === 'ETH in the core' && !(model <= still);
    }
  }
}
const heldUnseen = (among: Score[]): string =>
  percent(mean(among.flatMap(s => (s.unseen === null ? [] : [Number(s.unseen)]))));
const reaches = ({ deposits, exits, merging }: Strays): string =>
  `${(100 * deposits).toFixed(2)}% and ${(100 * exits).toFixed(2)}% of all stake a day, and ${merging.toFixed(0)} times`;
lines.push(
  '',
  `On days it wasn't sized on, the range held ${heldUnseen(scores)} of the time, and ${heldUnseen(scores.filter(s => s.start >= half))} since ${half}. Each start used only forecasts that were over by then.`,
  '',
  `Nine in ten times deposits, exits and merging were off by at most ${reaches(sizedOn(forecasts))}. In use: ${reaches(STRAYS)}.`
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

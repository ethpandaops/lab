import { totalCount, type ReleaseState, type StateCounts } from '@/pages/ethereum/forks/utils/required-releases';

const ALL_STATES: readonly ReleaseState[] = ['updated', 'old', 'unknown'];

/** The state's whole percentage, rounded so that the three add up to 100 */
export function wholeShare(counts: StateCounts, state: ReleaseState): string {
  const total = totalCount(counts);
  const exact = ALL_STATES.map(name => ({ name, percent: (counts[name] / total) * 100 }));
  const missing = 100 - exact.reduce((sum, { percent }) => sum + Math.floor(percent), 0);
  const raised = [...exact].sort((a, b) => (b.percent % 1) - (a.percent % 1)).slice(0, missing);
  const percent = (counts[state] / total) * 100;
  const whole = Math.floor(percent) + (raised.some(({ name }) => name === state) ? 1 : 0);
  if (whole === 0 && percent > 0) return '<1%';
  return whole === 100 && percent < 100 ? '>99%' : `${whole}%`;
}

/**
 * How many whole points chance moves the updated share by, either way, in 95 of 100 samples of this many blocks.
 * Undefined close to 0% and 100%, where an even margin would run past them or claim no doubt at all.
 */
export function chancePoints(counts: StateCounts): number | undefined {
  const total = totalCount(counts);
  const share = counts.updated / total;
  const points = 1.96 * Math.sqrt((share * (1 - share)) / total) * 100;
  const isEven = share * 100 - points >= 1 && share * 100 + points <= 99;
  return isEven ? Math.round(points) : undefined;
}

import { describe, expect, it } from 'vitest';

import { answer, condition, DEFAULT_SCENARIO, isCertain, paramsOf, scenarioName } from './scenario';

describe('scenario', () => {
  it('counts the days from the snapshot to the fork, and none when the fork has passed', () => {
    expect(paramsOf(DEFAULT_SCENARIO, '2026-12-21')).toMatchObject({ days: 130, mergers: 10, othersChance: 0.5 });
    expect(paramsOf({ ...DEFAULT_SCENARIO, fork: '2026-12-01' }, '2026-12-21').days).toBe(0);
    expect(paramsOf({ ...DEFAULT_SCENARIO, who: [] }, '2026-12-21').mergers).toEqual([]);
  });

  it('only calls a scenario certain when no merge is left to chance', () => {
    expect(isCertain(DEFAULT_SCENARIO)).toBe(false);
    expect(isCertain({ ...DEFAULT_SCENARIO, top: 20, rest: 0 })).toBe(true);
    expect(isCertain({ ...DEFAULT_SCENARIO, top: 20, rest: 95 })).toBe(false);
    expect(isCertain({ ...DEFAULT_SCENARIO, who: ['a'], rest: 100 })).toBe(true);
  });

  it('answers with the count most runs give, and how often', () => {
    expect(answer([2, 2, 3], false)).toBe('it takes 2 holders to stop finality in 2 of 3 runs');
    expect(answer([1, 1], false)).toBe('it takes 1 holder to stop finality in every run');
    expect(answer([1, 1], true)).toBe('it takes 1 holder to stop finality');
    expect(answer([null, null, 4], false)).toBe('no group of known holders can stop finality in 2 of 3 runs');
  });

  it('names who merges and only the settings that set two scenarios apart', () => {
    expect(condition({ ...DEFAULT_SCENARIO, top: 0, rest: 0 })).toBe('If nobody merges at the fork');
    expect(condition({ ...DEFAULT_SCENARIO, who: ['a', 'b'] })).toBe('If the 2 stakers you chose merge');
    const other = { ...DEFAULT_SCENARIO, core: 6144 as const, top: 7 };
    expect(scenarioName(other, DEFAULT_SCENARIO)).toBe('7 of 20 merge, others 50%, core of 6,144');
    expect(scenarioName(DEFAULT_SCENARIO, other)).toBe('Half merge, core of 7,168');
  });
});

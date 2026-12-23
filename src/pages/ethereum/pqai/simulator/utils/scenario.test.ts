import { describe, expect, it } from 'vitest';

import {
  changedCount,
  changedIn,
  DEFAULT_SCENARIO,
  isCertain,
  isDefault,
  paramsOf,
  scenarioName,
  withView,
} from './scenario';

describe('scenario', () => {
  it('counts the days from the snapshot to the fork, and none when the fork has passed', () => {
    expect(paramsOf(DEFAULT_SCENARIO, '2026-12-21', '2027-01-26')).toMatchObject({
      days: 130,
      glamsterdam: 36,
      mergers: { count: 10, pick: 'random' },
      othersChance: 0.5,
    });
    expect(paramsOf({ ...DEFAULT_SCENARIO, fork: '2026-12-01' }, '2026-12-21', '2026-12-01').days).toBe(0);
    expect(paramsOf({ ...DEFAULT_SCENARIO, who: [] }, '2026-12-21', '2026-12-01').mergers).toEqual([]);
  });

  it('lets whoever a view counts decide, except operators, who keep the last one', () => {
    const byOrganisation = withView(DEFAULT_SCENARIO, 'organisation');
    expect(byOrganisation.decider).toBe('organisation');
    expect(withView(byOrganisation, 'operator_organisation').decider).toBe('organisation');
    expect(withView(DEFAULT_SCENARIO, 'operator_organisation').decider).toBe('owner');
    expect(isDefault(byOrganisation)).toBe(true);
    expect(isDefault({ ...byOrganisation, seed: 1 })).toBe(false);
  });

  it('only calls a scenario certain when no merge is left to chance', () => {
    expect(isCertain(DEFAULT_SCENARIO)).toBe(false);
    expect(isCertain({ ...DEFAULT_SCENARIO, top: 20, rest: 0 })).toBe(true);
    expect(isCertain({ ...DEFAULT_SCENARIO, top: 20, rest: 95 })).toBe(false);
    expect(isCertain({ ...DEFAULT_SCENARIO, who: ['a'], rest: 100 })).toBe(true);
  });

  it('counts the changed settings by the tab they are in', () => {
    const changed = { ...DEFAULT_SCENARIO, shares: { lido: 40 }, pick: 'largest' as const, seed: 3, rest: 0 };
    expect((['stakers', 'pace', 'core', 'runs'] as const).map(tab => changedIn(changed, tab))).toEqual([2, 0, 0, 1]);
    expect(changedCount(changed)).toBe(3);
    expect(scenarioName(changed, DEFAULT_SCENARIO)).toBe('largest 10 of 20 merge, others 0%, own merge shares, seed 3');
  });

  it('names who merges and only the settings that set two scenarios apart', () => {
    const other = { ...DEFAULT_SCENARIO, core: 6144 as const, top: 7 };
    expect(scenarioName(other, DEFAULT_SCENARIO)).toBe('7 of 20 merge, others 50%, core of 6,144');
    expect(scenarioName(DEFAULT_SCENARIO, other)).toBe('Half merge, core of 7,168');
  });
});

import { describe, expect, it } from 'vitest';

import {
  changedCount,
  changedIn,
  DEFAULT_SCENARIO,
  isDefault,
  paramsOf,
  registerDays,
  scenarioName,
  withView,
  type Scenario,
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

  it('gives stakers the time between registering opening and the fork, or less', () => {
    const days = (fork: string, register: Scenario['register'] = 'open'): number | null =>
      registerDays({ fork, register });
    expect(days('2027-04-30')).toBe(105);
    expect(days('2028-01-15')).toBe(365);
    expect(days('2026-12-31')).toBe(0);
    expect(days('2027-04-30', 40)).toBe(40);
    expect(days('2027-04-30', 200)).toBe(105);
    expect(days('2026-12-31', 'all')).toBeNull();
  });

  it('gives stakers the time between registering opening and the fork, or less', () => {
    const days = (fork: string, register: Scenario['register'] = 'open'): number | null =>
      registerDays({ fork, register });
    expect(days('2027-04-30')).toBe(105);
    expect(days('2028-01-15')).toBe(365);
    expect(days('2026-12-31')).toBe(0);
    expect(days('2027-04-30', 40)).toBe(40);
    expect(days('2027-04-30', 200)).toBe(105);
    expect(days('2026-12-31', 'all')).toBeNull();
  });

  it('lets whoever a view counts decide, and owners in the operator view whichever view came before', () => {
    const byOrganisation = withView(DEFAULT_SCENARIO, 'organisation');
    expect(byOrganisation.decider).toBe('organisation');
    const byOperator = withView(DEFAULT_SCENARIO, 'operator_organisation');
    expect(byOperator.decider).toBe('owner');
    expect(withView(byOrganisation, 'operator_organisation')).toEqual(byOperator);
    expect(isDefault(byOperator)).toBe(true);
    expect(isDefault({ ...byOperator, decider: 'organisation' })).toBe(false);
    expect(isDefault(byOrganisation)).toBe(true);
    expect(isDefault({ ...byOrganisation, seed: 1 })).toBe(false);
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

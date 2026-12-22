import { describe, expect, it } from 'vitest';

import { DEFAULT_SCENARIO, isDefault, type Scenario } from './scenario';
import { changedSearch, fromSearch, fullSearch, simulatorSearchSchema } from './search';

describe('simulator links', () => {
  it('leaves the defaults out of the address bar and reads them back', () => {
    expect(changedSearch(DEFAULT_SCENARIO)).toEqual({});
    const scenario: Scenario = { ...DEFAULT_SCENARIO, rest: 0, core: 6144, who: ['lido'], by: 'operator_organisation' };
    const search = changedSearch(scenario);
    expect(search).toEqual({ rest: 0, core: 6144, who: ['lido'], by: 'operator_organisation' });
    expect(fromSearch(simulatorSearchSchema.parse(search), scenario.by)).toEqual(scenario);
  });

  it('writes every setting into a copied link, so it opens the same once a default changes', () => {
    const pinned: Scenario = { ...DEFAULT_SCENARIO, who: [], rest: 100 };
    const search = fullSearch(DEFAULT_SCENARIO, '2026-12-21', pinned);
    expect(search).toEqual({
      top: 10,
      stake: 100,
      rest: 50,
      fork: '2027-04-30',
      consolidations: 100,
      deposits: 100,
      exits: 100,
      cap: 8192,
      core: 7168,
      by: 'organisation',
      day: '2026-12-21',
      vs: expect.objectContaining({ who: [], rest: 100, core: 7168 }),
    });
    const parsed = simulatorSearchSchema.parse(search);
    const opened = fromSearch(parsed, 'organisation');
    expect(opened).toEqual(DEFAULT_SCENARIO);
    expect(isDefault(opened)).toBe(true);
    expect(parsed.vs && fromSearch(parsed.vs, 'organisation')).toEqual(pinned);
  });

  it('ignores what a link gets wrong', () => {
    const search = simulatorSearchSchema.parse({ top: 21, rest: 'x', core: 5000, fork: 'soon', cap: 2048 });
    expect(fromSearch(search, 'organisation')).toEqual({ ...DEFAULT_SCENARIO, cap: 2048 });
  });
});

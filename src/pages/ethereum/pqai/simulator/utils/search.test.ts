import { describe, expect, it } from 'vitest';

import { DEFAULT_SCENARIO, isDefault, withView, type Scenario } from './scenario';
import { changedSearch, fromSearch, fullSearch, simulatorSearchSchema } from './search';

/** The scenarios a link with these search params opens */
const open = (search: Record<string, unknown>): ReturnType<typeof fromSearch> =>
  fromSearch(simulatorSearchSchema.parse(search));

describe('simulator links', () => {
  it('leaves the defaults out of the address bar, but always names the view once anything is set', () => {
    expect(changedSearch(DEFAULT_SCENARIO, null)).toEqual({});
    const scenario: Scenario = { ...DEFAULT_SCENARIO, rest: 0, core: 5000, who: ['lido'], shares: { lido: 40 } };
    expect(changedSearch(scenario, null)).toEqual({
      v: 3,
      rest: 0,
      core: 5000,
      who: ['lido'],
      shares: { lido: 40 },
      by: 'owner',
    });
    for (const by of ['owner', 'organisation', 'operator_organisation'] as const) {
      const viewed = withView(scenario, by);
      expect(open(changedSearch(viewed, DEFAULT_SCENARIO))).toEqual({
        scenario: viewed,
        pinned: withView({ ...DEFAULT_SCENARIO, decider: viewed.decider }, by),
        older: false,
      });
    }
  });

  it('writes every setting into a copied link, so it opens the same once a default changes', () => {
    const pinned: Scenario = { ...DEFAULT_SCENARIO, who: [], rest: 100 };
    const search = fullSearch(DEFAULT_SCENARIO, '2026-12-21', pinned);
    const { who: _, by, decider: __, ...settings } = DEFAULT_SCENARIO;
    expect(search).toEqual({
      v: 3,
      ...settings,
      by,
      day: '2026-12-21',
      vs: expect.objectContaining({ who: [], rest: 100, core: 7168 }),
    });
    const opened = open(search);
    expect(opened).toEqual({ scenario: DEFAULT_SCENARIO, pinned, older: false });
    expect(isDefault(opened.scenario)).toBe(true);
  });

  it('opens links from before the owner view as they were made, with the defaults of the time', () => {
    const first = {
      by: 'organisation',
      decider: 'organisation',
      exits: 100,
      flow: 'lastMonth',
      register: 'all',
      runs: 200,
      csm: 'merges',
    };
    expect(open({}).scenario).toEqual(DEFAULT_SCENARIO);
    expect(open({ network: 'mainnet' }).scenario).toEqual(DEFAULT_SCENARIO);
    for (const search of [{ top: 20 }, { who: ['figment'] }, { by: 'organisation' }]) {
      expect(open(search).scenario).toEqual({ ...DEFAULT_SCENARIO, ...first, ...search });
    }
    expect(open({ day: '2026-12-21' }).scenario).toEqual({ ...DEFAULT_SCENARIO, ...first });
    expect(open({ vs: { rest: 0 } })).toMatchObject({ scenario: first, pinned: { ...first, rest: 0 } });
    expect(open({ by: 'operator_organisation', exits: 0 }).scenario).toMatchObject({
      ...first,
      by: 'operator_organisation',
      exits: 0,
    });
  });

  it("keeps exits and deposits at the last month's pace in links made when they were", () => {
    const { scenario } = open({ v: 2, by: 'owner', rest: 0 });
    expect(scenario).toEqual({ ...DEFAULT_SCENARIO, rest: 0, exits: 50, flow: 'lastMonth', register: 'all' });
    expect(open(changedSearch({ ...scenario, top: 3 }, null)).scenario).toEqual({ ...scenario, top: 3 });
    expect(open({ v: 2, by: 'owner', exits: 100 }).scenario).toMatchObject({ exits: 100, flow: 'lastMonth' });
  });

  it('keeps organisations deciding in an operator link that says so, or is from when they did', () => {
    const view = { by: 'operator_organisation' } as const;
    const { scenario } = open({ v: 3, ...view, decider: 'organisation' });
    expect(scenario).toEqual({ ...DEFAULT_SCENARIO, ...view, decider: 'organisation' });
    expect(open(changedSearch(scenario, null)).scenario).toEqual(scenario);
    expect(open(fullSearch(scenario, '2026-12-21', null)).scenario).toEqual(scenario);
    expect(open(view).scenario.decider).toBe('organisation');
    expect(open({ v: 2, ...view }).scenario.decider).toBe('owner');
    expect(open({ v: 3, ...view }).scenario.decider).toBe('owner');
    expect(open({ v: 3, by: 'owner', decider: 'organisation' }).scenario.decider).toBe('owner');
  });

  it("keeps a link's day in the address bar without taking the scenario back to the first defaults", () => {
    const search = changedSearch(DEFAULT_SCENARIO, null, '2026-12-21');
    expect(search).toEqual({ v: 3, by: 'owner', day: '2026-12-21' });
    expect(open(search).scenario).toEqual(DEFAULT_SCENARIO);
  });

  it('carries the fork date and the time to register in every link', () => {
    const scenario: Scenario = { ...DEFAULT_SCENARIO, fork: '2027-05-15', register: 90 };
    expect(changedSearch(scenario, null)).toMatchObject({ fork: '2027-05-15', register: 90 });
    expect(open(changedSearch(scenario, null)).scenario).toEqual(scenario);
    expect(fullSearch(DEFAULT_SCENARIO, '2026-12-21', null)).toMatchObject({ fork: '2027-04-30', register: 'open' });
    expect(open({ v: 3, by: 'owner', register: 'all' }).scenario.register).toBe('all');
    expect(open({ v: 3, by: 'owner', register: 999 }).scenario.register).toBe('open');
  });

  it('says when a link is from before the model last changed', () => {
    expect(open({}).older).toBe(false);
    expect(open({ v: 3, by: 'owner' }).older).toBe(false);
    expect(open({ v: 2, by: 'owner' }).older).toBe(true);
    expect(open({ day: '2026-12-21' }).older).toBe(true);
  });

  it('ignores what a link gets wrong', () => {
    const search = {
      v: 3,
      top: 21,
      rest: 'x',
      core: 100,
      fork: 'soon',
      runs: 1e6,
      shares: { a: 200 },
      by: 'owner',
      cap: 2048,
    };
    expect(open(search).scenario).toEqual({ ...DEFAULT_SCENARIO, cap: 2048 });
  });
});

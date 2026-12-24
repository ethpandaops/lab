import { z } from 'zod';

import { COUNT_ROLES } from '@/pages/ethereum/pqai/orbit/constants';

import { DEFAULT_SCENARIO, LAST_FORK_DAY, LIMITS, MAX_BALANCES, withView, type Scenario } from './scenario';
import { REGISTER_DAYS } from './registration';
import { LARGEST } from './simulation';

const whole = (min: number, max: number): z.ZodCatch<z.ZodOptional<z.ZodNumber>> =>
  z.number().int().min(min).max(max).optional().catch(undefined);

const scenarioSchema = z.object({
  /** How many of the 20 largest merge, and which when it isn't a random pick */
  top: whole(0, LARGEST),
  pick: z.enum(['random', 'largest', 'smallest']).optional().catch(undefined),
  /** The ones that merge by name, in place of a count */
  who: z.array(z.string()).optional().catch(undefined),
  stake: whole(0, 100),
  /** The ones that merge another percentage of their stake than `stake` */
  shares: z.record(z.string(), z.number().int().min(0).max(100)).optional().catch(undefined),
  rest: whole(0, 100),
  fork: z.iso
    .date()
    .refine(day => day <= LAST_FORK_DAY)
    .optional()
    .catch(undefined),
  consolidations: whole(0, 200),
  deposits: whole(0, 200),
  exits: whole(0, 200),
  flow: z.enum(['expected', 'lastMonth']).optional().catch(undefined),
  register: z
    .union([z.number().int().min(0).max(REGISTER_DAYS), z.enum(['open', 'all'])])
    .optional()
    .catch(undefined),
  cap: z
    .union(MAX_BALANCES.map(b => z.literal(b)))
    .optional()
    .catch(undefined),
  core: whole(LIMITS.core.min, LIMITS.core.max),
  orbit: whole(LIMITS.orbit.min, LIMITS.orbit.max),
  lido: z.enum(['one', 'split']).optional().catch(undefined),
  csm: z.enum(['apart', 'merges']).optional().catch(undefined),
  runs: whole(LIMITS.runs.min, LIMITS.runs.max),
  seed: whole(LIMITS.seed.min, LIMITS.seed.max),
});
type ScenarioSearch = z.infer<typeof scenarioSchema>;

/** Written into every link, so one without it is known to be from before these defaults */
const LINK_VERSION = 3;

export const simulatorSearchSchema = scenarioSchema.extend({
  v: z
    .union([z.literal(2), z.literal(LINK_VERSION)])
    .optional()
    .catch(undefined),
  by: z
    .enum(['owner', ...COUNT_ROLES.map(r => r.id)])
    .optional()
    .catch(undefined),
  /** Who decides on merging in the operator view */
  decider: z.enum(['owner', 'organisation']).optional().catch(undefined),
  /** Snapshot the runs start from; absent means the latest */
  day: z.iso.date().optional().catch(undefined),
  /** The pinned scenario */
  vs: scenarioSchema.optional().catch(undefined),
});
export type SimulatorSearch = z.infer<typeof simulatorSearchSchema>;

const KEYS = [
  'top',
  'pick',
  'stake',
  'shares',
  'rest',
  'fork',
  'consolidations',
  'deposits',
  'exits',
  'flow',
  'register',
  'cap',
  'core',
  'orbit',
  'lido',
  'csm',
  'runs',
  'seed',
] as const;

/** The defaults that links of version 2 left out, from when paces were of the last month's and everyone registered */
const MONTH_DEFAULTS: Scenario = { ...DEFAULT_SCENARIO, exits: 50, flow: 'lastMonth', register: 'all' };

/** The defaults that links without a version left out, from when the page opened on organisations */
const FIRST_DEFAULTS: Scenario = {
  ...MONTH_DEFAULTS,
  exits: 100,
  runs: 200,
  csm: 'merges',
  by: 'organisation',
  decider: 'organisation',
};

/**
 * The scenarios in the address bar, with the defaults of the link's time for what they leave out, and whether the link is
 * from before the model last changed
 */
export function fromSearch(search: SimulatorSearch): { scenario: Scenario; pinned: Scenario | null; older: boolean } {
  const { v, by, decider, day, vs, ...settings } = search;
  const isBare = [by, day, vs, ...[...KEYS, 'who' as const].map(k => settings[k])].every(value => value === undefined);
  const defaults = v === LINK_VERSION || isBare ? DEFAULT_SCENARIO : v === 2 ? MONTH_DEFAULTS : FIRST_DEFAULTS;
  const view = by ?? defaults.by;
  const scenarioOf = (from: ScenarioSearch): Scenario => {
    const scenario = withView(
      {
        ...defaults,
        ...Object.fromEntries(KEYS.filter(k => from[k] !== undefined).map(k => [k, from[k]])),
        who: from.who ?? null,
      },
      view
    );
    return view === 'operator_organisation' ? { ...scenario, decider: decider ?? defaults.decider } : scenario;
  };
  return { scenario: scenarioOf(settings), pinned: vs ? scenarioOf(vs) : null, older: v !== LINK_VERSION && !isBare };
}

const viewSearch = ({ by, decider }: Scenario): Pick<SimulatorSearch, 'by' | 'decider'> => ({
  by,
  ...(by === 'operator_organisation' ? { decider } : {}),
});

const changed = (s: Scenario): ScenarioSearch => ({
  ...Object.fromEntries(
    KEYS.filter(k => JSON.stringify(s[k]) !== JSON.stringify(DEFAULT_SCENARIO[k])).map(k => [k, s[k]])
  ),
  ...(s.who ? { who: s.who } : {}),
});

/**
 * The settings that differ from the defaults, and the day when a link chose one, for the address bar while a reader
 * explores
 */
export function changedSearch(s: Scenario, pinned: Scenario | null, day?: string): SimulatorSearch {
  const settings = { ...changed(s), ...(pinned ? { vs: changed(pinned) } : {}), ...(day ? { day } : {}) };
  const isBare = Object.keys(settings).length === 0 && s.by === DEFAULT_SCENARIO.by;
  return isBare ? {} : { v: LINK_VERSION, ...settings, ...viewSearch(s) };
}

/**
 * Every setting and the snapshot day, defaults included, for the Copy link button: what it opens doesn't change when a
 * default or the data does
 */
export function fullSearch(s: Scenario, day: string, pinned: Scenario | null): SimulatorSearch {
  const all = (from: Scenario): ScenarioSearch => ({
    ...Object.fromEntries(KEYS.filter(k => k !== 'top' || !from.who).map(k => [k, from[k]])),
    ...(from.who ? { who: from.who } : {}),
  });
  return { v: LINK_VERSION, ...all(s), ...viewSearch(s), day, ...(pinned ? { vs: all(pinned) } : {}) };
}

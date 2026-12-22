import { z } from 'zod';

import { CORE_SIZES, COUNT_ROLES } from '@/pages/ethereum/pqai/orbit/constants';

import { DEFAULT_SCENARIO, MAX_BALANCES, type Scenario } from './scenario';
import { LARGEST } from './simulation';

const percentage = (max: number): z.ZodCatch<z.ZodOptional<z.ZodNumber>> =>
  z.number().int().min(0).max(max).optional().catch(undefined);

const scenarioSchema = z.object({
  /** How many of the 20 largest merge, picked at random */
  top: percentage(LARGEST),
  /** The organisations that merge, in place of a random pick */
  who: z.array(z.string()).optional().catch(undefined),
  stake: percentage(100),
  rest: percentage(100),
  fork: z.iso.date().optional().catch(undefined),
  consolidations: percentage(200),
  deposits: percentage(200),
  exits: percentage(200),
  cap: z
    .union(MAX_BALANCES.map(b => z.literal(b)))
    .optional()
    .catch(undefined),
  core: z
    .union(CORE_SIZES.map(c => z.literal(c)))
    .optional()
    .catch(undefined),
});

export const simulatorSearchSchema = scenarioSchema.extend({
  by: z
    .enum(COUNT_ROLES.map(r => r.id))
    .optional()
    .catch(undefined),
  /** Snapshot the runs start from; absent means the latest */
  day: z.iso.date().optional().catch(undefined),
  /** The pinned scenario */
  vs: scenarioSchema.optional().catch(undefined),
});
export type SimulatorSearch = z.infer<typeof simulatorSearchSchema>;

const KEYS = ['top', 'stake', 'rest', 'fork', 'consolidations', 'deposits', 'exits', 'cap', 'core'] as const;

/** A scenario from the address bar, with the defaults for what it leaves out */
export function fromSearch(search: z.infer<typeof scenarioSchema>, by: Scenario['by']): Scenario {
  const set = Object.fromEntries(KEYS.filter(k => search[k] !== undefined).map(k => [k, search[k]]));
  return { ...DEFAULT_SCENARIO, ...set, who: search.who ?? null, by };
}

/** The scenario's settings that differ from the defaults, for the address bar while a reader explores */
export const changedSearch = (s: Scenario): SimulatorSearch => ({
  ...Object.fromEntries([...KEYS, 'by' as const].filter(k => s[k] !== DEFAULT_SCENARIO[k]).map(k => [k, s[k]])),
  ...(s.who ? { who: s.who } : {}),
});

/**
 * Every setting and the snapshot day, defaults included, for the Copy link button: what it opens doesn't change when a
 * default or the data does
 */
export function fullSearch(s: Scenario, day: string, pinned: Scenario | null): SimulatorSearch {
  const all = (from: Scenario): SimulatorSearch => ({
    ...Object.fromEntries(KEYS.filter(k => k !== 'top' || !from.who).map(k => [k, from[k]])),
    ...(from.who ? { who: from.who } : {}),
  });
  return { ...all(s), by: s.by, day, ...(pinned ? { vs: all(pinned) } : {}) };
}

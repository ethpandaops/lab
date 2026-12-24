import type {
  FctValidatorQueueByWithdrawalAddressDaily,
  FctValidatorStakeByEntityDaily,
  FctValidatorStakeByWithdrawalAddressDaily,
} from '@/api/types.gen';

import { addDays, pastOn, recordedThrough, straysOf, type HistoryRows, type PastForecast } from './history';
import { STRETCH_DAYS } from './merging';
import type { LabelKinds } from './owners';
import { simulationInput, type SimulationInput } from './simulation';

/** Rows of the tables a simulation starts from: the day's own, and what was recorded before it, which may go past it */
export interface Tables extends HistoryRows {
  kinds: LabelKinds;
  addresses: FctValidatorStakeByWithdrawalAddressDaily[];
  entities: FctValidatorStakeByEntityDaily[];
  queues: FctValidatorQueueByWithdrawalAddressDaily[];
}

/** An input whose runs have yet to be sized on how far off past forecasts were, which takes a moment */
export type UnsizedInput = Omit<SimulationInput, 'strays'> & { forecasts: PastForecast[] };

export const sized = ({ forecasts, ...input }: UnsizedInput): SimulationInput => ({
  ...input,
  strays: straysOf(forecasts) ?? { deposits: 0, exits: 0, merging: 1 },
});

/**
 * The validators on `day` with what each staker had merged by then, and what we expect of them from there. That goes by
 * what had happened by `day`, or by the last day it was recorded. Null when nothing was
 */
export function inputOn(day: string, tables: Tables): UnsizedInput | null {
  const { uptake, movement, consolidations, ...rows } = tables;
  const through = recordedThrough(day, tables);
  if (through === null) return null;
  const { forecasts, ...past } = pastOn(through, { uptake, movement, consolidations });
  const input = simulationInput({
    ...rows,
    ...past,
    consolidations: consolidations.filter(c => (c.day_start_date ?? '') <= day),
    recentFrom: addDays(day, 1 - STRETCH_DAYS),
  });
  return { ...input, forecasts };
}

import type {
  FctValidatorConsolidationByEntityDaily,
  FctValidatorExitByEntityDaily,
  FctValidatorOperationDaily,
  FctValidatorQueueByWithdrawalAddressDaily,
  FctValidatorStakeByEntityDaily,
  FctValidatorStakeByWithdrawalAddressDaily,
} from '@/api/types.gen';

import { depositFlow, exitFlow } from './flows';
import { STRETCH_DAYS, type MergeHistory } from './merging';
import type { LabelKinds } from './owners';
import { simulationInput, type SimulationInput, type Strays } from './simulation';

const DAY_MS = 86_400_000;

/** What the backtest measured from the past, up to `through` */
export interface Measured {
  through: string;
  /** By the day each starts, for `STRETCH_DAYS` */
  stretches: Array<{ start: string } & MergeHistory[number]>;
  /** Share of newly activated ETH that came in large validators before each day, oldest first */
  largeDeposits: Array<{ day: string; share: number }>;
  /** How far off nine in ten forecasts that were over by each day were at most, oldest first */
  strays: Array<{ day: string } & Strays>;
}

/** Rows of the tables a simulation starts from: the day's own, and what moved before it, which may go past it */
export interface Tables {
  kinds: LabelKinds;
  addresses: FctValidatorStakeByWithdrawalAddressDaily[];
  entities: FctValidatorStakeByEntityDaily[];
  queues: FctValidatorQueueByWithdrawalAddressDaily[];
  consolidations: FctValidatorConsolidationByEntityDaily[];
  deposits: FctValidatorOperationDaily[];
  exits: FctValidatorExitByEntityDaily[];
}

const daysBefore = (day: string, days: number): string =>
  new Date(Date.parse(day) - days * DAY_MS).toISOString().slice(0, 10);

/** The validators on `day`, and what we expect of them from there, knowing only what had happened by then */
export function inputOn(day: string, tables: Tables, measured: Measured): SimulationInput {
  const { deposits, exits, consolidations, ...rows } = tables;
  return simulationInput({
    ...rows,
    consolidations: consolidations.filter(c => (c.day_start_date ?? '') <= day),
    recentFrom: daysBefore(day, STRETCH_DAYS - 1),
    mergeHistory: measured.stretches.filter(s => s.start <= daysBefore(day, STRETCH_DAYS)),
    largeDeposits: measured.largeDeposits.filter(d => d.day <= day).at(-1)?.share ?? 0,
    strays: measured.strays.filter(s => s.day <= day).at(-1) ?? { deposits: 0, exits: 0, merging: 1 },
    deposited: depositFlow(
      deposits.map(d => ({ day: d.day_start_date, gwei: d.amount ?? 0 })),
      day
    ),
    exited: exitFlow(
      exits.map(e => ({
        day: e.day_start_date,
        gwei: (e.voluntary_exit_effective_balance ?? 0) + (e.exit_request_effective_balance ?? 0),
      })),
      day
    ),
  });
}

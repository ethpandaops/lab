import { z } from 'zod';

/** `fork` is the week either side of Glamsterdam's activation day */
export type RepricingWindow = 'fork' | '7d' | '30d';

export const repricingSearchSchema = z.object({
  t: z.enum(['fork', '7d', '30d']).optional().catch(undefined),
});

export const FORK_WINDOW_DAYS = 7;

export const REPRICING_TABLE = 'fct_transaction_out_of_gas_by_address_daily';

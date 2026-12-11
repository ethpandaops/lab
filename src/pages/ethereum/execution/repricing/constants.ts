import { z } from 'zod';

/** The chart's range; `fork` is the week either side of Glamsterdam's activation day */
export type RepricingWindow = 'fork' | '7d' | '30d' | '90d' | '1y' | 'all';

/** The recipients table's own window, which reads one row per recipient a day and so stays short */
export type RecipientsWindow = 'fork' | '7d' | '30d';

export const repricingSearchSchema = z.object({
  t: z.enum(['fork', '7d', '30d', '90d', '1y', 'all']).optional().catch(undefined),
  g: z.enum(['day', 'hour']).optional().catch(undefined),
  r: z.enum(['fork', '7d', '30d']).optional().catch(undefined),
});

export const WINDOW_DAYS: Record<Exclude<RepricingWindow, 'fork' | 'all'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '1y': 365,
};

export const FORK_WINDOW_DAYS = 7;

/** The chart's tables: one row a day across the network, or one an hour for the fork week and the last 7 days */
export const FAILURE_TABLE = { day: 'fct_transaction_failure_daily', hour: 'fct_transaction_failure_hourly' };

/** The recipients table's table: one row per recipient with a failure, per day */
export const RECIPIENT_TABLE = 'fct_transaction_out_of_gas_by_address_daily';

import { z } from 'zod';

/** The page's tabs, in order, as `tab` names them */
export const VALIDATORS_TABS = ['overview', 'requests'] as const;

export const validatorsSearchSchema = z.object({
  tab: z.enum(VALIDATORS_TABS).default('overview').catch('overview'),
  /** The range, shared by both tabs. Only Requests has 24h and 7d, and only Overview 2y */
  t: z.enum(['24h', '7d', '30d', '90d', '1y', '2y', 'all']).optional().catch(undefined),
});

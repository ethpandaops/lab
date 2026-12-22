import { z } from 'zod';

import { requestTypeSearchSchema } from './requests/constants';

/** The page's tabs, in order, as `tab` names them */
export const VALIDATORS_TABS = ['overview', 'requests'] as const;

export const validatorsSearchSchema = z.object({
  tab: z.enum(VALIDATORS_TABS).default('overview').catch('overview'),
  /** The range, shared by both tabs */
  t: z.enum(['30d', '90d', '1y', '2y', 'all']).optional().catch(undefined),
  /** The request type the Requests tab shows */
  type: requestTypeSearchSchema,
});

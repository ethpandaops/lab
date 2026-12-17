import { z } from 'zod';

import { REQUEST_TYPES } from '@/pages/ethereum/validators/utils/execution-requests';

/** Complete UTC days the page covers, ending yesterday; `all` starts at the table's first complete day */
export const REQUESTS_WINDOW_DAYS = { '30d': 30, '90d': 90, '1y': 365, all: null } as const;
export type RequestsWindow = keyof typeof REQUESTS_WINDOW_DAYS;

export const REQUESTS_WINDOW_OPTIONS = [
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '1y', label: '1y' },
  { value: 'all', label: 'All' },
] as const;

export const executionRequestsSearchSchema = z.object({
  t: z.enum(['30d', '90d', '1y', 'all']).optional().catch(undefined),
  type: z.enum(REQUEST_TYPES).optional().catch(undefined),
});

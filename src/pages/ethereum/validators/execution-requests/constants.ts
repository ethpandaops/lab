import { z } from 'zod';

import { REQUEST_TYPES } from '@/pages/ethereum/validators/utils/execution-requests';

/** Complete UTC days the page covers, ending yesterday */
export const REQUESTS_WINDOW_DAYS = { '14d': 14, '30d': 30, '90d': 90 } as const;
export type RequestsWindow = keyof typeof REQUESTS_WINDOW_DAYS;

export const REQUESTS_WINDOW_OPTIONS = [
  { value: '14d', label: '14d' },
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
] as const;

export const executionRequestsSearchSchema = z.object({
  t: z.enum(['14d', '30d', '90d']).optional().catch(undefined),
  type: z.enum(REQUEST_TYPES).optional().catch(undefined),
});

import { z } from 'zod';

import { SPEC } from '@/utils/consensus-spec';

/** Range the readiness page measures pace, churn use and entity progress over; `all` starts at Electra */
export type ReadinessRange = '30d' | '90d' | '1y' | 'all';

export const READINESS_RANGE_DAYS: Record<ReadinessRange, number | null> = {
  '30d': 30,
  '90d': 90,
  '1y': 365,
  all: null,
};

export const READINESS_RANGE_OPTIONS = [
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '1y', label: '1y' },
  { value: 'all', label: 'All' },
] as const;

export const DEFAULT_READINESS_RANGE: ReadinessRange = '30d';

export const readinessSearchSchema = z.object({
  t: z.enum(['30d', '90d', '1y', 'all']).optional().catch(undefined),
});

/** Glamsterdam's mainnet epoch as penciled in (Jan 26 2027), used until the network config schedules the fork */
export const PENCILED_IN_GLOAS: Record<string, number> = { mainnet: SPEC.GLOAS_FORK_EPOCH };

export const ACDT_106_URL = 'https://forkcast.org/calls/acdt/106/';

import { z } from 'zod';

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
export const PENCILED_IN_GLOAS: Record<string, number> = { mainnet: 505_600 };

/** Attestation committees per slot under EIP-8530, down from 64 */
export const PQ_COMMITTEES_PER_SLOT = 16;

/** Consolidations waiting longer than this for churn mean the churn, not the stakers, sets the pace */
export const CHURN_BOUND_WAIT_EPOCHS = 225;

export const ACDT_106_URL = 'https://forkcast.org/calls/acdt/106/';

/**
 * When Francesco D'Amato's estimate at ACDT #106 had each share of mainnet stake on 0x02, assuming full consolidation
 * churn and Glamsterdam at the end of January. Keyed by target label; `day` is the date the estimate's wording names.
 */
export const ACDT_106_ESTIMATES: Record<string, Record<string, { label: string; day: string }>> = {
  mainnet: {
    '⅔': { label: 'Mid Feb 2027', day: '2027-02-15' },
    '75%': { label: 'Mid Mar 2027', day: '2027-03-15' },
    '90%': { label: 'End of Apr 2027', day: '2027-04-30' },
  },
};

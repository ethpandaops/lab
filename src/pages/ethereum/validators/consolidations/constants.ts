import { z } from 'zod';

/** Range the consolidations page covers; `all` starts at Electra, which introduced consolidations */
export type ConsolidationsWindow = '30d' | '90d' | '1y' | 'all';

export const consolidationsSearchSchema = z.object({
  t: z.enum(['30d', '90d', '1y', 'all']).optional().catch(undefined),
});

export const CONSOLIDATIONS_WINDOW_DAYS: Record<ConsolidationsWindow, number | null> = {
  '30d': 30,
  '90d': 90,
  '1y': 365,
  all: null,
};

export const CONSOLIDATIONS_WINDOW_OPTIONS = [
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: '1y', label: '1y' },
  { value: 'all', label: 'All' },
] as const;

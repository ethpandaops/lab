import { z } from 'zod';

/**
 * Search params and range options of the Glamsterdam pages. Kept apart from `glamsterdam.ts` so the routes, which
 * load with the app, don't pull in its date helpers.
 */
export const glamsterdamSearchSchema = z.object({
  t: z.enum(['7d', '30d', '90d', 'all']).optional().catch(undefined),
  g: z.enum(['day', 'hour']).optional().catch(undefined),
});

export const GLAMSTERDAM_WINDOW_OPTIONS = [
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: 'all', label: 'All' },
] as const;

/** Daily or hourly rows, offered on the ranges that cover a week or less */
export const GLAMSTERDAM_GRAIN_OPTIONS = [
  { value: 'day', label: 'Daily' },
  { value: 'hour', label: 'Hourly' },
] as const;

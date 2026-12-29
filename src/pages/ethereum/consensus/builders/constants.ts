import { z } from 'zod';

import { glamsterdamSearchSchema } from '@/utils/glamsterdam-search';

/** The page's choices, so a link shows what its sender saw */
export const buildersSearchSchema = glamsterdamSearchSchema.extend({
  /** The slots payload arrivals cover; slots 1–31 when absent */
  slots: z.enum(['first']).optional().catch(undefined),
});

/**
 * The tables the page waits for by day and by hour, from xatu-cbt's Gloas settlement models. The registry tables stay
 * empty on a network where no builder registers, so the page doesn't wait for them.
 */
export const BUILDERS_TABLES = {
  day: ['fct_builder_performance_daily'],
  hour: ['fct_builder_performance_hourly'],
};

import { z } from 'zod';

import { glamsterdamSearchSchema } from '@/utils/glamsterdam-search';

/** The page's choices, so a link shows what its sender saw */
export const buildersSearchSchema = glamsterdamSearchSchema.extend({
  /** The slots payload arrivals cover; slots 1–31 when absent */
  slots: z.enum(['first']).optional().catch(undefined),
});

/** The tables the page reads by day and by hour, from xatu-cbt's Gloas settlement models */
export const BUILDERS_TABLES = {
  day: ['fct_builder_performance_daily', 'fct_builder_registry_daily'],
  hour: ['fct_builder_performance_hourly', 'fct_builder_registry_hourly'],
};

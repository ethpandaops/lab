import type { FctVerifierCallDaily } from '@/api/types.gen';

export interface VerifierCallsChartProps {
  rows: FctVerifierCallDaily[];
  /** UTC days the chart covers, oldest first */
  days: string[];
}

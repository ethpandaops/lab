import type { ProtocolSummary } from '@/pages/ethereum/staking/utils/staking';

export interface ProtocolsTableProps {
  summaries: ProtocolSummary[];
  /** Time the oldest request's age runs to, in milliseconds */
  nowMs: number;
}

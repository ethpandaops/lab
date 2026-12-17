import type { ChangeEvent } from '@/pages/ethereum/bridges/changes/utils/changes';

export interface ChangeTimelineProps {
  events: ChangeEvent[];
  emptyMessage: string;
}

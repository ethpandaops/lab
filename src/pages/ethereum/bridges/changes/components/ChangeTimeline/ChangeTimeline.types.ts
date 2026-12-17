import type { ChangeEvent } from '@/pages/ethereum/bridges/changes/utils/changes';
import type { ChangeGroup } from '@/pages/ethereum/bridges/constants';

export interface ChangeTimelineProps {
  events: ChangeEvent[];
  emptyMessage: string;
  /** Groups the reader filtered by; a row's badge shows one of them */
  picked: ChangeGroup[];
}

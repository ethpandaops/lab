import type { ChangeEvent } from '@/pages/ethereum/bridges/changes/utils/changes';
import type { ChangeGroup } from '@/pages/ethereum/bridges/constants';

export interface ChangeTimelineProps {
  events: ChangeEvent[];
  /** Changes with what the rows were picked by, which sends the table back to its first page */
  resetKey?: string;
  emptyMessage: string;
  /** Groups the reader filtered by; a row's badge shows one of them */
  picked: ChangeGroup[];
}

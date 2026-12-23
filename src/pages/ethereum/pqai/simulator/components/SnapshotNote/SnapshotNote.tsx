import type { JSX } from 'react';

import { Hint } from '@/pages/ethereum/pqai/simulator/components/Hint';
import { formatDayLabel } from '@/utils/time';

import type { SnapshotNoteProps } from './SnapshotNote.types';

/** Which validators the runs start from, or that they are loading or running */
export function SnapshotNote({ day, running }: SnapshotNoteProps): JSX.Element {
  if (!day) return <span role="status">Loading validators</span>;
  return (
    <span className="flex items-center gap-1.5 text-xs">
      <span role="status">{running ? 'Updating' : `Validators on ${formatDayLabel(day)}`}</span>
      <Hint about="these validators">
        Validators already exiting are left out, and queued consolidations count as done.
      </Hint>
    </span>
  );
}

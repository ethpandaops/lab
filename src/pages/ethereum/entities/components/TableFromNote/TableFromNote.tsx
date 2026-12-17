import type { JSX } from 'react';

import { Alert } from '@/components/Feedback/Alert';
import { groupTwins, useTableFrom } from '@/pages/ethereum/entities/hooks/useTableFrom';
import { formatDayLabel } from '@/utils/time';

export interface TableFromNoteProps {
  /** Daily tables the section reads */
  tables: readonly string[];
  /** First day the section shows; undefined for the whole history, which starts where the tables' group twins do */
  rangeStart?: string;
  className?: string;
}

/**
 * Says from which day a section has figures when its tables' earliest rows start after the range it shows, as while
 * their history backfills; renders nothing once they cover it.
 */
export function TableFromNote({ tables, rangeStart, className }: TableFromNoteProps): JSX.Element | null {
  const { from } = useTableFrom(tables);
  const twins = groupTwins(tables);
  const history = useTableFrom(twins, rangeStart === undefined && twins.length > 0);
  const start = rangeStart ?? history.from;
  if (!from || !start || start >= from) return null;
  return <Alert variant="info" title={`Showing from ${formatDayLabel(from)}`} className={className} />;
}

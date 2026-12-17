import type { JSX } from 'react';

import { Alert } from '@/components/Feedback/Alert';
import { useNetwork } from '@/hooks/useNetwork';
import { useTableFrom } from '@/pages/ethereum/entities/hooks/useTableFrom';
import { dayOf } from '@/pages/ethereum/entities/utils/overview';
import { formatDayLabel } from '@/utils/time';

export interface TableFromNoteProps {
  /** Daily tables the section reads */
  tables: readonly string[];
  /** First day the section asks for; undefined for the whole history, from genesis */
  rangeStart?: string;
  className?: string;
}

/**
 * Says from which day a section has figures when its tables' earliest rows start after the range it asks for, as
 * while their history backfills; renders nothing once they cover it.
 */
export function TableFromNote({ tables, rangeStart, className }: TableFromNoteProps): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const from = useTableFrom(tables);
  const start = rangeStart ?? (currentNetwork ? dayOf(currentNetwork.genesis_time) : undefined);
  if (!from || !start || start >= from) return null;
  return <Alert variant="info" title={`Showing from ${formatDayLabel(from)}`} className={className} />;
}

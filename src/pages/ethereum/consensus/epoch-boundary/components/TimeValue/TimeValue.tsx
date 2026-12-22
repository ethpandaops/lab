import type { JSX } from 'react';
import clsx from 'clsx';
import { hasEnoughSamples, type TimingValue } from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

interface TimeValueProps {
  value: TimingValue;
  /** Sets a baseline back from the time it is compared with */
  muted?: boolean;
}

/** A time with its sample count, or the count alone below the sample floor */
export function TimeValue({ value, muted = false }: TimeValueProps): JSX.Element {
  const enough = hasEnoughSamples(value);
  return (
    <span className="flex flex-col whitespace-nowrap tabular-nums">
      <span className={clsx('text-xs sm:text-sm', enough && !muted ? 'font-semibold text-foreground' : 'text-muted')}>
        {enough ? `${value.ms.toLocaleString()} ms` : value.n > 0 ? 'too few' : '–'}
      </span>
      <span className="text-xs text-muted">n {value.n.toLocaleString()}</span>
    </span>
  );
}

import type { JSX } from 'react';
import clsx from 'clsx';
import { MIN_SAMPLE, formatRate } from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

interface ShareValueProps {
  num: number;
  den: number;
  /** Sets the share at headline size */
  headline?: boolean;
  className?: string;
}

/** A share over its counts, or the counts alone below the sample floor */
export function ShareValue({ num, den, headline = false, className }: ShareValueProps): JSX.Element {
  const low = den < MIN_SAMPLE;
  return (
    <span className={clsx('flex flex-col tabular-nums', className)}>
      <span
        className={clsx(
          low ? 'text-xs text-muted sm:text-sm' : 'font-semibold',
          !low && (headline ? 'text-xl text-primary' : 'text-xs text-foreground sm:text-sm')
        )}
      >
        {low ? 'too few' : formatRate(num, den)}
      </span>
      <span className="text-xs whitespace-nowrap text-muted">
        {num.toLocaleString()} of {den.toLocaleString()}
      </span>
    </span>
  );
}

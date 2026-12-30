import type { JSX } from 'react';
import clsx from 'clsx';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { useNow } from '@/hooks/useNow';
import { secondsToCountdown } from './countdown';

interface ActivationProps {
  /** Activation time (unix seconds) */
  at: number;
  className?: string;
}

/** Time left, ticking every second, over the activation time; after activation, that time alone */
export function Activation({ at, className }: ActivationProps): JSX.Element {
  const left = at - Math.floor(useNow() / 1000);
  const { days, hours, minutes, seconds } = secondsToCountdown(Math.max(0, left));
  const cells: Array<[number, string]> = [
    [days, 'd'],
    [hours, 'h'],
    [minutes, 'm'],
    [seconds, 's'],
  ];
  return (
    <div className={clsx('shrink-0', className)}>
      {left > 0 && (
        <div className="inline-flex gap-2.5 text-2xl/8 font-semibold tracking-tight text-foreground tabular-nums">
          {cells.map(([value, unit]) => (
            <span key={unit}>
              {unit === 'd' ? value : String(value).padStart(2, '0')}
              <span className="ml-0.5 text-sm font-medium text-foreground-70">{unit}</span>
            </span>
          ))}
        </div>
      )}
      <div className="text-xs/5 text-foreground-70">
        {left > 0 ? 'Starts' : 'Started'} <Timestamp timestamp={at} format="short" className="text-foreground-70" />
      </div>
    </div>
  );
}

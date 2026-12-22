import { useEffect, useState, type JSX } from 'react';

import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';

import { tally } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import type { SummaryBarProps } from './SummaryBar.types';

/** On a phone, the three counts pinned to the bottom while the controls push the results off screen */
export function SummaryBar({ needed, resultsRef }: SummaryBarProps): JSX.Element | null {
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const results = resultsRef.current;
    if (!results) return;
    const observer = new IntersectionObserver(([entry]) => {
      // Below the screen, so the reader is still at the controls
      setHidden(!entry || entry.isIntersecting || entry.boundingClientRect.top < 0);
    });
    observer.observe(results);
    return () => observer.disconnect();
  }, [resultsRef]);

  if (hidden) return null;
  return (
    <button
      type="button"
      onClick={() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-4 py-2.5 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset lg:hidden"
    >
      <span className="grid grid-cols-3 gap-3 text-left">
        {THRESHOLDS.map((t, i) => (
          <span key={t.id} className="flex flex-col">
            <span className="text-2xs text-muted">{t.power}</span>
            <span className="text-base font-semibold text-foreground tabular-nums">
              {tally(needed.map(n => n[i] ?? null))[0]?.holders ?? 'None'}
            </span>
          </span>
        ))}
      </span>
    </button>
  );
}

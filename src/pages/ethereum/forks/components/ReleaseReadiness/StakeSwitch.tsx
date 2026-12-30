import { useId, useRef, type JSX } from 'react';
import clsx from 'clsx';
import type { StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';

const EASE = 'cubic-bezier(0.3, 1.3, 0.5, 1)';

/** Each option's icon is the page's bar in small: updated, not updated, and what can't be told, which Known leaves out */
const OPTIONS: ReadonlyArray<{ value: StakeCounted; label: string; updated: number; old: number }> = [
  { value: 'all', label: 'All stake', updated: 5, old: 8 },
  { value: 'known', label: 'Known stake', updated: 8.5, old: 14.5 },
];
const ICON_WIDTH = 24;
const GAP = 1;

/** From the other option's bar to this one's: the hatched part folds away or back out, and the rest fills the room */
function animateIcon(icon: Element, to: StakeCounted): void {
  const [own, other] = to === 'all' ? OPTIONS : [...OPTIONS].reverse();
  if (!own || !other) return;
  const shift = other.updated - own.updated;
  const folded = `translateX(${ICON_WIDTH - own.updated - own.old - 2 * GAP}px) scaleX(0)`;
  const moves: Record<string, Keyframe[]> = {
    updated: [{ transform: `scaleX(${other.updated / own.updated})` }, { transform: 'none' }],
    old: [{ transform: `translateX(${shift}px) scaleX(${other.old / own.old})` }, { transform: 'none' }],
    unknown: to === 'all' ? [{ transform: folded }, { transform: 'none' }] : [],
  };
  for (const [part, frames] of Object.entries(moves)) {
    if (frames.length === 0) continue;
    icon
      .querySelector(`[data-part="${part}"]`)
      ?.animate(frames, { delay: 60, duration: 520, easing: EASE, fill: 'backwards' });
  }
}

/**
 * Which stake every share on the page is of. The chosen half slides across, and its icon does once what the page's bar
 * does with it.
 */
export function StakeSwitch({
  stake,
  onChange,
}: {
  stake: StakeCounted;
  onChange: (stake: StakeCounted) => void;
}): JSX.Element {
  const groupId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const choose = (value: StakeCounted): void => {
    onChange(value);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const icon = groupRef.current?.querySelector(`[data-icon="${value}"]`);
    if (icon) animateIcon(icon, value);
  };
  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label="Shares of"
      className="relative grid h-10 grid-cols-2 rounded-sm bg-foreground-5 text-sm font-medium ring-1 ring-border ring-inset"
    >
      <div aria-hidden className="absolute inset-0.75">
        <div
          className={clsx(
            'h-full w-1/2 rounded-xs bg-surface shadow-sm ring-1 ring-foreground-15 transition-transform duration-300 motion-reduce:transition-none',
            stake === 'known' && 'translate-x-full'
          )}
          style={{ transitionTimingFunction: EASE }}
        />
      </div>
      {OPTIONS.map(({ value, label, updated, old }) => (
        <label
          key={value}
          className={clsx(
            'relative flex cursor-pointer items-center justify-center gap-2.5 rounded-sm px-3 whitespace-nowrap transition-colors select-none has-focus-visible:ring-2 has-focus-visible:ring-foreground sm:px-4',
            stake === value ? 'text-foreground' : 'text-foreground-60 hover:text-foreground'
          )}
        >
          <input
            type="radio"
            name={groupId}
            value={value}
            checked={stake === value}
            onChange={() => choose(value)}
            className="sr-only"
          />
          <svg
            data-icon={value}
            viewBox="0 0 24 12"
            aria-hidden
            className={clsx('h-3 w-6 transition-opacity', stake !== value && 'opacity-60')}
          >
            <rect data-part="updated" y={0} width={updated} height={12} rx={1} className="fill-success" />
            <g transform={`translate(${updated + GAP} 0)`}>
              <rect data-part="old" width={old} height={12} rx={1} className="fill-foreground-25" />
            </g>
            {value === 'all' && (
              <g transform={`translate(${updated + old + 2 * GAP} 0)`}>
                <path
                  data-part="unknown"
                  d="M0.5 4.5L4.5 0.5M0.5 9L9 0.5M2 11.5L8.5 5M6 11.5L8.5 9"
                  className="stroke-foreground-60"
                  strokeWidth={1.25}
                  strokeLinecap="round"
                />
              </g>
            )}
          </svg>
          {label}
        </label>
      ))}
    </div>
  );
}

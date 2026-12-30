import { useId, useRef, type JSX } from 'react';
import clsx from 'clsx';
import type { Option } from './viewOptions';

const EASE = 'cubic-bezier(0.3, 1.4, 0.5, 1)';

/** How each kind of icon part moves when its option is chosen; every part ends where it rests */
const MOVES: Record<string, { frames: Keyframe[]; delay: number; stagger: number; duration: number }> = {
  pop: {
    frames: [
      { opacity: 0, transform: 'translateY(-6px)' },
      { opacity: 1, transform: 'none' },
    ],
    delay: 80,
    stagger: 90,
    duration: 380,
  },
  link: { frames: [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], delay: 140, stagger: 90, duration: 260 },
  unfold: { frames: [{ transform: 'scaleX(0)' }, { transform: 'none' }], delay: 120, stagger: 0, duration: 420 },
  fold: {
    frames: [
      { opacity: 1, transform: 'translateX(-3.5px)' },
      { opacity: 1, transform: 'translateX(-3.5px) scaleX(0)' },
    ],
    delay: 120,
    stagger: 0,
    duration: 300,
  },
  center: {
    frames: [{ transform: 'translateX(-3.5px)' }, { transform: 'none' }],
    delay: 380,
    stagger: 0,
    duration: 320,
  },
};

/** One of two choices. The chosen half slides across, and its icon acts out what it means once */
export function ViewSwitch<T extends string>({
  options,
  value: chosen,
  onChange,
  label: groupLabel,
}: {
  options: readonly [Option<T>, Option<T>];
  value: T;
  onChange: (value: T) => void;
  label: string;
}): JSX.Element {
  const groupId = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const choose = (value: T): void => {
    onChange(value);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const icon = groupRef.current?.querySelector(`[data-icon="${value}"]`);
    for (const [part, { frames, delay, stagger, duration }] of Object.entries(MOVES)) {
      icon
        ?.querySelectorAll(`[data-part="${part}"]`)
        .forEach((element, i) =>
          element.animate(frames, { delay: delay + i * stagger, duration, easing: EASE, fill: 'backwards' })
        );
    }
  };
  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={groupLabel}
      className="relative grid h-9 grid-cols-2 rounded-sm bg-foreground-5 text-xs font-medium ring-1 ring-border ring-inset"
    >
      <div aria-hidden className="absolute inset-0.5">
        <div
          className={clsx(
            'h-full w-1/2 rounded-xs bg-surface shadow-sm ring-1 ring-foreground-15 transition-transform duration-300 motion-reduce:transition-none',
            chosen === options[1].value && 'translate-x-full'
          )}
          style={{ transitionTimingFunction: EASE }}
        />
      </div>
      {options.map(({ value, label, icon }) => (
        <label
          key={value}
          className={clsx(
            'relative flex cursor-pointer items-center justify-center gap-1.5 rounded-sm px-1.5 whitespace-nowrap transition-colors select-none has-focus-visible:ring-2 has-focus-visible:ring-foreground sm:gap-2 sm:px-3',
            chosen === value ? 'text-foreground' : 'text-foreground-60 hover:text-foreground'
          )}
        >
          <input
            type="radio"
            name={groupId}
            value={value}
            checked={chosen === value}
            onChange={() => choose(value)}
            className="sr-only"
          />
          <svg
            data-icon={value}
            viewBox="0 0 16 16"
            aria-hidden
            className={clsx('size-4 overflow-visible transition-colors', chosen === value && 'text-success')}
          >
            {icon}
          </svg>
          {label}
        </label>
      ))}
    </div>
  );
}

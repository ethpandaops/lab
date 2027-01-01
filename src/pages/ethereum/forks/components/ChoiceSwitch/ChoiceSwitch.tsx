import { useId, useRef, useState, type JSX, type ReactNode } from 'react';
import clsx from 'clsx';

/** One of a few choices, where the chosen side slides across */
export function ChoiceSwitch<T extends string>({
  label,
  options,
  value,
  onChange,
  compact = false,
}: {
  /** What is being chosen, for screen readers */
  label: string;
  options: ReadonlyArray<{ value: T; label: string; icon?: ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  /** The height of a card header's controls */
  compact?: boolean;
}): JSX.Element {
  const groupId = useId();
  const [ringed, setRinged] = useState(false);
  const leftWindowRef = useRef(false);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      // Any key, such as a screenshot shortcut, turns :focus-visible on after a click, so the ring follows how focus came
      onPointerDown={() => setRinged(false)}
      onKeyDown={event => event.key.startsWith('Arrow') && setRinged(true)}
      onFocus={event => {
        if (!leftWindowRef.current) setRinged(event.target.matches(':focus-visible'));
        leftWindowRef.current = false;
      }}
      onBlur={event => {
        leftWindowRef.current = document.activeElement === event.target;
        if (!leftWindowRef.current) setRinged(false);
      }}
      className={clsx(
        'relative grid shrink-0 auto-cols-fr grid-flow-col rounded-sm bg-foreground-5 font-medium ring-1 ring-border ring-inset',
        compact ? 'h-8 text-xs' : 'h-10 text-sm',
        ringed && 'outline-2 outline-offset-2 outline-foreground'
      )}
    >
      <div aria-hidden className="absolute inset-0.75">
        <div
          className="h-full rounded-xs bg-surface shadow-sm ring-1 ring-foreground-15 transition-transform duration-250 ease-in-out motion-reduce:transition-none"
          style={{
            width: `${100 / options.length}%`,
            transform: `translateX(${100 * options.findIndex(option => option.value === value)}%)`,
          }}
        />
      </div>
      {options.map(option => (
        <label
          key={option.value}
          className={clsx(
            'relative flex cursor-pointer items-center justify-center whitespace-nowrap transition-colors duration-250 ease-in-out select-none motion-reduce:transition-none',
            compact ? 'gap-1.5 px-3' : 'gap-2.5 px-3 sm:px-4',
            value === option.value ? 'text-foreground' : 'text-foreground-70 hover:text-foreground'
          )}
        >
          <input
            type="radio"
            name={groupId}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          {option.icon}
          {option.label}
        </label>
      ))}
    </div>
  );
}

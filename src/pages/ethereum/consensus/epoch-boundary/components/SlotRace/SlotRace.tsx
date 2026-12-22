import type { JSX } from 'react';
import clsx from 'clsx';

/** When a block passed each point of the slot, in milliseconds from its start */
export interface RaceLane {
  label: string;
  /** Slot 0 stands out, the baseline does not */
  tone: 'primary' | 'muted';
  seen: number;
  head: number | null;
  payload: number | null;
  payloadP90: number | null;
}

interface SlotRaceProps {
  lanes: RaceLane[];
  /** What is due when, in milliseconds */
  deadlines: { label: string; ms: number }[];
}

const TONES = {
  primary: { fill: 'bg-primary', line: 'border-primary' },
  muted: { fill: 'bg-muted', line: 'border-muted' },
};

const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)} s`;

/** Lanes of when a block is seen, becomes head and gets its payload, against the slot's deadlines */
export function SlotRace({ lanes, deadlines }: SlotRaceProps): JSX.Element {
  const latest = Math.max(
    ...deadlines.map(d => d.ms),
    ...lanes.flatMap(l => [l.seen, l.head ?? 0, l.payload ?? 0, l.payloadP90 ?? 0])
  );
  const end = latest / 1000 + 0.4;
  const at = (ms: number): string => `${(ms / (end * 1000)) * 100}%`;

  return (
    <div className="flex flex-col gap-2 px-2">
      <div className="relative h-4 text-xs text-muted">
        {deadlines.map(d => (
          <span
            key={d.label}
            className={clsx(
              'absolute whitespace-nowrap',
              d.ms > latest * 0.9 ? '-translate-x-full' : '-translate-x-1/2'
            )}
            style={{ left: at(d.ms) }}
          >{`${d.label}, ${d.ms / 1000} s`}</span>
        ))}
      </div>
      <div className="relative">
        {deadlines.map(d => (
          <span
            key={d.label}
            aria-hidden
            className="absolute inset-y-0 border-l border-dashed border-foreground"
            style={{ left: at(d.ms) }}
          />
        ))}
        <div className="flex flex-col gap-3 py-2">
          {lanes.map(lane => {
            const tone = TONES[lane.tone];
            return (
              <div key={lane.label}>
                <span className="text-xs font-semibold text-foreground">{lane.label}</span>
                <div className="relative h-14">
                  <span className="absolute inset-x-0 top-6 border-t border-border" />
                  {lane.head !== null && (
                    <span
                      className={clsx('absolute top-5 h-2', tone.fill)}
                      style={{ left: at(lane.seen), width: at(lane.head - lane.seen) }}
                    />
                  )}
                  {lane.payload !== null && lane.payloadP90 !== null && (
                    <span
                      className={clsx('absolute top-6 border-t-2 border-dotted', tone.line)}
                      style={{ left: at(lane.payload), width: at(lane.payloadP90 - lane.payload) }}
                    />
                  )}
                  {lane.payloadP90 !== null && (
                    <Mark ms={lane.payloadP90} at={at} name="90% of payloads seen" shape="tick" tone={lane.tone} />
                  )}
                  <Mark ms={lane.seen} at={at} name="Block seen" shape="ring" tone={lane.tone} />
                  {lane.head !== null && (
                    <Mark ms={lane.head} at={at} name="Block is head" shape="dot" tone={lane.tone} above />
                  )}
                  {lane.payload !== null && (
                    <Mark ms={lane.payload} at={at} name="Payload seen" shape="square" tone={lane.tone} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="relative h-4 text-xs text-muted tabular-nums" aria-hidden>
        {Array.from({ length: Math.floor(end) + 1 }, (_, s) => (
          <span key={s} className="absolute -translate-x-1/2" style={{ left: at(s * 1000) }}>
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

const SHAPES = {
  ring: 'rounded-full border-2 bg-surface',
  dot: 'rounded-full',
  square: 'rounded-2xs',
  tick: 'max-w-0.5',
};

/** One point of a lane with its time, above the line or below it */
function Mark({
  ms,
  at,
  name,
  shape,
  tone,
  above = false,
}: {
  ms: number;
  at: (ms: number) => string;
  name: string;
  shape: keyof typeof SHAPES;
  tone: RaceLane['tone'];
  above?: boolean;
}): JSX.Element {
  return (
    <>
      <span
        className={clsx(
          'absolute top-6 size-3 -translate-1/2',
          SHAPES[shape],
          shape === 'ring' ? TONES[tone].line : TONES[tone].fill
        )}
        style={{ left: at(ms) }}
        title={name}
      />
      <span
        className={clsx(
          'absolute bg-surface text-xs whitespace-nowrap text-muted tabular-nums',
          above ? 'top-0' : 'top-8',
          shape === 'ring' ? '-translate-x-3/4' : shape === 'square' ? '-translate-x-1/4' : '-translate-x-1/2'
        )}
        style={{ left: at(ms) }}
      >
        <span className="sr-only">{name} </span>
        {seconds(ms)}
      </span>
    </>
  );
}

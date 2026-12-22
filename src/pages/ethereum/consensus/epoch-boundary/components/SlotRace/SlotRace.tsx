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

/** Whether a lane's points sit far enough apart, on the narrowest lane that names them, to write each name by its time */
function hasRoomForNames({ seen, head, payload, payloadP90 }: RaceLane, end: number): boolean {
  return (
    seen / end > 0.16 &&
    (head === null || head / end > 0.12) &&
    (payload === null || (payload - seen) / end > 0.13) &&
    (payload === null || payloadP90 === null || (payloadP90 - payload) / end > 0.28)
  );
}

/** Whether two points sit closer than `share` of the lane, so that times centred on them would run together on a phone */
const isTight = (from: number | null, to: number | null, end: number, share: number): boolean =>
  from !== null && to !== null && (to - from) / end < share;

/** Lanes of when a block is seen, becomes head and gets its payload, against the slot's deadlines */
export function SlotRace({ lanes, deadlines }: SlotRaceProps): JSX.Element {
  const latest = Math.max(
    ...deadlines.map(d => d.ms),
    ...lanes.flatMap(l => [l.seen, l.head ?? 0, l.payload ?? 0, l.payloadP90 ?? 0])
  );
  const end = latest / 1000 + 0.4;
  const at = (ms: number): string => `${(ms / (end * 1000)) * 100}%`;
  const canName = lanes[0] !== undefined && hasRoomForNames(lanes[0], end * 1000);

  return (
    <div className="@container flex flex-col gap-2 px-2">
      <RaceLegend lanes={lanes} named={canName} />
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
          {lanes.map((lane, index) => {
            const named = canName && index === 0;
            const tone = TONES[lane.tone];
            const raiseP90 = isTight(lane.payload, lane.payloadP90, end * 1000, 0.18);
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
                    <Mark
                      ms={lane.payloadP90}
                      at={at}
                      name="90% seen"
                      shape="tick"
                      tone={lane.tone}
                      named={named}
                      above={raiseP90}
                      startsAtPoint={raiseP90}
                    />
                  )}
                  <Mark ms={lane.seen} at={at} name="Block seen" shape="ring" tone={lane.tone} named={named} />
                  {lane.head !== null && (
                    <Mark
                      ms={lane.head}
                      at={at}
                      name="Block is head"
                      shape="dot"
                      tone={lane.tone}
                      named={named}
                      above
                    />
                  )}
                  {lane.payload !== null && (
                    <Mark
                      ms={lane.payload}
                      at={at}
                      name="Payload seen"
                      shape="square"
                      tone={lane.tone}
                      named={named}
                      startsAtPoint={isTight(lane.seen, lane.payload, end * 1000, 0.08)}
                    />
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
  named,
  above = false,
  startsAtPoint = false,
}: {
  ms: number;
  at: (ms: number) => string;
  name: string;
  shape: keyof typeof SHAPES;
  tone: RaceLane['tone'];
  /** Writes the point's name beside its time where the lane is wide enough; the legend names it otherwise */
  named: boolean;
  above?: boolean;
  /** Runs the time to the right of the point, clear of the one before it */
  startsAtPoint?: boolean;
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
          !startsAtPoint &&
            (shape === 'ring' ? '-translate-x-3/4' : shape === 'square' ? '-translate-x-1/4' : '-translate-x-1/2')
        )}
        style={{ left: at(ms) }}
      >
        <span className={clsx('sr-only', named && '@lg:not-sr-only @lg:whitespace-nowrap')}>{name} </span>
        <span className="font-medium text-foreground">{seconds(ms)}</span>
      </span>
    </>
  );
}

/** What each mark of the race stands for, where the lane doesn't name them itself */
function RaceLegend({ lanes, named }: { lanes: RaceLane[]; named: boolean }): JSX.Element {
  const marks = [
    { name: 'Block seen', className: 'rounded-full border-2 border-foreground', shown: true },
    { name: 'Block is head', className: 'rounded-full bg-foreground', shown: lanes.some(l => l.head !== null) },
    {
      name: 'Payload seen, median to 90%',
      className: 'rounded-2xs bg-foreground',
      shown: lanes.some(l => l.payload !== null),
    },
  ];
  return (
    <ul className={clsx('flex flex-wrap gap-x-4 gap-y-1 pb-2 text-xs text-muted', named && '@lg:hidden')}>
      {marks
        .filter(m => m.shown)
        .map(m => (
          <li key={m.name} className="flex items-center gap-1.5">
            <span aria-hidden className={clsx('size-2.5', m.className)} />
            {m.name}
          </li>
        ))}
    </ul>
  );
}

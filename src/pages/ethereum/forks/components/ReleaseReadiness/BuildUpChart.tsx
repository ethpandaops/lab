import { useState, type JSX, type KeyboardEvent } from 'react';
import clsx from 'clsx';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDay, shortName } from '@/pages/ethereum/forks/utils/format-day';
import { formatUpdatedShare, type TrendPoint } from '@/pages/ethereum/forks/utils/required-releases';
import type { BuildUpBand, GroupedBy } from '@/pages/ethereum/forks/utils/stake-groups';
import { getDataVizColors, type DataHue } from '@/utils/dataVizColors';
import { getConsensusClientColor } from '@/utils/ethereum';
import { formatShare } from '@/utils/number';

/** The plot's height, which `h-70` gives it; labels need it to keep apart */
const HEIGHT = 280;
const LABEL_GAP = 21;
const STEPS = [0.01, 0.02, 0.05, 0.1, 0.2];
/** Operators' colours, largest first. Neighbours differ, and none is near the green of the rest */
const HUES: readonly DataHue[] = [
  'blue',
  'amber',
  'violet',
  'cyan',
  'rose',
  'indigo',
  'slate',
  'fuchsia',
  'sky',
  'orange',
];

/** Label heights (px from the bottom) beside their layers, moved apart where they would overlap */
function spread(centers: number[]): number[] {
  const up: number[] = [];
  for (const center of centers) up.push(Math.max(center, (up.at(-1) ?? 8 - LABEL_GAP) + LABEL_GAP));
  return up.map((at, i) => Math.min(at, HEIGHT - 8 - (centers.length - 1 - i) * LABEL_GAP));
}

/**
 * How the updated share built up, a bar for each day with a layer for each client or operator. The names give their
 * shares now, or on the day the reader points to.
 */
export function BuildUpChart({
  days,
  bands,
  by,
  isToday,
  nameOf,
}: {
  /** The end of each day, and the newest point */
  days: readonly TrendPoint[];
  bands: readonly BuildUpBand[];
  by: GroupedBy;
  /** Whether the newest point is now, rather than activation */
  isToday: boolean;
  nameOf: (id: string) => string;
}): JSX.Element {
  const { success } = useThemeColors();
  const { DATA_COLORS } = getDataVizColors();
  const [picked, setPicked] = useState<number>();
  const newest = days.length - 1;
  const index = picked !== undefined && picked <= newest ? picked : newest;

  const totals = days.map((_, at) => bands.reduce((sum, { shares }) => sum + shares[at]!, 0));
  const top = totals[newest]! * 1.12;
  const step = STEPS.find(size => top / size <= 5) ?? 0.25;
  const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);

  const layers = bands.map(({ id, shares }, i) => {
    const under = bands.slice(0, i).reduce((sum, band) => sum + band.shares[newest]!, 0);
    return {
      id,
      shares,
      key: id ?? 'rest',
      name: id === undefined ? (by === 'client' ? 'Other clients' : 'Everyone else') : shortName(nameOf(id)),
      color:
        id === undefined
          ? success
          : by === 'client'
            ? getConsensusClientColor(id)
            : DATA_COLORS[HUES[i % HUES.length]!],
      opacity: id === undefined ? 0.4 : 1,
      center: ((under + shares[newest]! / 2) / top) * HEIGHT,
    };
  });
  const heights = spread(layers.map(({ center }) => center));
  const dayOf = (at: number): string => (at === newest && isToday ? 'Now' : formatDay(days[at]!.time - 1));

  const onKeyDown = (event: KeyboardEvent): void => {
    const moves: Partial<Record<string, number>> = {
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      Home: 0,
      End: newest,
    };
    const to = moves[event.key];
    if (event.key === 'Escape') setPicked(undefined);
    if (to === undefined) return;
    event.preventDefault();
    setPicked(Math.min(newest, Math.max(0, to)));
  };

  return (
    <div>
      <h3 className="text-sm/5 font-semibold text-foreground">Who updated</h3>
      <p aria-hidden className="text-xs/5 text-foreground-70 tabular-nums">
        {picked === undefined
          ? `How ${isToday ? "today's " : 'the '}${formatUpdatedShare(totals[newest]!)} built up`
          : `${dayOf(index)}: ${formatUpdatedShare(totals[index]!)}`}
      </p>
      <div className="mt-4 flex gap-x-3 gap-y-5 text-xs/4 tabular-nums max-sm:flex-col">
        <div className="min-w-0 flex-1 pl-9">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Who updated, by day"
            aria-valuemin={0}
            aria-valuemax={newest}
            aria-valuenow={index}
            aria-valuetext={`${dayOf(index)}: ${layers.map(({ name, shares }) => `${name} ${formatShare(shares[index]!)}`).join(', ')}`}
            onKeyDown={onKeyDown}
            onPointerLeave={event => event.pointerType === 'mouse' && setPicked(undefined)}
            onBlur={() => setPicked(undefined)}
            className="relative h-70 rounded-xs ring-offset-4 ring-offset-surface focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground"
          >
            {ticks.map(tick => (
              <div key={tick} className="absolute inset-x-0" style={{ bottom: `${(tick / top) * 100}%` }}>
                <div className={clsx('border-t border-border', tick > 0 && 'opacity-60')} />
                <span className="absolute right-full -translate-y-1/2 pr-2 text-muted">{Math.round(tick * 100)}%</span>
              </div>
            ))}
            <div className="absolute inset-0 flex">
              {days.map((day, at) => (
                <div
                  key={day.time}
                  onPointerEnter={() => setPicked(at)}
                  onPointerDown={() => setPicked(at)}
                  className={clsx(
                    'relative flex h-full flex-1 touch-pan-y items-end justify-center px-0.5 transition-opacity duration-150 sm:px-1.5',
                    picked !== undefined && at !== index && 'opacity-40'
                  )}
                >
                  <div
                    className="flex w-full max-w-24 flex-col-reverse overflow-hidden rounded-t-xs bg-surface"
                    style={{ height: `${(totals[at]! / top) * 100}%` }}
                  >
                    {layers
                      .filter(({ shares }) => shares[at]! > 0)
                      .map(({ key, shares, color, opacity }) => (
                        <div
                          key={key}
                          className="shrink-0 border-t border-surface bg-clip-padding"
                          style={{
                            height: `${(shares[at]! / totals[at]!) * 100}%`,
                            backgroundColor: color,
                            opacity,
                          }}
                        />
                      ))}
                  </div>
                  {at === index && (
                    <span
                      className="absolute mb-1 bg-surface px-1 text-sm/5 font-semibold text-foreground"
                      style={{ bottom: `${(totals[at]! / top) * 100}%` }}
                    >
                      {formatUpdatedShare(totals[at]!)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div aria-hidden className="mt-2 flex text-muted">
            {days.map((day, at) => (
              <span
                key={day.time}
                className={clsx(
                  'flex w-0 flex-1 justify-center whitespace-nowrap',
                  at === index && 'font-semibold text-foreground',
                  (newest - at) % Math.ceil(days.length / 4) !== 0 && 'max-md:invisible',
                  (newest - at) % Math.ceil(days.length / 8) !== 0 && 'md:max-xl:invisible',
                  (newest - at) % Math.ceil(days.length / 12) !== 0 && 'xl:invisible'
                )}
              >
                {dayOf(at)}
              </span>
            ))}
          </div>
        </div>
        <ul
          aria-hidden
          className="relative shrink-0 text-sm/4 max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-6 max-sm:gap-y-2.5 sm:h-70 sm:w-56"
        >
          {layers.map(({ key, id, name, shares, color, opacity }, i) => (
            <li
              key={key}
              className="flex min-w-0 items-center gap-1.5 sm:absolute sm:inset-x-0 sm:translate-y-1/2"
              style={{ bottom: heights[i] }}
            >
              <svg viewBox="0 0 10 10" className="size-2.5 shrink-0">
                <rect width={10} height={10} rx={2} fill={color} opacity={opacity} />
              </svg>
              {by === 'client' && id !== undefined && <ClientLogo client={id} size={14} noLink decorative />}
              <span className="truncate text-foreground">{name}</span>
              <span className="font-semibold text-foreground max-sm:ml-auto">{formatShare(shares[index]!)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

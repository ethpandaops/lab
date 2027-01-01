import type { JSX } from 'react';
import clsx from 'clsx';

import { Stripes, TimeGraph } from '@/pages/ethereum/validators/components/TimeGraph';
import { useGraphSize } from '@/pages/ethereum/validators/hooks/useGraphSize';
import { REQUEST_TYPE_CLASSES, REQUEST_TYPE_LABELS } from '@/pages/ethereum/validators/requests/constants';
import {
  reasonsByCount,
  rejectionReasonLabel,
  sumOutcomes,
  type OutcomeBucket,
} from '@/pages/ethereum/validators/utils/execution-requests';
import { DAY, formatSpan, groupFromNewest, HOUR } from '@/pages/ethereum/validators/utils/time-axis';

import type { OutcomeGraphProps } from './RequestOutcomes.types';

const TOP = 16;
const AXIS_HEIGHT = 22;
const JUNK_HEIGHT = 30;
/** Room for "Junk, own scale" */
const SCALE_LABEL_WIDTH = 96;
/** Room for the count of the largest junk column */
const COUNT_WIDTH = 44;
/** Junk fills its lane from this many in a column on, so a single one stays a speck */
const JUNK_SCALE_MIN = 100;
/** Hours or days one column can cover, and the narrowest it can be */
const STEPS = [1, 2, 3, 4, 7, 14, 28];
const MIN_COLUMN = 3.5;

const roundUp = (value: number): number => {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  return Math.ceil([1, 1.5, 2, 3, 4, 5, 8, 10].find(step => value <= step * magnitude)! * magnitude);
};

const compact = (value: number): string =>
  value.toLocaleString('en-US', value >= 10_000 ? { notation: 'compact' } : undefined);

/** "an hour", "a day", "a week" or "per 14 days" */
const perColumn = (step: number, isDay: boolean): string =>
  isDay ? 'an hour' : step === 1 ? 'a day' : step === 7 ? 'a week' : `per ${step} days`;

/** The stretch of junk a column is in, so its count can go beside the whole of it */
function junkAround(columns: OutcomeBucket[], column: OutcomeBucket): { from: number; to: number } {
  const at = columns.indexOf(column);
  let [first, last] = [at, at];
  while (columns[first - 1]?.junk) first--;
  while (columns[last + 1]?.junk) last++;
  return { from: columns[first]!.from, to: columns[last]!.to };
}

/**
 * One type's requests over time: the ones that took effect with the failed ones on top, and junk under the line on a
 * scale of its own, so it can't flatten the others. Time without data yet is striped.
 */
export function OutcomeGraph({
  type,
  buckets,
  decidedUntil,
  from,
  to,
  now,
  isMain,
  hasJunkLane,
}: OutcomeGraphProps): JSX.Element {
  const [ref, { width, inset }] = useGraphSize();
  const isDay = to - from <= 2 * DAY;
  const unit = isDay ? HOUR : DAY;
  const step = STEPS.find(count => (width - 2 * inset) / ((to - from) / unit / count) >= MIN_COLUMN) ?? STEPS.at(-1)!;
  const columns: OutcomeBucket[] = groupFromNewest(buckets, step).map(group => ({
    from: group[0]!.from,
    to: group.at(-1)!.to,
    ...sumOutcomes(group),
  }));
  const dataEnd = columns.at(-1)?.to ?? from;

  const plotHeight = isMain ? 84 : 40;
  const junkHeight = hasJunkLane ? JUNK_HEIGHT : 0;
  const top = roundUp(Math.max(1, ...columns.map(({ applied, failed, unknown }) => applied + failed + unknown)));
  const mostJunk = columns.reduce<OutcomeBucket | undefined>(
    (most, column) => (column.junk > (most?.junk ?? 0) ? column : most),
    undefined
  );
  const burst = mostJunk && junkAround(columns, mostJunk);
  const junkTop = Math.max(JUNK_SCALE_MIN, mostJunk?.junk ?? 0);

  const columnAt = (time: number): OutcomeBucket | undefined => columns.find(column => time < column.to);
  const heading = (time: number): string => {
    const column = columnAt(time);
    if (column) return formatSpan(column, to - from) + (column.to > decidedUntil ? ', so far' : '');
    const start = Math.floor(time / unit) * unit;
    return formatSpan({ from: start, to: start + unit }, to - from);
  };
  const describe = (time: number): string => {
    const column = columnAt(time);
    if (!column) return `${heading(time)}: not decided yet`;
    const parts = [`${column.applied.toLocaleString('en-US')} took effect`];
    if (column.failed) parts.push(`${column.failed.toLocaleString('en-US')} failed`);
    if (column.junk) parts.push(`${column.junk.toLocaleString('en-US')} junk`);
    if (column.unknown) parts.push(`${column.unknown.toLocaleString('en-US')} unclear`);
    return `${heading(time)}: ${parts.join(', ')}`;
  };

  return (
    <div
      ref={ref}
      className={clsx('mt-auto', isMain ? (hasJunkLane ? 'h-38' : 'h-30.5') : hasJunkLane ? 'h-27' : 'h-19.5')}
    >
      {width > 0 && (
        <TimeGraph
          label={`${REQUEST_TYPE_LABELS[type]} over time`}
          width={width}
          inset={inset}
          height={TOP + plotHeight + junkHeight + AXIS_HEIGHT}
          from={from}
          to={to}
          isDay={isDay}
          end={now}
          endLabel={isDay ? 'Now' : 'Today'}
          lastReadable={Math.min(now, to)}
          step={step * unit}
          markAt={time => {
            const column = columnAt(time);
            return column ? (column.from + column.to) / 2 : time;
          }}
          describe={describe}
          tooltip={time => {
            const column = columnAt(time);
            return (
              <>
                <p className="font-semibold text-foreground">{heading(time)}</p>
                {column ? <ColumnCounts column={column} /> : <p>Not decided yet</p>}
              </>
            );
          }}
        >
          {({ x, isPhone }) => {
            const right = width - inset;
            const line = TOP + plotHeight;
            const clamp = (time: number): number => Math.min(right, Math.max(inset, x(time)));
            const lateFrom = clamp(dataEnd);
            const burstLeft = clamp(burst?.from ?? to);
            const isScaleRight = burstLeft < inset + SCALE_LABEL_WIDTH;
            const isCountLeft = burstLeft > inset + SCALE_LABEL_WIDTH + COUNT_WIDTH;
            const burstRight = clamp(burst?.to ?? to);
            const hasCount =
              isCountLeft || burstRight + COUNT_WIDTH < (isScaleRight ? right - SCALE_LABEL_WIDTH : width);
            return (
              <>
                <line x2={width} y1={TOP} y2={TOP} className="stroke-border" />
                {hasJunkLane && <rect y={line} width={width} height={junkHeight} className="fill-foreground-5" />}
                <Stripes x={lateFrom} y={TOP} width={right - lateFrom} height={plotHeight + junkHeight} />
                {columns.map(column => {
                  const left = clamp(column.from);
                  const room = clamp(column.to) - left;
                  if (room <= 0) return null;
                  const barWidth = Math.max(1, room * (room > 8 ? 0.8 : 0.86));
                  const barX = left + (room - barWidth) / 2;
                  const applied = column.applied && Math.max(1.5, (column.applied / top) * plotHeight);
                  const unknown = column.unknown && Math.max(0.8, (column.unknown / top) * plotHeight);
                  const failed = column.failed && Math.max(0.8, (column.failed / top) * plotHeight);
                  return (
                    <g key={column.from}>
                      <rect
                        x={barX}
                        y={line - applied}
                        width={barWidth}
                        height={applied}
                        fill="currentColor"
                        className={REQUEST_TYPE_CLASSES[type]}
                      />
                      <rect
                        x={barX}
                        y={line - applied - unknown}
                        width={barWidth}
                        height={unknown}
                        className="fill-muted"
                      />
                      <rect
                        x={barX}
                        y={line - applied - unknown - failed}
                        width={barWidth}
                        height={failed}
                        className="fill-danger"
                      />
                      {hasJunkLane && column.junk > 0 && (
                        <rect
                          x={barX}
                          y={line + 1}
                          width={barWidth}
                          height={Math.max(2, (column.junk / junkTop) * (junkHeight - 4))}
                          className="fill-foreground-60"
                        />
                      )}
                    </g>
                  );
                })}
                <line x2={width} y1={line} y2={line} className="stroke-foreground-25" />
                <g
                  paintOrder="stroke"
                  strokeWidth={3}
                  strokeLinejoin="round"
                  className="fill-foreground-70 stroke-surface"
                >
                  <text x={inset} y={TOP - 4}>
                    {compact(top)}
                    {(isMain || !isPhone || isDay) && ` ${perColumn(step, isDay)}`}
                  </text>
                  {hasJunkLane && (
                    <text
                      x={isScaleRight ? right : inset}
                      y={line + junkHeight - 7}
                      textAnchor={isScaleRight ? 'end' : 'start'}
                    >
                      Junk, own scale
                    </text>
                  )}
                  {hasJunkLane && hasCount && mostJunk && mostJunk.junk > 1 && (
                    <text
                      x={isCountLeft ? burstLeft - 5 : burstRight + 5}
                      y={line + 15}
                      textAnchor={isCountLeft ? 'end' : 'start'}
                      className="fill-foreground font-semibold"
                    >
                      {mostJunk.junk.toLocaleString('en-US')}
                    </text>
                  )}
                </g>
              </>
            );
          }}
        </TimeGraph>
      )}
    </div>
  );
}

/** What a column holds, with why the failed ones failed */
function ColumnCounts({ column }: { column: OutcomeBucket }): JSX.Element {
  const rows = [
    { name: 'Took effect', count: column.applied, isShown: true },
    { name: 'Failed', count: column.failed, isShown: column.failed > 0 },
    ...reasonsByCount(column.reasons).map(([reason, count]) => ({
      name: rejectionReasonLabel(reason),
      count,
      isShown: true,
      isReason: true,
    })),
    { name: 'Junk', count: column.junk, isShown: column.junk > 0 },
    { name: 'Unclear', count: column.unknown, isShown: column.unknown > 0 },
  ];
  return (
    <dl>
      {rows
        .filter(row => row.isShown)
        .map(row => (
          <div key={row.name} className={clsx('flex justify-between gap-3', 'isReason' in row && 'pl-2.5')}>
            <dt>{row.name}</dt>
            <dd className={clsx(!('isReason' in row) && 'font-semibold text-foreground')}>
              {row.count.toLocaleString('en-US')}
            </dd>
          </div>
        ))}
    </dl>
  );
}

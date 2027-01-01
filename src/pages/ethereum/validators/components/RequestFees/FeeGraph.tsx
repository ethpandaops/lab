import type { JSX } from 'react';
import clsx from 'clsx';

import { Stripes, TimeGraph } from '@/pages/ethereum/validators/components/TimeGraph';
import {
  CONTRACTS,
  excessAt,
  formatRequestFee,
  formatWait,
  highestExcess,
  IMPOSSIBLE_EXCESS,
  NORMAL_EXCESS,
  normalFeeAt,
  perContract,
  REQUEST_CONTRACTS,
  type FeeBucket,
  type FeeLine,
  type PerContract,
  type RequestContract,
} from '@/pages/ethereum/validators/utils/request-fees';
import { DAY, formatClock, formatDate, formatSpan } from '@/pages/ethereum/validators/utils/time-axis';

import type { FeeGraphProps } from './RequestFees.types';

const TOP = 20;
/** Room for "More ETH than exists", and for each character of the peak's time */
const CEILING_LABEL_WIDTH = 128;
const CHARACTER_WIDTH = 7;
/** Columns stop a little above the fees no one can pay, so one burst doesn't flatten a year of the ones they could */
const COLUMN_TOP = 1150;

const CONTRACT_CLASSES: PerContract<string> = {
  withdrawal: 'text-data-blue',
  consolidation: 'text-data-emerald',
};

/** Both fees over time, on a scale where each step up is a multiple of the fee */
export function FeeGraph({ from, to, end, isDay, width, inset, data, historyEnd, queues }: FeeGraphProps): JSX.Element {
  const isLine = 'lines' in data;
  const peaks = isLine
    ? CONTRACTS.flatMap(contract =>
        data.lines[contract].map(([time, excess]) => ({ time, from: time, to: time, excess }))
      )
    : data.buckets.map(bucket => ({
        time: bucket.highestAt,
        from: bucket.from,
        to: bucket.to,
        excess: highestExcess(bucket),
      }));
  const peak = peaks.reduce((a, b) => (b.excess > a.excess ? b : a), {
    time: from,
    from,
    to: from,
    excess: 0,
  });
  const peakLabel = isDay
    ? formatClock(peak.time)
    : isLine
      ? `${formatDate(peak.time, true)}, ${formatClock(peak.time)}`
      : formatDate(peak.time);
  const isRaised = peak.excess > NORMAL_EXCESS;
  const isImpossible = peak.excess >= IMPOSSIBLE_EXCESS;
  const hasCeiling = isImpossible || !isLine;
  const top = isLine ? Math.max(isRaised ? 800 : 760, peak.excess * 1.02) : COLUMN_TOP;

  const normalAt = perContract(contract => (queues ? normalFeeAt(contract, queues[contract]) : null));
  const isEasing = isLine && CONTRACTS.some(contract => normalAt[contract] !== null);

  const bucketAt = (time: number): FeeBucket | undefined =>
    isLine ? undefined : data.buckets.find(bucket => time >= bucket.from && time < bucket.to);
  const excessOf = (contract: RequestContract, time: number): number => {
    if (!isLine) return bucketAt(time)?.excess[contract] ?? 0;
    if (time <= end || !queues) return Math.round(excessAt(data.lines[contract], time));
    const { excess } = queues[contract];
    return Math.max(0, Math.round(excess - (REQUEST_CONTRACTS[contract].targetPerBlock * (time - end)) / 12));
  };
  const heading = (time: number): string => {
    const bucket = bucketAt(time);
    if (bucket) return formatSpan(bucket, to - from);
    if (!isLine) return formatDate(time);
    const clock = isDay ? formatClock(time) : `${formatDate(time, true)}, ${formatClock(time)}`;
    return time > end + 60 ? `${clock}, if nobody sends more` : clock;
  };

  return (
    <TimeGraph
      label="Request fees over time"
      width={width}
      inset={inset}
      height={isRaised || !isLine ? 224 : 136}
      from={from}
      to={to}
      isDay={isDay}
      end={end}
      endLabel={isDay ? (queues ? 'Now' : formatClock(end)) : 'Today'}
      lastReadable={isEasing ? to : end}
      step={isLine ? (to - from) / 96 : data.buckets.length ? data.buckets[0]!.to - data.buckets[0]!.from : DAY}
      markAt={time => {
        const bucket = bucketAt(time);
        return bucket ? (bucket.from + bucket.to) / 2 : time;
      }}
      describe={time =>
        !isLine && !bucketAt(time)
          ? `${heading(time)}: no data yet`
          : `${heading(time)}: ${CONTRACTS.map(c => `${REQUEST_CONTRACTS[c].label} ${formatRequestFee(excessOf(c, time))}`).join(', ')}`
      }
      tooltip={time => (
        <>
          <p className="font-semibold text-foreground">{heading(time)}</p>
          {!isLine && !bucketAt(time) && <p>No data yet</p>}
          <dl className={clsx(!isLine && !bucketAt(time) && 'hidden')}>
            {CONTRACTS.map(contract => {
              const excess = excessOf(contract, time);
              const expensive = bucketAt(time)?.expensive[contract];
              return (
                <div key={contract} className="flex flex-wrap items-center gap-x-1.5">
                  <ContractMark contract={contract} />
                  <dt>{REQUEST_CONTRACTS[contract].label}</dt>
                  <dd
                    className={clsx(
                      'ml-auto font-semibold',
                      excess > NORMAL_EXCESS ? 'text-danger' : 'text-foreground'
                    )}
                  >
                    {formatRequestFee(excess)}
                  </dd>
                  {!!expensive && <dd className="w-full text-right">Expensive for {formatWait(expensive)}</dd>}
                </div>
              );
            })}
          </dl>
        </>
      )}
    >
      {({ x, bottom, isPhone }) => {
        const peakLabelWidth = peakLabel.length * CHARACTER_WIDTH;
        const isPeakLabelLeft = x(peak.from) - peakLabelWidth > inset;
        const peakLabelStart = isPeakLabelLeft ? x(peak.from) - peakLabelWidth : x(peak.to) + 8;
        const isUnderCeiling = peakLabelStart < inset + CEILING_LABEL_WIDTH;
        const y = (excess: number): number => bottom - (Math.min(excess, top) / top) * (bottom - TOP);
        return (
          <>
            <rect width={width} height={y(NORMAL_EXCESS)} className="fill-foreground-5" />
            {hasCeiling && (
              <line x2={width} y1={y(IMPOSSIBLE_EXCESS)} y2={y(IMPOSSIBLE_EXCESS)} className="stroke-foreground-12" />
            )}
            <line
              x2={width}
              y1={y(NORMAL_EXCESS)}
              y2={y(NORMAL_EXCESS)}
              strokeDasharray="2 3"
              className="stroke-foreground-60"
            />
            <line x2={width} y1={bottom} y2={bottom} className="stroke-border" />
            {historyEnd !== undefined && (
              <Stripes x={x(historyEnd)} y={0} width={x(end) - x(historyEnd)} height={bottom} />
            )}

            {isLine ? (
              <FeeLines lines={data.lines} x={x} y={y} from={from} strokeWidth={isDay || !isPhone ? 2 : 1.5} />
            ) : (
              data.buckets.flatMap(({ from: start, to: until, excess }) => {
                const room = x(until) - x(start);
                const barWidth = Math.max(1.4, room - (room > 5 ? 1 : 0.4));
                const isBoth = CONTRACTS.every(contract => excess[contract] > NORMAL_EXCESS);
                return [...CONTRACTS]
                  .sort((a, b) => excess[b] - excess[a])
                  .filter(contract => excess[contract] > 0)
                  .map(contract => (
                    <rect
                      key={`${start}-${contract}`}
                      x={x(start) + (isBoth && contract === 'consolidation' ? barWidth / 2 : 0)}
                      y={y(excess[contract])}
                      width={isBoth ? barWidth / 2 : barWidth}
                      height={bottom - y(excess[contract])}
                      fill="currentColor"
                      fillOpacity={excess[contract] > NORMAL_EXCESS ? 1 : 0.45}
                      className={CONTRACT_CLASSES[contract]}
                    />
                  ));
              })
            )}

            {isLine &&
              queues &&
              CONTRACTS.map(contract => {
                const { excess } = queues[contract];
                const normal = normalAt[contract];
                return (
                  <g key={contract} className={CONTRACT_CLASSES[contract]}>
                    {normal !== null && (
                      <>
                        <line
                          x1={x(end)}
                          y1={y(excess)}
                          x2={x(normal)}
                          y2={y(NORMAL_EXCESS)}
                          stroke="currentColor"
                          strokeWidth={2}
                          strokeDasharray="1 5"
                          strokeLinecap="round"
                        />
                        <circle cx={x(normal)} cy={y(NORMAL_EXCESS)} r={3} fill="currentColor" />
                      </>
                    )}
                    <circle
                      cx={x(end)}
                      cy={y(excess)}
                      r={4}
                      fill="currentColor"
                      strokeWidth={2}
                      className="stroke-surface"
                    />
                  </g>
                );
              })}

            <g paintOrder="stroke" strokeWidth={3} strokeLinejoin="round" className="fill-foreground-70 stroke-surface">
              {hasCeiling && (
                <text x={inset} y={16}>
                  More ETH than exists
                </text>
              )}
              <text x={inset} y={hasCeiling ? y(IMPOSSIBLE_EXCESS) + 15 : 16}>
                Expensive, over 0.001 ETH
              </text>
              {isDay && (
                <text x={inset} y={y(NORMAL_EXCESS) + 15}>
                  Normal
                </text>
              )}
              {isImpossible && (
                <text
                  x={isPeakLabelLeft ? x(peak.from) - 6 : x(peak.to) + 8}
                  y={isUnderCeiling ? 31 : y(peak.excess) + 5}
                  textAnchor={isPeakLabelLeft ? 'end' : 'start'}
                  className="fill-foreground font-semibold"
                >
                  {peakLabel}
                </text>
              )}
              {isDay && <NormalTimes times={normalAt} x={x} top={y(NORMAL_EXCESS)} right={width - inset} />}
            </g>
          </>
        );
      }}
    </TimeGraph>
  );
}

/** A contract's colour in the graph */
export function ContractMark({ contract }: { contract: RequestContract }): JSX.Element {
  return (
    <span aria-hidden className={clsx('h-0.75 w-3 shrink-0 rounded-full bg-current', CONTRACT_CLASSES[contract])} />
  );
}

function FeeLines({
  lines,
  x,
  y,
  from,
  strokeWidth,
}: {
  lines: PerContract<FeeLine>;
  x: (time: number) => number;
  y: (excess: number) => number;
  from: number;
  strokeWidth: number;
}): JSX.Element {
  return (
    <>
      {CONTRACTS.map(contract => {
        const line = lines[contract];
        const points = line.map(([time, excess]) => `${x(time).toFixed(1)} ${y(excess).toFixed(1)}`).join('L');
        const start = x(line[0]?.[0] ?? from);
        const end = x(line.at(-1)?.[0] ?? from);
        return (
          <g key={contract} className={CONTRACT_CLASSES[contract]}>
            <path d={`M${start} ${y(0)}L${points}L${end} ${y(0)}Z`} fill="currentColor" fillOpacity={0.1} />
            <path d={`M${points}`} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinejoin="round" />
          </g>
        );
      })}
    </>
  );
}

/** When each fee is back to normal, under the line it gets there on. The later one drops a row if they would touch */
function NormalTimes({
  times,
  x,
  top,
  right,
}: {
  times: PerContract<number | null>;
  x: (time: number) => number;
  top: number;
  right: number;
}): JSX.Element {
  const shown = CONTRACTS.flatMap(contract => {
    const time = times[contract];
    return time === null ? [] : [{ contract, time }];
  }).sort((a, b) => a.time - b.time);
  return (
    <>
      {shown.map(({ contract, time }, i) => {
        const left = x(time);
        const isClose = i > 0 && left - x(shown[i - 1]!.time) < 42;
        return (
          <text
            key={contract}
            x={Math.min(left, right)}
            y={top + (isClose ? 31 : 17)}
            textAnchor={left > right - 24 ? 'end' : 'middle'}
            className="fill-foreground font-semibold"
          >
            {formatClock(time)}
          </text>
        );
      })}
    </>
  );
}

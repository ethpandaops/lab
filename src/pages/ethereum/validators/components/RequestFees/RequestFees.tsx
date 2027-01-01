import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';

import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PanelNote } from '@/components/Overlays/PanelNote';
import { useNow } from '@/hooks/useNow';
import { useGraphSize } from '@/pages/ethereum/validators/hooks/useGraphSize';
import {
  useRequestFeeBuckets,
  useRequestFeeLines,
  useRequestFees,
} from '@/pages/ethereum/validators/hooks/useRequestFees';
import {
  CONTRACTS,
  expensiveSeconds,
  expensiveSince,
  formatRequestFee,
  formatWait,
  joinBuckets,
  lineFrom,
  NORMAL_EXCESS,
  normalFeeAt,
  perContract,
  REQUEST_CONTRACTS,
  withNow,
  type FeeBucket,
  type FeeLine,
  type RequestContract,
  type RequestQueue,
} from '@/pages/ethereum/validators/utils/request-fees';
import { DAY, formatClock, formatDate, HOUR } from '@/pages/ethereum/validators/utils/time-axis';
import { formatTimestamp } from '@/utils/time';

import { ContractMark, FeeGraph } from './FeeGraph';
import type { RequestFeesProps } from './RequestFees.types';

/** Data normally trails the chain by under a minute */
const STALE_SECONDS = 300;
/** The hourly and daily tables are written every 5 minutes, and the daily one from the last hourly one */
const HISTORY_STALE_SECONDS = 1800;
/** Hours or days one column can cover, and the narrowest it can be */
const HOUR_STEPS = [1, 2, 3, 4, 6, 12, 24];
const DAY_STEPS = [1, 2, 3, 4, 7, 14, 28];
const MIN_COLUMN = 2;

function FeesNote(): JSX.Element {
  return (
    <PanelNote
      about="the request fee"
      steps={[
        {
          key: 'count',
          text: 'Count the requests in every block, up to the newest one we have seen. Exits include partial withdrawals.',
        },
        {
          key: 'fee',
          text: 'Each contract aims for a few per block: 2 exits, 1 consolidation. Every 39 above that make the fee about 10 times higher.',
        },
        {
          key: 'scale',
          text: 'So each step up the graph is a multiple, and quiet blocks bring it down in a straight line. From 30 days on, each column is the highest fee in it.',
        },
        {
          key: 'waiting',
          text: 'Waiting: sent, but not yet passed to the beacon chain, which takes up to 16 exits and 2 consolidations per block.',
        },
        {
          key: 'normal',
          text: 'Normal is below 0.001 ETH. The way back assumes nobody sends more and no block is missed.',
        },
      ]}
      doubts={[
        {
          question: 'Can I still exit?',
          answer: "Yes, with the validator's own key. An exit signed with it doesn't pay this fee.",
        },
      ]}
    />
  );
}

/** How long ago the newest block was */
function Age({ time }: { time: number }): JSX.Element {
  const age = Math.max(0, Math.floor(useNow() / 1000) - time);
  const isStale = age > STALE_SECONDS;
  return (
    <span className={clsx('ml-1 text-xs whitespace-nowrap', isStale ? 'text-danger' : 'text-foreground-70')}>
      {isStale ? `${formatWait(age)} old` : age < 60 ? `${age}s ago` : `${formatWait(age)} ago`}
    </span>
  );
}

/** One contract's numbers, or dashes once they are too old to say anything about now */
function FeeNow({
  contract,
  queue,
  now,
}: {
  contract: RequestContract;
  queue?: RequestQueue;
  now: number;
}): JSX.Element {
  const normalAt = queue ? normalFeeAt(contract, queue) : null;
  const fee = queue ? formatRequestFee(queue.excess) : '—';
  return (
    <div className="min-w-0 px-4 pt-2.5 pb-2 tabular-nums sm:px-5">
      <dt className="flex items-center gap-1.5 text-xs/5 whitespace-nowrap text-foreground-70">
        <ContractMark contract={contract} />
        {REQUEST_CONTRACTS[contract].label} now
      </dt>
      <dd
        className={clsx(
          'font-semibold sm:text-xl/7',
          fee.length > 12 ? 'text-sm/7' : 'text-xl/7 whitespace-nowrap',
          normalAt === null ? 'text-foreground' : 'text-danger'
        )}
      >
        {fee}
      </dd>
      {queue && (
        <dd className="flex flex-wrap gap-x-2.5 text-xs/5 text-foreground-70">
          {normalAt === null ? (
            <span>Normal</span>
          ) : (
            <time dateTime={new Date(normalAt * 1000).toISOString()} title={formatTimestamp(normalAt)}>
              Normal in ~{formatWait(normalAt - now)}
            </time>
          )}
          <span>{queue.waiting.toLocaleString('en-US')} waiting</span>
        </dd>
      )}
    </div>
  );
}

/** How often and how long a contract's fee was over 0.001 ETH in the range */
function Expensive({
  contract,
  line,
  buckets,
  from,
  to,
  days,
  since,
  historyEnd,
  isCurrent,
}: {
  contract: RequestContract;
  line?: FeeLine;
  buckets?: FeeBucket[];
  from: number;
  to: number;
  /** Days in the range, 1 for the last 24 hours */
  days: number | null;
  /** The first day there is, when the range goes back further */
  since?: string;
  /** When the history ends, in unix seconds, if it is out of date */
  historyEnd?: number;
  /** Whether the line ends now, so its last stretch can still be going on */
  isCurrent: boolean;
}): JSX.Element {
  const start = line && isCurrent ? expensiveSince(line) : null;
  const until =
    historyEnd === undefined ? undefined : `up to ${formatDate(historyEnd, true)}, ${formatClock(historyEnd)}`;
  const within = until
    ? until
    : since
      ? `since ${since}`
      : days === 1
        ? 'in 24 hours'
        : days === 365
          ? 'in a year'
          : `in ${days} days`;
  let main: ReactNode = 'Never expensive';
  let detail = within;
  if (days === 1 && line) {
    const seconds = expensiveSeconds(line, from, to);
    if (start !== null) {
      main = (
        <>
          Expensive since <b className="font-semibold text-foreground">{formatClock(start)}</b>
        </>
      );
      detail = seconds < 120 ? 'just now' : `${formatWait(seconds)} ${within}`;
    } else if (seconds > 0) {
      main = (
        <>
          Expensive for <b className="font-semibold text-foreground">{formatWait(seconds)}</b>
        </>
      );
    }
  } else {
    const spent = new Map<number, number>();
    if (line) {
      for (let day = from; day < to; day += DAY) {
        const seconds = expensiveSeconds(line, day, day + DAY);
        const isNow = to <= day + DAY && start !== null;
        if (seconds > 0 || isNow) spent.set(day, seconds);
      }
    }
    for (const bucket of buckets ?? []) {
      if (bucket.excess[contract] <= NORMAL_EXCESS && !bucket.expensive[contract]) continue;
      const day = Math.floor(bucket.from / DAY) * DAY;
      spent.set(day, (spent.get(day) ?? 0) + bucket.expensive[contract]);
    }
    if (spent.size > 0) {
      main = (
        <>
          Expensive on{' '}
          <b className="font-semibold text-foreground">
            {spent.size} {spent.size === 1 ? 'day' : 'days'}
          </b>
        </>
      );
      detail = `${formatWait([...spent.values()].reduce((a, b) => a + b, 0))} in all${until ? `, ${until}` : ''}`;
    }
  }
  return (
    <div className="px-4 py-2 sm:flex sm:gap-2 sm:px-5">
      <div className="flex items-center gap-1.5">
        <ContractMark contract={contract} />
        <span>{main}</span>
      </div>
      <div>{detail}</div>
    </div>
  );
}

/**
 * The fee to send an exit or a consolidation from the execution layer: right now, with how many requests wait and when
 * it is back to normal, and over the page's range. Shows nothing on a network without the data.
 */
export function RequestFees({ days }: RequestFeesProps): JSX.Element | null {
  const { queues, isAvailable, hasFailed } = useRequestFees();
  const now = Math.floor(useNow(15_000) / 1000);
  const today = Math.floor(now / DAY) * DAY;
  const isLine = days !== null && days <= 7;
  const grain = days === 30 ? 'hour' : 'day';
  const calendarFrom = days === null ? null : today - (days - 1) * DAY;

  const lines = useRequestFeeLines(days ?? 0, queues, isLine);
  const history = useRequestFeeBuckets(grain, calendarFrom, isAvailable && !isLine);

  const [panelRef, size] = useGraphSize();

  if (!isAvailable) return null;

  const end = queues && Math.min(...CONTRACTS.map(contract => queues[contract].time));
  const isStale = end !== undefined && now - end > STALE_SECONDS;
  const current = isStale ? undefined : queues;

  const buckets = history.buckets && queues && withNow(history.buckets, grain === 'hour' ? HOUR : DAY, queues);
  // Behind a history that stopped, what the contracts hold now says nothing about the time between
  const historyEnd =
    history.updatedAt !== undefined && now - history.updatedAt > HISTORY_STALE_SECONDS ? history.updatedAt : undefined;
  const firstBucket = buckets?.[0]?.from;
  const isShort = !isLine && firstBucket !== undefined && (calendarFrom === null || firstBucket > calendarFrom);
  const axisEnd = end === undefined ? now : isStale ? now : end;
  const from = days === 1 ? axisEnd - DAY : isShort ? firstBucket : (calendarFrom ?? today);
  const normalAt = current
    ? Math.max(0, ...CONTRACTS.map(contract => normalFeeAt(contract, current[contract]) ?? 0))
    : 0;
  const wayBack = isLine && normalAt ? axisEnd + (normalAt - axisEnd) * 1.12 + 900 : 0;
  const to = Math.max(wayBack, days === 1 ? axisEnd : today + DAY);

  const steps = grain === 'hour' ? HOUR_STEPS : DAY_STEPS;
  const unit = grain === 'hour' ? HOUR : DAY;
  const step = steps.find(count => size.width / ((to - from) / unit / count) >= MIN_COLUMN) ?? steps.at(-1)!;
  const shownLines = lines.lines && perContract(contract => lineFrom(lines.lines![contract], from));
  const data = isLine
    ? shownLines && { lines: shownLines }
    : buckets?.length
      ? { buckets: joinBuckets(buckets, step * unit, to) }
      : undefined;
  const unitName = grain === 'hour' ? 'hour' : 'day';
  const since = isShort
    ? new Date(from * 1000).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
        ...(days !== null && { day: 'numeric' }),
        timeZone: 'UTC',
      })
    : undefined;

  return (
    <section
      ref={panelRef}
      aria-label="Request fees"
      className="divide-y divide-border rounded-sm bg-surface outline -outline-offset-1 outline-border"
    >
      <div className="flex items-center gap-1.5 px-4 py-1.5 sm:px-5">
        <h2 className="text-sm/6 font-semibold whitespace-nowrap text-foreground">Request fees</h2>
        <FeesNote />
        {end !== undefined && <Age time={end} />}
        {!isLine && data && (
          <span className="ml-auto text-right text-xs text-foreground-70">
            Highest per {step === 1 ? unitName : step === 7 && grain === 'day' ? 'week' : `${step} ${unitName}s`}
          </span>
        )}
      </div>
      {queues ? (
        <>
          <dl className="grid grid-cols-2 divide-x divide-border">
            {CONTRACTS.map(contract => (
              <FeeNow key={contract} contract={contract} queue={current?.[contract]} now={now} />
            ))}
          </dl>
          {data && size.width > 0 && end !== undefined ? (
            <FeeGraph
              key={days}
              from={from}
              to={to}
              end={end}
              isDay={days === 1}
              {...size}
              data={data}
              historyEnd={isLine ? undefined : historyEnd}
              queues={current}
            />
          ) : (isLine ? lines : history).hasFailed ? (
            <p className="px-4 py-1.5 text-sm/6 text-foreground-70 sm:px-5">Could not load the graph. Trying again.</p>
          ) : (
            <div className="p-4 sm:px-5">
              <LoadingContainer className="h-48 w-full" />
            </div>
          )}
          {data && (
            <div className="grid grid-cols-2 divide-x divide-border text-xs/5 text-foreground-70 tabular-nums">
              {CONTRACTS.map(contract => (
                <Expensive
                  key={contract}
                  contract={contract}
                  line={shownLines?.[contract]}
                  buckets={isLine ? undefined : historyEnd === undefined ? buckets : history.buckets}
                  historyEnd={isLine ? undefined : historyEnd}
                  isCurrent={!isStale}
                  from={from}
                  to={isLine && days === 1 ? axisEnd : today + DAY}
                  days={days}
                  since={since}
                />
              ))}
            </div>
          )}
        </>
      ) : hasFailed ? (
        <p className="px-4 py-1.5 text-sm/6 text-foreground-70 sm:px-5">Could not load the fees. Trying again.</p>
      ) : (
        <div className="flex flex-col gap-3 px-4 py-3 sm:px-5">
          <LoadingContainer className="h-14 w-full" />
          <LoadingContainer className="h-46 w-full" />
        </div>
      )}
    </section>
  );
}

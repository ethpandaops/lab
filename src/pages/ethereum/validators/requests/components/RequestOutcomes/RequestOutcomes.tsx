import { useId, useState, type JSX } from 'react';
import clsx from 'clsx';

import { PanelNote } from '@/components/Overlays/PanelNote';
import { REQUEST_TYPE_CLASSES, REQUEST_TYPE_LABELS } from '@/pages/ethereum/validators/requests/constants';
import {
  reasonsByCount,
  rejectionReasonLabel,
  REQUEST_TYPES,
  sumOutcomes,
  type RequestType,
} from '@/pages/ethereum/validators/utils/execution-requests';
import { DAY, formatClock } from '@/pages/ethereum/validators/utils/time-axis';

import { OutcomeGraph } from './OutcomeGraph';
import type { RequestOutcomesProps } from './RequestOutcomes.types';

/** Large, and with a junk lane when either has junk. The others get one only for their own */
const MAIN_TYPES: readonly RequestType[] = ['exit_request', 'consolidation'];

function OutcomesNote(): JSX.Element {
  return (
    <PanelNote
      about="the split"
      steps={[
        { key: 'applied', text: 'Took effect: the beacon chain did it.' },
        {
          key: 'failed',
          text: 'Failed: the chain checked it and refused it. The number opens the reasons.',
        },
        {
          key: 'junk',
          text: 'Junk: no validator has the key it named. It still takes a place in the line and pushes the fee up.',
        },
        {
          key: 'decided',
          text: "Each request counts when the chain decides it, which we know about 3 hours later. Striped time isn't decided yet.",
        },
      ]}
      doubts={[
        {
          question: 'Where are the ones still waiting?',
          answer: 'In the fee panel above. Nobody knows yet if they will work.',
        },
      ]}
    />
  );
}

function Count({
  count,
  name,
  className,
  isUnderlined = false,
}: {
  count: number;
  name: string;
  className: string;
  isUnderlined?: boolean;
}): JSX.Element {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden className={clsx('size-2 bg-current', className)} />
      <span className={clsx(isUnderlined && 'underline decoration-foreground-60 decoration-dotted underline-offset-4')}>
        <b className="font-semibold text-foreground">{count.toLocaleString('en-US')}</b> {name}
      </span>
    </span>
  );
}

/** One request type: how many took effect, failed or were junk in the range, over its graph */
function TypeOutcomes({
  type,
  hasJunkLane,
  ...props
}: RequestOutcomesProps & { type: RequestType; hasJunkLane: boolean }): JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  const reasonsId = useId();
  const isMain = MAIN_TYPES.includes(type);
  const buckets = props.buckets[type];
  const total = sumOutcomes(buckets);
  return (
    <div className={clsx('flex min-w-0 flex-col bg-surface pt-2.5 pb-1', isMain ? 'xl:col-span-3' : 'xl:col-span-2')}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 pb-1 sm:px-5">
        <h3 className="text-sm/5 font-semibold text-foreground">{REQUEST_TYPE_LABELS[type]}</h3>
        <div className="flex flex-wrap gap-x-3 text-xs/5 text-foreground-70 tabular-nums">
          <Count count={total.applied} name="took effect" className={REQUEST_TYPE_CLASSES[type]} />
          {total.failed > 0 && (
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={isOpen ? reasonsId : undefined}
              onClick={() => setIsOpen(!isOpen)}
              className="relative cursor-pointer rounded-xs before:absolute before:-inset-x-1 before:-inset-y-3 hover:text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground"
            >
              <Count count={total.failed} name="failed" className="text-danger" isUnderlined />
            </button>
          )}
          {total.junk > 0 && <Count count={total.junk} name="junk" className="text-foreground-60" />}
          {total.unknown > 0 && <Count count={total.unknown} name="unclear" className="text-muted" />}
        </div>
      </div>
      {isOpen && total.failed > 0 && (
        <dl
          id={reasonsId}
          className="mx-4 mt-1 mb-2 rounded-xs bg-foreground-5 px-2.5 py-2 text-xs/5 text-foreground-70 tabular-nums sm:mx-5"
        >
          {reasonsByCount(total.reasons).map(([reason, count]) => (
            <div key={reason} className="flex flex-row-reverse justify-end gap-2">
              <dt>{rejectionReasonLabel(reason)}</dt>
              <dd className="w-10 shrink-0 text-right font-semibold text-foreground">
                {count.toLocaleString('en-US')}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <OutcomeGraph
        {...props}
        type={type}
        buckets={buckets}
        isMain={isMain}
        hasJunkLane={(isMain && hasJunkLane) || total.junk > 0}
      />
    </div>
  );
}

/**
 * What became of the requests sent from the execution layer, a graph per type: how many took effect, failed, or were
 * junk that named no validator.
 */
export function RequestOutcomes(props: RequestOutcomesProps): JSX.Element {
  const { buckets, decidedUntil, from, to, now } = props;
  const hasJunkLane = MAIN_TYPES.some(type => buckets[type].some(bucket => bucket.junk > 0));
  const dataEnd = buckets.exit_request.at(-1)?.to ?? from;
  const isDay = to - from <= 2 * DAY;
  return (
    <section
      aria-label="What happened to requests"
      className="rounded-sm bg-surface outline -outline-offset-1 outline-border"
    >
      <div className="flex items-center gap-1.5 px-4 py-1.5 sm:px-5">
        <h2 className="text-sm/6 font-semibold text-foreground">What happened to requests</h2>
        <OutcomesNote />
        {isDay && dataEnd < now && (
          <span className="ml-auto text-xs whitespace-nowrap text-foreground-70">
            Up to {formatClock(Math.min(dataEnd, decidedUntil))}
          </span>
        )}
      </div>
      <div className="grid gap-px border-t border-border bg-border xl:grid-cols-6">
        {REQUEST_TYPES.map(type => (
          <TypeOutcomes key={type} {...props} type={type} hasJunkLane={hasJunkLane} />
        ))}
      </div>
    </section>
  );
}

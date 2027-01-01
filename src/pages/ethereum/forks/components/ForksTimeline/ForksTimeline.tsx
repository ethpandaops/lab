import type { JSX } from 'react';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { Epoch } from '@/components/Ethereum/Epoch';
import { Card } from '@/components/Layout/Card';
import { ChangeIcon, ChangeName, ChangeText } from '@/pages/ethereum/forks/components/ChangeName';
import { ForkStatusBadge } from '@/pages/ethereum/forks/components/ForkShared';
import { ForkStrip } from '@/pages/ethereum/forks/components/ForkStrip';
import { formatLiveFor, type NetworkChange } from '@/pages/ethereum/forks/utils/fork-timeline';

const LABEL_CLASS_NAME = 'text-xs/5 text-foreground-70 lg:sr-only';

/** One change, with its values in columns beside it, or under it on a narrow screen */
function ChangeRow({ change }: { change: NetworkChange }): JSX.Element {
  const { epoch, at, description, standing, liveFor } = change;
  return (
    <li className="group relative grid gap-x-6 gap-y-2 py-3 last:pb-0 lg:grid-cols-12 lg:items-center">
      <div
        aria-hidden
        className="absolute inset-y-0 left-5 w-px bg-border group-first:top-3 group-last:bottom-auto group-last:h-3"
      />
      <div className="relative flex items-start gap-4 lg:col-span-7">
        <ChangeIcon change={change} size="md" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm/6">
            <ChangeName change={change} />
            {standing === 'live' && <ForkStatusBadge isActive isCurrent={false} label="Live" />}
          </div>
          {description && <ChangeText text={description} />}
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-3 gap-y-2 pl-14 text-sm/5 text-foreground tabular-nums sm:grid sm:grid-cols-3 sm:gap-x-4 lg:col-span-5 lg:gap-x-6 lg:pl-0">
        <div className="w-22 sm:w-auto">
          <dt className={LABEL_CLASS_NAME}>Date</dt>
          <dd>{at !== undefined && <Timestamp timestamp={at} format="date" />}</dd>
        </div>
        <div className="w-13 sm:w-auto">
          <dt className={LABEL_CLASS_NAME}>Epoch</dt>
          <dd>{epoch !== undefined && <Epoch epoch={epoch} />}</dd>
        </div>
        <div>
          <dt className={LABEL_CLASS_NAME}>Live for</dt>
          <dd>{liveFor > 0 ? formatLiveFor(liveFor) : '-'}</dd>
        </div>
      </dl>
    </li>
  );
}

/**
 * The forks, blob limits and required client releases so far, newest first, under a strip of how long each fork was live.
 */
export function ForksTimeline({
  changes,
}: {
  /** Oldest first, without those still to come */
  changes: NetworkChange[];
}): JSX.Element {
  return (
    <Card header={<h2 className="text-sm/6 font-semibold text-foreground">Fork timeline</h2>}>
      <div className="flex flex-col gap-5">
        <ForkStrip changes={changes.filter(change => change.kind === 'fork')} />
        <div>
          <div
            aria-hidden
            className="grid grid-cols-12 gap-x-6 border-b border-border pb-2 text-xs/5 text-foreground-70 max-lg:hidden"
          >
            <div className="col-span-7" />
            <div className="col-span-5 grid grid-cols-3 gap-x-6">
              <span>Date</span>
              <span>Epoch</span>
              <span>Live for</span>
            </div>
          </div>
          <ol>
            {[...changes].reverse().map(change => (
              <ChangeRow key={change.id} change={change} />
            ))}
          </ol>
        </div>
      </div>
    </Card>
  );
}

import type { JSX } from 'react';
import { ChevronRightIcon } from '@heroicons/react/16/solid';
import { Link } from '@tanstack/react-router';
import clsx from 'clsx';

import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { PanelNote } from '@/components/Overlays/PanelNote';
import { useNow } from '@/hooks/useNow';
import { useRequestFees } from '@/pages/ethereum/validators/hooks/useRequestFees';
import {
  formatRequestFee,
  formatWait,
  normalFeeAt,
  REQUEST_CONTRACTS,
  type RequestContract,
  type RequestQueue,
} from '@/pages/ethereum/validators/utils/request-fees';
import { formatTimestamp } from '@/utils/time';

import type { RequestFeesProps } from './RequestFees.types';

const CONTRACTS = Object.keys(REQUEST_CONTRACTS) as RequestContract[];
/** Data normally trails the chain by under a minute */
const STALE_SECONDS = 300;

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
          text: 'Each contract aims for a few per block: 2 exits, 1 consolidation. Every 39 above that make the fee about 10 times higher, and quieter blocks bring it back down.',
        },
        {
          key: 'waiting',
          text: 'Waiting: sent, but not yet passed to the beacon chain, which takes up to 16 exits and 2 consolidations per block.',
        },
        {
          key: 'normal',
          text: 'Normal is below 0.001 ETH. The time to get there assumes nobody sends more and no block is missed.',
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

/** One contract's numbers, or dashes once they are too old to say anything about now */
function FeeRow({
  contract,
  queue,
  now,
}: {
  contract: RequestContract;
  queue?: RequestQueue;
  now: number;
}): JSX.Element {
  const normalAt = queue ? normalFeeAt(contract, queue) : null;
  return (
    <li className="grid grid-cols-2 gap-x-4 px-4 py-1.5 text-sm/6 text-foreground-70 tabular-nums sm:grid-cols-4 sm:px-5">
      <span className="font-medium text-foreground">{REQUEST_CONTRACTS[contract].label}</span>
      <span
        className={clsx(
          'text-right sm:text-left',
          queue && 'font-semibold',
          queue && (normalAt === null ? 'text-foreground' : 'text-danger')
        )}
      >
        {queue ? formatRequestFee(queue.excess) : '—'}
      </span>
      <span>{queue ? `${queue.waiting.toLocaleString('en-US')} waiting` : '—'}</span>
      <span className="text-right">
        {!queue ? (
          '—'
        ) : normalAt === null ? (
          'Normal'
        ) : (
          <time dateTime={new Date(normalAt * 1000).toISOString()} title={formatTimestamp(normalAt)}>
            Normal in ~{formatWait(normalAt - now)}
          </time>
        )}
      </span>
    </li>
  );
}

/**
 * The fee to send an exit or a consolidation from the execution layer right now, how many requests wait in each
 * contract, and when the fee is back to normal. Shows nothing on a network without the data.
 */
export function RequestFees({ isLinked = false }: RequestFeesProps): JSX.Element | null {
  const { queues, isAvailable, hasFailed } = useRequestFees();
  const now = Math.floor(useNow() / 1000);

  if (!isAvailable) return null;

  const age = queues && Math.max(0, now - Math.min(...CONTRACTS.map(contract => queues[contract].time)));
  const isStale = age !== undefined && age > STALE_SECONDS;

  return (
    <section
      aria-label="Request fees now"
      className="divide-y divide-border rounded-sm bg-surface outline -outline-offset-1 outline-border"
    >
      <div className="flex items-center gap-1.5 px-4 py-1.5 sm:px-5">
        <h2 className="text-sm/6 font-semibold whitespace-nowrap text-foreground">Request fees now</h2>
        <FeesNote />
        {age !== undefined && (
          <span className={clsx('ml-1 text-xs whitespace-nowrap', isStale ? 'text-danger' : 'text-foreground-70')}>
            {isStale ? `${formatWait(age)} old` : age < 60 ? `${age}s ago` : `${formatWait(age)} ago`}
          </span>
        )}
        {isLinked && (
          <Link
            from="/ethereum/validators/"
            to="/ethereum/validators"
            search={prev => ({ ...prev, tab: 'requests' })}
            className="ml-auto flex items-center rounded-xs text-xs font-medium text-foreground-70 hover:text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-foreground"
          >
            Requests
            <ChevronRightIcon aria-hidden className="size-4" />
          </Link>
        )}
      </div>
      {queues ? (
        <ul className="divide-y divide-border">
          {CONTRACTS.map(contract => (
            <FeeRow key={contract} contract={contract} queue={isStale ? undefined : queues[contract]} now={now} />
          ))}
        </ul>
      ) : hasFailed ? (
        <p className="px-4 py-1.5 text-sm/6 text-foreground-70 sm:px-5">Could not load the fees. Trying again.</p>
      ) : (
        <div className="flex flex-col gap-3 px-4 py-3 sm:px-5">
          {CONTRACTS.map(contract => (
            <LoadingContainer key={contract} className="h-4 w-full" />
          ))}
        </div>
      )}
    </section>
  );
}

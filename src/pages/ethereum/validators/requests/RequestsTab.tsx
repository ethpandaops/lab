import { useMemo, type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { useTableBounds } from '@/hooks/useBounds';
import { useNow } from '@/hooks/useNow';
import { RequestFees } from '@/pages/ethereum/validators/components/RequestFees';
import {
  bucketOutcomes,
  coveredStarts,
  groupRejectedSenders,
} from '@/pages/ethereum/validators/utils/execution-requests';
import { DAY } from '@/pages/ethereum/validators/utils/time-axis';
import { completeUtcDays, toUtcDate } from '@/utils/time';

import { PendingConsolidationsCard } from './components/PendingConsolidationsCard';
import { RejectedSendersTable } from './components/RejectedSendersTable';
import { RequestOutcomes } from './components/RequestOutcomes';
import { RequestsSkeleton } from './components/RequestsSkeleton';
import { REQUESTS_WINDOW_DAYS, REQUESTS_WINDOW_OPTIONS, requestsWindowOf } from './constants';
import { useExecutionRequests } from './hooks/useExecutionRequests';

/**
 * Exits, consolidations, partial withdrawals, switches to compounding and deposits sent from the execution layer: what
 * sending the first two costs, what became of every type, the queue consolidations wait in, and who sent the requests
 * that didn't take effect.
 */
export function RequestsTab(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/validators/' });
  const search = useSearch({ from: '/ethereum/validators/' });

  // Each table has rows once CBT has processed an interval of it. A devnet can have the daily one and no hourly one
  const hourly = useTableBounds('fct_execution_request_outcome_hourly');
  const daily = useTableBounds('fct_execution_request_outcome_daily');
  const hasHours = !!hourly.data || !daily.data;
  const window = requestsWindowOf(search.t, hasHours);
  const days = REQUESTS_WINDOW_DAYS[window];
  const nowMs = useNow(60_000);
  const now = Math.floor(nowMs / 1000);
  const today = Math.floor(now / DAY) * DAY;

  const grain = days === 1 ? 'hour' : 'day';
  const bounds = days === 1 ? hourly : daily;
  // 24 hours back from now reach into a 25th one
  const starts = bounds.data ? coveredStarts(grain, days === 1 ? 25 : days, bounds.data, nowMs) : [];
  const requests = useExecutionRequests(grain, starts);
  const { rejected, transactions } = requests;
  // New rows send the table back to its first page, so they only change with the data
  const senders = useMemo(() => groupRejectedSenders(rejected, transactions), [rejected, transactions]);

  const error = bounds.error ? new Error('Could not load data coverage') : requests.error;
  const noData = !bounds.isPending && !error && !bounds.data;
  const isLate = !!bounds.data && (starts.length === 0 || (days === 1 && bounds.data.max <= now - DAY));
  const isLoading = bounds.isPending || requests.isLoading;
  const queueDays = days === 1 ? completeUtcDays(7, nowMs) : starts.filter(start => start < today).map(toUtcDate);

  return (
    <div>
      <p className="mb-4 max-w-3xl text-sm/6 text-muted">
        Deposits, withdrawals, exits and consolidations sent from the execution layer, and whether each took effect
      </p>
      <SegmentedControl
        options={REQUESTS_WINDOW_OPTIONS.filter(({ value }) => value !== '24h' || hasHours)}
        value={window}
        onChange={t => navigate({ search: prev => ({ ...prev, t }), replace: true, resetScroll: false })}
        ariaLabel="Time range"
        className="mb-4"
      />
      <div className="flex flex-col gap-4">
        <RequestFees days={days} />

        {error && <Alert variant="error" title="Could not load validator requests" description={error.message} />}
        {!error && noData && <Alert variant="info" title="No validator requests on this network yet" />}
        {!error && isLate && (
          <Alert
            variant="info"
            title={`No decided requests in ${days === 1 ? 'the last 24 hours' : 'this range'} yet`}
          />
        )}
        {!error && !noData && !isLate && isLoading && <RequestsSkeleton />}

        {!error && !isLate && !isLoading && bounds.data && (
          <>
            <RequestOutcomes
              key={window}
              buckets={bucketOutcomes(requests.counts, grain, starts)}
              decidedUntil={bounds.data.max}
              from={days === 1 ? now - DAY : starts[0]!}
              to={days === 1 ? now : today + DAY}
              now={now}
            />
            <PendingConsolidationsCard
              title={days === 1 ? 'Pending consolidations, last 7 days' : 'Pending consolidations'}
              days={queueDays}
            />
            {requests.rejectedError ? (
              <Alert
                variant="error"
                title="Could not load the senders of requests that didn't take effect"
                description={requests.rejectedError.message}
              />
            ) : (
              <RejectedSendersTable senders={senders} isLoading={requests.isLoadingRejected} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

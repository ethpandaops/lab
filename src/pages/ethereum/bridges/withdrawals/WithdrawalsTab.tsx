import type { JSX } from 'react';
import { useSearch } from '@tanstack/react-router';

import { fctBridgeWithdrawalDailyServiceList } from '@/api/sdk.gen';
import type { FctBridgeWithdrawalDaily } from '@/api/types.gen';
import { Alert } from '@/components/Feedback/Alert';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd, completeUtcDays } from '@/utils/time';
import {
  BRIDGE_CHAIN_IDS,
  BRIDGE_CHAINS,
  BRIDGE_GATES,
  BRIDGE_TABLES,
  DAY_SECONDS,
  ROLLUP_SOURCES,
  SUMMARY_DAYS,
  type BridgeChain,
} from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useDailyRows } from '@/pages/ethereum/bridges/hooks/useDailyRows';
import { useWithdrawals } from '@/pages/ethereum/bridges/hooks/useWithdrawals';
import { finalizationTimes, parseChains, writtenDays } from '@/pages/ethereum/bridges/utils/bridges';

import { ExceptionsTable } from './components/ExceptionsTable';
import { WithdrawalsChart } from './components/WithdrawalsChart';
import { WithdrawalsSkeleton } from './components/WithdrawalsSkeleton';
import { WithdrawalsTable } from './components/WithdrawalsTable';
import { useSettledClaims } from './hooks/useSettledClaims';
import { useUncheckedChains } from './hooks/useUncheckedChains';
import { isRejected, REJECTED_STATE, WAITING_STATES, waitingState } from './utils/withdrawals';

const TABLES = [BRIDGE_GATES.withdrawals, BRIDGE_GATES.opWithdrawals];

/** LayerZero moves tokens, not rollup withdrawals, so it isn't offered here */
const CHAINS: readonly BridgeChain[] = BRIDGE_CHAIN_IDS.filter(id => id !== 'layerzero');

/** The OP Stack chains, whose withdrawals are proven on Ethereum before they finalize */
const OP_CHAINS: readonly BridgeChain[] = ['base', 'op_mainnet', 'unichain'];

/**
 * Rollup withdrawals: each chain's completed withdrawals per day, how long OP Stack withdrawals take from proof to
 * finalized, open OP Stack withdrawals with no matching L2 message, and those waiting on their owner
 */
export function WithdrawalsTab(): JSX.Element {
  const picked = parseChains(useSearch({ from: '/ethereum/bridges' }).chain);
  const offered = picked?.filter(id => CHAINS.includes(id));
  const chains = offered?.length && offered.length < CHAINS.length ? offered : undefined;
  const nowMs = useNow(60_000);
  const { status, has, daysWhole } = useBridgeTables(TABLES);
  const ready = status === 'ready';

  const today = completeBucketEnd('day', nowMs);
  const start = today - SUMMARY_DAYS * DAY_SECONDS;
  const days = completeUtcDays(SUMMARY_DAYS, nowMs);
  const daily = useDailyRows<FctBridgeWithdrawalDaily>(
    fctBridgeWithdrawalDailyServiceList,
    BRIDGE_TABLES.withdrawals,
    days,
    {},
    ready && daysWhole(ROLLUP_SOURCES.withdrawals, nowMs)
  );
  const withdrawalsIndexing = ready && !daysWhole(ROLLUP_SOURCES.withdrawals, nowMs);
  const enabled = ready && has(BRIDGE_GATES.opWithdrawals);
  const finalized = useWithdrawals(
    { finalized_eq: true, finalized_date_time_gte: start, finalized_date_time_lt: today },
    enabled
  );
  const notSent = useWithdrawals(
    { finalized_eq: false, l2_sent_confirmed_false_eq: true, last_proven_date_time_lt: today + DAY_SECONDS },
    enabled
  );
  const open = { finalized_eq: false, l2_sent_confirmed_false_eq: false, last_proven_date_time_gte: start };
  const pastWindow = useWithdrawals({ ...open, open_past_window_eq: true }, enabled);
  const reproving = useWithdrawals({ ...open, needs_reproof_eq: true }, enabled);

  const unsentClaims = useSettledClaims(notSent.rows, enabled);
  const unchecked = useUncheckedChains(OP_CHAINS, today + DAY_SECONDS, enabled);

  const reads = [daily, finalized, notSent, unsentClaims, pastWindow, reproving, unchecked];
  const error = reads.find(read => read.error)?.error;
  const isLoading = status === 'loading' || reads.some(read => read.isLoading);
  const ofChain = <T extends { chain?: string }>(rows: T[]): T[] =>
    chains ? rows.filter(row => chains.includes(row.chain as BridgeChain)) : rows;
  const empty = !withdrawalsIndexing && reads.every(read => read.rows.length === 0);
  const waiting = [
    ...new Map(
      [...reproving.rows, ...pastWindow.rows].map(row => [`${row.chain}-${row.withdrawal_hash}`, row])
    ).values(),
  ]
    .filter(row => waitingState(row))
    .sort((a, b) => (a.last_proven_date_time ?? 0) - (b.last_proven_date_time ?? 0));
  const opStack = !chains || chains.some(id => OP_CHAINS.includes(id));
  const chartRows = ofChain(daily.rows);
  const unsent = ofChain(unsentClaims.rows);
  const rejected = unsent.filter(isRejected);
  const uncheckedNames = unchecked.rows.filter(id => !chains || chains.includes(id)).map(id => BRIDGE_CHAINS[id]);

  return (
    <>
      {(ready || status === 'loading') && (
        <div className="mb-6">
          <ChainFilter chains={CHAINS} disabled={isLoading} />
        </div>
      )}
      {status === 'missing' && <NoBridgeData reason="network" />}
      {(status === 'error' || error) && (
        <Alert variant="error" title="Could not load withdrawals" description={error?.message} />
      )}
      {!error && isLoading && <WithdrawalsSkeleton />}
      {!error && ready && !isLoading && empty && <NoBridgeData reason="rows" />}
      {!error && ready && !isLoading && !empty && (
        <div className="flex flex-col gap-4">
          {picked && !offered?.length && (
            <Alert
              variant="info"
              title={`${picked.map(id => BRIDGE_CHAINS[id]).join(' and ')} has no rollup withdrawals, so this tab shows every chain`}
            />
          )}
          {withdrawalsIndexing && (
            <Alert
              variant="info"
              title="Withdrawals per day are still being indexed"
              description="The chart fills in once every chain's withdrawals are indexed up to today."
            />
          )}
          {chartRows.length > 0 && (
            <WithdrawalsChart rows={chartRows} days={writtenDays(days, daily.rows)} chains={chains} />
          )}
          {opStack && <WithdrawalsTable rows={finalizationTimes(ofChain(finalized.rows), start, today)} />}
          {opStack && (
            <ExceptionsTable
              rows={unsent.filter(row => !isRejected(row))}
              resetKey={chains?.join()}
              title="Needs a look"
              subtitle={`Open claims with no matching message on the rollup${uncheckedNames.length ? `. Not all checked yet: ${new Intl.ListFormat('en').format(uncheckedNames)}` : ''}`}
              emptyMessage={
                uncheckedNames.length
                  ? 'None among the claims checked so far'
                  : 'No open claims without a matching message'
              }
            />
          )}
          {opStack && rejected.length > 0 && (
            <ExceptionsTable
              rows={rejected}
              resetKey={chains?.join()}
              title="Rejected claims"
              subtitle="Claims with no matching message on the rollup, which Ethereum's dispute games turned down"
              emptyMessage="No rejected claims"
              state={() => REJECTED_STATE}
              hideGame
            />
          )}
          {opStack && (
            <ExceptionsTable
              rows={ofChain(waiting)}
              resetKey={chains?.join()}
              title="Waiting on their owner"
              subtitle="Proven in the last 30 days and not yet paid out"
              emptyMessage="No withdrawals waiting on their owner"
              state={row => {
                const state = waitingState(row);
                return state && WAITING_STATES[state];
              }}
            />
          )}
          {!opStack && !withdrawalsIndexing && chartRows.length === 0 && (
            <Alert variant="info" title="No withdrawals from the picked chains in the last 30 days" />
          )}
        </div>
      )}
    </>
  );
}

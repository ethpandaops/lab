import type { JSX } from 'react';
import { useSearch } from '@tanstack/react-router';

import { fctBridgeWithdrawalDailyServiceList } from '@/api/sdk.gen';
import type { FctBridgeWithdrawalDaily } from '@/api/types.gen';
import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd, completeUtcDays } from '@/utils/time';
import {
  BRIDGE_CHAIN_IDS,
  BRIDGE_GATES,
  BRIDGE_TABLES,
  DAY_SECONDS,
  SUMMARY_DAYS,
  type BridgeChain,
} from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useDailyRows } from '@/pages/ethereum/bridges/hooks/useDailyRows';
import { useWithdrawals } from '@/pages/ethereum/bridges/hooks/useWithdrawals';
import { finalizationTimes, writtenDays } from '@/pages/ethereum/bridges/utils/bridges';

import { ExceptionsTable } from './components/ExceptionsTable';
import { WithdrawalsChart } from './components/WithdrawalsChart';
import { WithdrawalsSkeleton } from './components/WithdrawalsSkeleton';
import { WithdrawalsTable } from './components/WithdrawalsTable';
import { listedExceptions, NOT_SENT_LISTING, withdrawalExceptions } from './utils/withdrawals';

const TABLES = [BRIDGE_GATES.withdrawals, BRIDGE_GATES.opWithdrawals];

/** LayerZero moves tokens, not rollup withdrawals, so it isn't offered here */
const CHAINS: readonly BridgeChain[] = BRIDGE_CHAIN_IDS.filter(id => id !== 'layerzero');

/** The OP Stack chains, whose withdrawals are proven on Ethereum before they finalize */
const OP_CHAINS: readonly BridgeChain[] = ['base', 'op_mainnet', 'unichain'];

/**
 * Rollup withdrawals: each chain's finalized withdrawals per day, how long OP Stack withdrawals take from proof to
 * finalized, and open OP Stack withdrawals that need a look
 */
export function IndexPage(): JSX.Element {
  const { chain: selected } = useSearch({ from: '/ethereum/bridges' });
  const chain = selected && CHAINS.includes(selected) ? selected : undefined;
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';

  const today = completeBucketEnd('day', nowMs);
  const start = today - SUMMARY_DAYS * DAY_SECONDS;
  const days = completeUtcDays(SUMMARY_DAYS, nowMs);
  const daily = useDailyRows<FctBridgeWithdrawalDaily>(
    fctBridgeWithdrawalDailyServiceList,
    BRIDGE_TABLES.withdrawals,
    days,
    {},
    ready && has(BRIDGE_GATES.withdrawals)
  );
  const enabled = ready && has(BRIDGE_GATES.opWithdrawals);
  const finalized = useWithdrawals(
    { finalized_eq: true, finalized_date_time_gte: start, finalized_date_time_lt: today },
    enabled
  );
  const open = { finalized_eq: false, last_proven_date_time_gte: start };
  const notSent = useWithdrawals({ ...open, l2_sent_confirmed_false_eq: true }, enabled);
  const mismatched = useWithdrawals({ ...open, hash_matches_eq: false }, enabled);
  const reproving = useWithdrawals({ ...open, needs_reproof_eq: true }, enabled);
  const pastWindow = useWithdrawals({ ...open, open_past_window_eq: true }, enabled);

  const flaggedReads = [notSent, mismatched, reproving, pastWindow];
  const reads = [daily, finalized, ...flaggedReads];
  const error = reads.find(read => read.error)?.error;
  const isLoading = status === 'loading' || reads.some(read => read.isLoading);
  const ofChain = <T extends { chain?: string }>(rows: T[]): T[] =>
    chain ? rows.filter(row => row.chain === chain) : rows;
  const empty = reads.every(read => read.rows.length === 0);
  const flagged = [
    ...new Map(
      flaggedReads.flatMap(read => read.rows).map(row => [`${row.chain}-${row.withdrawal_hash}`, row])
    ).values(),
  ];
  const opStack = !chain || OP_CHAINS.includes(chain);
  const chartRows = chain ? daily.rows.filter(row => row.chain === chain) : daily.rows;
  const exceptions = listedExceptions(withdrawalExceptions(ofChain(flagged), start), NOT_SENT_LISTING);

  return (
    <Container>
      <Header
        title="Withdrawals"
        description="Rollup withdrawals to Ethereum: daily counts, time from proof to finalized, and open ones that need a look"
      />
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
          {chartRows.length > 0 && (
            <WithdrawalsChart rows={chartRows} days={writtenDays(days, daily.rows)} chain={chain} />
          )}
          {opStack && <WithdrawalsTable rows={finalizationTimes(ofChain(finalized.rows), start, today)} />}
          {opStack && (
            <ExceptionsTable
              rows={exceptions.rows}
              unlisted={NOT_SENT_LISTING === 'all' ? undefined : exceptions.unlisted}
            />
          )}
          {!opStack && chartRows.length === 0 && (
            <Alert variant="info" title="No withdrawals for this chain in the last 30 days" />
          )}
        </div>
      )}
    </Container>
  );
}

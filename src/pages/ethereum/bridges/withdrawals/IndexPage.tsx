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
import { hasProofStep, writtenDays } from '@/pages/ethereum/bridges/utils/bridges';

import { ExceptionsTable } from './components/ExceptionsTable';
import { WithdrawalsChart } from './components/WithdrawalsChart';
import { WithdrawalsSkeleton } from './components/WithdrawalsSkeleton';
import { WithdrawalsTable } from './components/WithdrawalsTable';
import { useRecentWithdrawals } from './hooks/useRecentWithdrawals';
import { chainWithdrawals, withdrawalExceptions } from './utils/withdrawals';

const TABLES = [BRIDGE_GATES.withdrawals, BRIDGE_GATES.opWithdrawals];

/** LayerZero moves tokens, not rollup withdrawals, so it isn't offered here */
const CHAINS: readonly BridgeChain[] = BRIDGE_CHAIN_IDS.filter(id => id !== 'layerzero');

/**
 * Bridge withdrawals: each chain's proven and finalized withdrawals over the last 30 days with its open ones and time from
 * proof to finalized, withdrawals per day, and open withdrawals that need a look.
 */
export function IndexPage(): JSX.Element {
  const { chain: selected } = useSearch({ from: '/ethereum/bridges' });
  const chain = selected && CHAINS.includes(selected) ? selected : undefined;
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';

  const days = completeUtcDays(SUMMARY_DAYS, nowMs);
  const today = completeBucketEnd('day', nowMs);
  const daily = useDailyRows<FctBridgeWithdrawalDaily>(
    fctBridgeWithdrawalDailyServiceList,
    BRIDGE_TABLES.withdrawals,
    days,
    {},
    ready && has(BRIDGE_GATES.withdrawals)
  );
  const recent = useRecentWithdrawals(
    today - SUMMARY_DAYS * DAY_SECONDS,
    today,
    ready && has(BRIDGE_GATES.opWithdrawals)
  );

  const error = daily.error ?? recent.error;
  const isLoading = status === 'loading' || daily.isLoading || recent.isLoading;
  const chains = chain ? [chain] : CHAINS;
  const empty = daily.rows.length === 0 && recent.rows.length === 0;
  const chainRows = chain ? daily.rows.filter(row => row.chain === chain) : daily.rows;
  const recentRows = chain ? recent.rows.filter(row => row.chain === chain) : recent.rows;
  const provesOnEthereum = !chain || hasProofStep(daily.rows, chain);

  return (
    <Container>
      <Header
        title="Withdrawals"
        description="Withdrawals from rollups to Ethereum, from proof to finalized, and open ones that need a look"
      />
      {(ready || status === 'loading') && (
        <div className="mb-6">
          <ChainFilter chains={CHAINS} disabled={isLoading} />
        </div>
      )}
      {status === 'missing' && <NoBridgeData reason="network" />}
      {status === 'error' && <Alert variant="error" title="Could not load withdrawals" />}
      {error && <Alert variant="error" title="Could not load withdrawals" description={error.message} />}
      {!error && isLoading && <WithdrawalsSkeleton />}
      {!error && ready && !isLoading && empty && <NoBridgeData reason="rows" />}
      {!error && ready && !isLoading && !empty && (
        <div className="flex flex-col gap-4">
          {daily.rows.length > 0 && <WithdrawalsTable rows={chainWithdrawals(chains, daily.rows, recent.rows)} />}
          {chainRows.length > 0 && (
            <WithdrawalsChart rows={daily.rows} days={writtenDays(days, daily.rows)} chain={chain} chains={chains} />
          )}
          {has(BRIDGE_GATES.opWithdrawals) && provesOnEthereum && (
            <ExceptionsTable rows={withdrawalExceptions(recentRows)} />
          )}
        </div>
      )}
    </Container>
  );
}

import type { JSX } from 'react';
import { useSearch } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useNow } from '@/hooks/useNow';
import { completeBucketEnd } from '@/utils/time';
import { BRIDGE_GATES, DAY_SECONDS, SUMMARY_DAYS, type BridgeChain } from '@/pages/ethereum/bridges/constants';
import { ChainFilter } from '@/pages/ethereum/bridges/components/ChainFilter';
import { NoBridgeData } from '@/pages/ethereum/bridges/components/NoBridgeData';
import { useBridgeTables } from '@/pages/ethereum/bridges/hooks/useBridgeTables';
import { useWithdrawals } from '@/pages/ethereum/bridges/hooks/useWithdrawals';
import { finalizationTimes } from '@/pages/ethereum/bridges/utils/bridges';

import { ExceptionsTable } from './components/ExceptionsTable';
import { WithdrawalsSkeleton } from './components/WithdrawalsSkeleton';
import { WithdrawalsTable } from './components/WithdrawalsTable';
import { listedExceptions, NOT_SENT_LISTING, withdrawalExceptions } from './utils/withdrawals';

const TABLES = [BRIDGE_GATES.opWithdrawals];

/** The OP Stack chains, whose withdrawals are proven on Ethereum before they finalize */
const CHAINS: readonly BridgeChain[] = ['base', 'op_mainnet', 'unichain'];

/** OP Stack withdrawals: how long they take from proof to finalized, and open ones that fail a check */
export function IndexPage(): JSX.Element {
  const { chain: selected } = useSearch({ from: '/ethereum/bridges' });
  const chain = selected && CHAINS.includes(selected) ? selected : undefined;
  const nowMs = useNow(60_000);
  const { status, has } = useBridgeTables(TABLES);
  const ready = status === 'ready';

  const today = completeBucketEnd('day', nowMs);
  const start = today - SUMMARY_DAYS * DAY_SECONDS;
  const enabled = ready && has(BRIDGE_GATES.opWithdrawals);
  const finalized = useWithdrawals(
    { finalized_eq: true, finalized_date_time_gte: start, finalized_date_time_lt: today },
    enabled
  );
  const open = { finalized_eq: false, last_proven_date_time_gte: start };
  const notSent = useWithdrawals({ ...open, l2_sent_confirmed_false_eq: true }, enabled);
  const mismatched = useWithdrawals({ ...open, hash_matches_eq: false }, enabled);

  const reads = [finalized, notSent, mismatched];
  const error = reads.find(read => read.error)?.error;
  const isLoading = status === 'loading' || reads.some(read => read.isLoading);
  const ofChain = <T extends { chain?: string }>(rows: T[]): T[] =>
    chain ? rows.filter(row => row.chain === chain) : rows;
  const empty = finalized.rows.length === 0 && notSent.rows.length === 0 && mismatched.rows.length === 0;
  const flagged = [
    ...new Map([...notSent.rows, ...mismatched.rows].map(row => [`${row.chain}-${row.withdrawal_hash}`, row])).values(),
  ];
  const exceptions = listedExceptions(withdrawalExceptions(ofChain(flagged), start), NOT_SENT_LISTING);

  return (
    <Container>
      <Header
        title="Withdrawals"
        description="Withdrawals from OP Stack rollups to Ethereum: how long they take from proof to finalized, and open ones that fail a check"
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
          <WithdrawalsTable rows={finalizationTimes(ofChain(finalized.rows), start, today)} />
          <ExceptionsTable
            rows={exceptions.rows}
            unlisted={NOT_SENT_LISTING === 'all' ? undefined : exceptions.unlisted}
          />
        </div>
      )}
    </Container>
  );
}

import type { JSX } from 'react';
import clsx from 'clsx';
import { Link } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { InfoBox } from '@/components/Feedback/InfoBox';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { useIsPageEnabled } from '@/hooks/useIsPageEnabled';
import { outcomeAt, usePayloadOutcomes } from '@/hooks/usePayloadOutcomes';
import { useGasProfilerBounds } from '@/pages/ethereum/execution/gas-profiler/hooks/useGasProfilerBounds';
import { EngineTimingsCard } from '@/pages/ethereum/slots/components/EngineTimingsCard';
import { SlotAccessListCard } from '@/pages/ethereum/slots/components/SlotAccessListCard';
import { SlotGasCard } from '@/pages/ethereum/slots/components/SlotGasCard';
import { SlotParallelismCard } from '@/pages/ethereum/slots/components/SlotParallelismCard';
import { SlotTransactionsCard } from '@/pages/ethereum/slots/components/SlotTransactionsCard';
import type { useSlotEngineTimings } from '@/pages/ethereum/slots/hooks/useSlotEngineTimings';
import type { Read, SlotExecution as SlotExecutionData } from '@/pages/ethereum/slots/hooks/useSlotExecution';

const LINK_CLASS = 'text-sm font-medium text-primary hover:underline';

/** A card's place while its read loads, or why it has nothing; null when there is nothing to say */
function readCard<T>(read: Read<T>, name: string, card: (value: T) => JSX.Element | null): JSX.Element | null {
  if (read.state === 'loading') return <LoadingContainer className="h-80 rounded-sm" />;
  if (read.state === 'error') {
    return <Alert variant="error" title={`Could not load the ${name}`} description={read.error.message} />;
  }
  return read.state === 'ready' && read.value ? card(read.value) : null;
}

export interface SlotExecutionProps {
  slot: number;
  isGloas: boolean;
  isMissedSlot: boolean;
  isOrphaned: boolean;
  execution: SlotExecutionData;
  timings: ReturnType<typeof useSlotEngineTimings>;
  hasBlobs: boolean;
}

/**
 * How the slot's execution block ran: how long each client took, how full it was and by which kind of gas, what its
 * access list holds, how far it could run in parallel, and the gas of each transaction. Before Glamsterdam blocks
 * have no gas split and no access list, so it shows gas used alone.
 */
export function SlotExecution({
  slot,
  isGloas,
  isMissedSlot,
  isOrphaned,
  execution,
  timings,
  hasBlobs,
}: SlotExecutionProps): JSX.Element {
  const { block, gas, accessList, transactions, day } = execution;
  const outcomes = usePayloadOutcomes(slot, 1, isGloas);
  const isEmpty = isGloas && !isOrphaned && outcomeAt(outcomes, slot) === 'Empty';
  const profilerEnabled = useIsPageEnabled('/ethereum/execution/gas-profiler');
  const profiler = useGasProfilerBounds().data;
  const found = block.state === 'ready' ? block.value : null;
  const number = found?.number;
  const isProfiled = profilerEnabled && !!profiler && !!number && number >= profiler.min && number <= profiler.max;

  if (isMissedSlot || isEmpty) {
    return (
      <Alert
        variant="info"
        title="Nothing to execute"
        description={
          isMissedSlot ? 'This slot has no block.' : "This slot's block landed without its execution payload."
        }
      />
    );
  }

  const hasTimings = !!timings.data?.newPayloadByStatus.length || !!timings.data?.getBlobsByStatus.length;
  const split = gas.state === 'ready' ? gas.value : null;
  const isWaiting =
    isGloas && !isOrphaned && (block.state === 'pending' || gas.state === 'pending' || accessList.state === 'pending');
  const hasNoBlock = isGloas && !isOrphaned && block.state === 'ready' && !block.value;
  const hasNoList = isGloas && !isOrphaned && accessList.state === 'ready' && !accessList.value;
  const gasCard = readCard(
    gas.state === 'loading' || gas.state === 'error' ? gas : block,
    'gas split',
    ({ gasUsed, gasLimit }) =>
      gasLimit && gasUsed !== null ? (
        <SlotGasCard
          gasUsed={gasUsed}
          gasLimit={gasLimit}
          split={
            split?.split_complete
              ? { execution: split.execution_gas_used ?? 0, state: split.state_gas_used ?? 0 }
              : undefined
          }
          stateBytes={split?.state_bytes}
          footer={
            isGloas && (
              <Link to="/ethereum/execution/overview" hash="gas-chart" className={LINK_CLASS}>
                Gas across the network
              </Link>
            )
          }
        />
      ) : null
  );
  const listCard = readCard(accessList, 'access list', list => (
    <SlotAccessListCard
      block={list}
      day={day}
      footer={
        <Link to="/ethereum/execution/block-access-lists" className={LINK_CLASS}>
          Access lists across the network
        </Link>
      }
    />
  ));
  // The access list card already says when their shared read failed
  const parallelismCard =
    accessList.state === 'error'
      ? null
      : readCard(accessList, 'access list', list => (
          <SlotParallelismCard
            block={list}
            footer={
              <Link to="/ethereum/execution/block-access-lists" hash="speedup-ceiling" className={LINK_CLASS}>
                Parallelism across the network
              </Link>
            }
          />
        ));
  const hasBlockCards = !!(gasCard ?? listCard ?? parallelismCard);
  const transactionsCard = readCard(transactions, 'transactions', value =>
    value.length ? (
      <SlotTransactionsCard
        transactions={value}
        footer={
          isProfiled && (
            <Link
              to="/ethereum/execution/gas-profiler/block/$blockNumber"
              params={{ blockNumber: String(number) }}
              className={LINK_CLASS}
            >
              Transactions, contracts and opcodes in Gas Profiler
            </Link>
          )
        }
      />
    ) : null
  );

  return (
    <div className="flex flex-col gap-6">
      {timings.error ? (
        <Alert variant="error" title="Could not load client timings" description={timings.error.message} />
      ) : (
        <EngineTimingsCard
          data={timings.data}
          isLoading={timings.isLoading}
          hasBlobsInSlot={hasBlobs}
          slot={slot}
          referenceNodes={timings.referenceNodes}
        />
      )}

      {block.state === 'error' && (
        <Alert variant="error" title="Could not load the execution block" description={block.error.message} />
      )}
      {isWaiting && (
        <Alert
          variant="info"
          title="Gas split and access list still to come"
          description="Lab hasn't processed this block yet. They appear here once it has."
        />
      )}
      {hasNoBlock && (
        <Alert variant="info" title="No execution block" description="Lab has no execution block for this slot." />
      )}
      {hasNoList && (
        <Alert variant="info" title="No access list" description="Lab has no access list for this block." />
      )}
      {isGloas && isOrphaned && (
        <Alert
          variant="info"
          title="No gas split or access list"
          description="Lab reads them for blocks on the canonical chain only."
        />
      )}
      {(hasBlockCards || transactionsCard) && (
        <div className={clsx('grid gap-4 *:min-w-0 lg:grid-cols-2 xl:grid-cols-3', !listCard && 'items-start')}>
          {gasCard}
          {listCard}
          {parallelismCard}
          {transactionsCard && (
            <div className={gasCard && !listCard ? 'xl:col-span-2' : 'lg:col-span-2 xl:col-span-3'}>
              {transactionsCard}
            </div>
          )}
        </div>
      )}

      {!timings.isLoading &&
        !timings.error &&
        !hasTimings &&
        !hasBlockCards &&
        !transactionsCard &&
        !isWaiting &&
        !hasNoBlock && <Alert variant="info" title="No execution data for this slot" />}

      {accessList.state === 'ready' && accessList.value && (
        <InfoBox summary="How this is measured">
          <dl className="grid gap-3">
            <div>
              <dt className="font-semibold text-foreground">Gas</dt>
              <dd>
                Glamsterdam meters execution gas and state gas apart, each up to the gas limit. The base fee follows the
                larger one against the target.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-foreground">Faster in parallel</dt>
              <dd>
                One ÷ the largest transaction&apos;s share of the block&apos;s execution gas, on unlimited cores. It is
                a limit, not a measured time.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-foreground">Overlap</dt>
              <dd>
                A transaction overlaps when it writes a storage slot, balance, nonce or code that an earlier one wrote.
                Payments to the block&apos;s fee recipient don&apos;t count. An access list doesn&apos;t tie reads to a
                transaction, so true overlap can be higher.
              </dd>
            </div>
          </dl>
        </InfoBox>
      )}
    </div>
  );
}

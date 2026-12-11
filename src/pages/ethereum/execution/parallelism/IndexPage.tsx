import { type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { GlamsterdamNotice } from '@/components/Ethereum/GlamsterdamNotice';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useGlamsterdam } from '@/hooks/useGlamsterdam';
import { getDataVizColors } from '@/utils';
import {
  bucketLabel,
  rowBucket,
  spanBuckets,
  spanLabel,
  tracedDays,
  type GlamsterdamWindow,
} from '@/utils/glamsterdam';
import { GLAMSTERDAM_GRAIN_OPTIONS, GLAMSTERDAM_WINDOW_OPTIONS } from '@/utils/glamsterdam-search';

import { ParallelismSkeleton } from './components/ParallelismSkeleton';
import { SerialBlocksTable } from './components/SerialBlocksTable';
import { PARALLELISM_TABLES } from './constants';
import { useAccessListDays } from './hooks/useAccessListDays';
import { useSerialBlocks } from './hooks/useSerialBlocks';
import { capPercent, itemCap, sharePercent, speedupCeiling } from './utils/parallelism';

/**
 * How parallel Glamsterdam's blocks are, read from their EIP-7928 block access lists: the speedup the largest
 * transaction allows, the share of transactions that write nothing an earlier one wrote, access list size against
 * its item cap, and the latest day's most serial blocks. Days, or hours around a fork, start at the first fully traced
 * one.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/execution/parallelism' });
  const search = useSearch({ from: '/ethereum/execution/parallelism' });
  const window: GlamsterdamWindow = search.t ?? '30d';

  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const { network, activation, grain, hourly, status, span, nowMs } = useGlamsterdam(
    PARALLELISM_TABLES,
    window,
    search.g
  );

  const { days: rows, isLoading, error } = useAccessListDays(span);
  const latestRow = rows.at(-1);
  const latestDay = latestRow ? rowBucket(latestRow).slice(0, 10) : null;
  const serial = useSerialBlocks(latestDay, nowMs);

  const byDay = new Map(rows.map(r => [rowBucket(r), r]));
  const days = span ? tracedDays(spanBuckets(span), new Map(rows.map(r => [rowBucket(r), r.block_count ?? 0]))) : [];
  const labels = days.map(bucketLabel);
  const series = (f: (row: (typeof rows)[number] | undefined) => number | null): (number | null)[] =>
    days.map(day => f(byDay.get(day)));
  const sparse = days.length < 2;

  return (
    <Container>
      <Header
        title="Parallelism"
        description="How far each block could run in parallel, from the block access lists Glamsterdam added (EIP-7928)"
      />

      {(status === 'ready' || (hourly && status !== 'loading')) && (
        <div className="mb-6 flex flex-wrap gap-3">
          <SegmentedControl
            options={GLAMSTERDAM_WINDOW_OPTIONS}
            value={window}
            onChange={value =>
              navigate({
                to: '/ethereum/execution/parallelism',
                search: prev => ({ ...prev, t: value }),
                replace: true,
                resetScroll: false,
              })
            }
            ariaLabel="Time range"
          />
          {hourly && (
            <SegmentedControl
              options={GLAMSTERDAM_GRAIN_OPTIONS}
              value={grain}
              onChange={value =>
                navigate({
                  to: '/ethereum/execution/parallelism',
                  search: prev => ({ ...prev, g: value }),
                  replace: true,
                  resetScroll: false,
                })
              }
              ariaLabel="Rows per day or hour"
            />
          )}
        </div>
      )}

      <GlamsterdamNotice
        status={status}
        networkName={network?.display_name ?? ''}
        activation={activation}
        grain={grain}
        unscheduled="Blocks carry access lists from the Glamsterdam fork on."
        pending={{
          title: 'No block access lists yet',
          description: `Lab has no block access lists for ${network?.display_name} yet.`,
        }}
      />
      {error && <Alert variant="error" title="Could not load block access lists" description={error.message} />}
      {!error && (status === 'loading' || (status === 'ready' && isLoading)) && <ParallelismSkeleton />}
      {!error && span && !isLoading && days.length === 0 && (
        <Alert
          variant="info"
          title="No block access lists in this range"
          description={`Lab has no block access lists for ${spanLabel(span)} yet.`}
        />
      )}

      {!error && span && !isLoading && days.length > 0 && (
        <div className="flex flex-col gap-4">
          <PopoutCard
            title="Speedup ceiling"
            subtitle="At most how many times faster a block could run on unlimited cores: one ÷ its largest transaction's share of its execution gas"
            modalDescription="Block access lists (EIP-7928) carry each transaction's post-transaction values, so clients can run dependent transactions in parallel too. The largest transaction still has to run start to finish, which caps the speedup however many cores a client has. The ceiling is against each block's own execution gas, so light blocks read low. EIP-7825 caps a transaction at 2^24 execution gas, so a block with 200M of execution gas could always reach about 12×. Most serial 5% is the 5th percentile: 5% of blocks have a lower ceiling."
            anchorId="speedup-ceiling"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={[
                  {
                    name: 'Median block',
                    data: series(r => speedupCeiling(r?.p50_critical_path_share)),
                    color: palette[0],
                    showSymbol: sparse,
                  },
                  {
                    name: 'Most serial 5%',
                    data: series(r => speedupCeiling(r?.p95_critical_path_share)),
                    color: palette[0],
                    lineStyle: 'dashed',
                    showSymbol: sparse,
                  },
                ]}
                xAxis={{ type: 'category', labels }}
                yAxis={{ name: 'Speedup', min: 0, formatter: v => `${v}×`, valueDecimals: 1 }}
                height={inModal ? 600 : 340}
                showLegend
                legendPosition="top"
                enableDataZoom
                syncGroup={inModal ? undefined : 'parallelism'}
              />
            )}
          </PopoutCard>

          <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
            <PopoutCard
              title="Write-independent transactions"
              subtitle="Share of a block's transactions that write no key an earlier transaction wrote, an upper bound since block access lists don't attribute reads"
              modalDescription="This measures how far a scheduler without a block access list could go; validating a block with one doesn't need write independence. Writes to the block's fee recipient are left out, since every transaction credits it. Median across senders also leaves out each transaction's writes to its own sender's nonce and balance. Most serial 5% is the 5th percentile: 5% of blocks have a smaller share."
              anchorId="write-independent"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Median',
                      data: series(r => sharePercent(r?.p50_independent_transaction_share)),
                      color: palette[1],
                      showSymbol: sparse,
                    },
                    {
                      name: 'Median across senders',
                      data: series(r => sharePercent(r?.p50_cross_sender_independent_transaction_share)),
                      color: palette[1],
                      lineStyle: 'dotted',
                      showSymbol: sparse,
                    },
                    {
                      name: 'Most serial 5%',
                      data: series(r => sharePercent(r?.p05_independent_transaction_share)),
                      color: palette[2],
                      lineStyle: 'dashed',
                      showSymbol: sparse,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: '% of transactions', min: 0, max: 100, formatter: v => `${v}%` }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'parallelism'}
                />
              )}
            </PopoutCard>

            <PopoutCard
              title="Access list size"
              subtitle="Addresses plus storage keys per block, as a share of the block's item cap"
              modalDescription="EIP-7928 caps a block access list at the gas limit ÷ 2,000 items (ITEM_COST). Each day's or hour's cap is worked back from its largest access list and the share of the cap that list used. Largest 5% is the 95th percentile: 5% of blocks have a larger list."
              anchorId="access-list-size"
              modalSize="full"
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Median',
                      data: series(r => capPercent(r?.p50_bal_items, itemCap(r))),
                      color: palette[1],
                      showSymbol: sparse,
                    },
                    {
                      name: 'Largest 5%',
                      data: series(r => capPercent(r?.p95_bal_items, itemCap(r))),
                      color: palette[1],
                      lineStyle: 'dashed',
                      showSymbol: sparse,
                    },
                    {
                      name: 'Largest',
                      data: series(r => capPercent(r?.max_bal_items, itemCap(r))),
                      color: palette[2],
                      showSymbol: sparse,
                    },
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: '% of cap', min: 0, formatter: v => `${v}%`, valueDecimals: 1 }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  syncGroup={inModal ? undefined : 'parallelism'}
                />
              )}
            </PopoutCard>
          </div>

          {latestDay && (
            <SerialBlocksTable
              day={latestDay}
              blocks={serial.blocks}
              isLoading={serial.isLoading}
              error={serial.error}
            />
          )}
        </div>
      )}
    </Container>
  );
}

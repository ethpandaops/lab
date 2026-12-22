import type { JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { GlamsterdamNotice } from '@/components/Ethereum/GlamsterdamNotice';
import { Alert } from '@/components/Feedback/Alert';
import { InfoBox } from '@/components/Feedback/InfoBox';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { useGlamsterdam } from '@/hooks/useGlamsterdam';
import {
  bucketAxis,
  bucketLabel,
  isHourly,
  rowBucket,
  spanBuckets,
  spanLabel,
  tracedDays,
  type GlamsterdamWindow,
} from '@/utils/glamsterdam';
import { GLAMSTERDAM_WINDOW_OPTIONS } from '@/utils/glamsterdam-search';

import { AccessListSizeCard } from './components/AccessListSizeCard';
import { BlockAccessListsSkeleton } from './components/BlockAccessListsSkeleton';
import { BlocksTable } from './components/BlocksTable';
import { OverlapCard } from './components/OverlapCard';
import { SpeedupCeilingCard } from './components/SpeedupCeilingCard';
import { ACCESS_LIST_TABLES, MIN_OVERLAP_TRANSACTIONS } from './constants';
import { useAccessListDays } from './hooks/useAccessListDays';
import { useBlockSample } from './hooks/useBlockSample';
import { useDayBlocks } from './hooks/useDayBlocks';
import type { AccessListTimeline } from './types';
import { itemCap } from './utils/access-lists';

/** Missing buckets at the end of the range before the page says its data is behind */
const HOURS_BEHIND = 6;
const DAYS_BEHIND = 2;

const METHOD: [string, string][] = [
  [
    'Access list',
    'Since Glamsterdam each block lists every address and storage slot it touches, with the values its transactions leave behind (EIP-7928).',
  ],
  ['Cap', 'The gas limit ÷ 2,000 items.'],
  [
    'Speedup ceiling',
    "One ÷ the largest transaction's share of the block's execution gas. The values in the list let clients run even overlapping transactions in parallel, but not split one transaction. It is a limit, not a measured time. Light blocks read low because one transaction is most of their gas.",
  ],
  [
    'Overlap',
    "What a scheduler without the list would have to work around. The block's fee recipient is left out, since every transaction pays it. Reads aren't tied to a transaction in the list, so true overlap can be higher. Other senders only leaves out writes to the sender's own nonce and balance.",
  ],
  [
    'Blocks that stand out',
    `Most overlap counts blocks with at least ${MIN_OVERLAP_TRANSACTIONS} transactions, and lowest ceiling counts blocks at least half full.`,
  ],
];

/**
 * Block access lists (EIP-7928) across the network: what they hold against their cap, how far they let blocks run in
 * parallel, how often transactions overlap, and the latest day's blocks that stand out, each linked to its slot. Days,
 * or hours around a fork, start at the first fully traced one.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/execution/block-access-lists' });
  const search = useSearch({ from: '/ethereum/execution/block-access-lists' });
  const window: GlamsterdamWindow = search.t ?? '30d';
  const order = search.blocks ?? 'overlap';
  const choose = (choice: Partial<typeof search>): void =>
    void navigate({ search: prev => ({ ...prev, ...choice }), replace: true, resetScroll: false });

  const { network, activation, status, span, nowMs } = useGlamsterdam(ACCESS_LIST_TABLES, window);
  const { days: rows, isLoading, error } = useAccessListDays(span);
  const sample = useBlockSample(span);
  const latestRow = rows.at(-1);
  const latestDay = latestRow ? rowBucket(latestRow).slice(0, 10) : null;
  const latestCap = itemCap(latestRow);
  const dayBlocks = useDayBlocks(latestDay, order, latestCap && latestCap * 2000, nowMs);

  const byDay = new Map(rows.map(r => [rowBucket(r), r]));
  const traced = span ? tracedDays(spanBuckets(span), new Map(rows.map(r => [rowBucket(r), r.block_count ?? 0]))) : [];
  const days = traced.filter(day => latestRow && day <= rowBucket(latestRow));
  const behind = span && !isLoading && traced.length - days.length >= (isHourly(span) ? HOURS_BEHIND : DAYS_BEHIND);
  const shownRows = days.flatMap(day => byDay.get(day) ?? []);
  const timeline: AccessListTimeline = {
    axis: bucketAxis(days),
    series: value => days.map(day => value(byDay.get(day))),
    sparse: days.length < 2,
  };
  const networkName = network?.display_name ?? '';

  return (
    <Container>
      <Header
        title="Block Access Lists"
        description="What each block says it touches, and how far that lets clients run it in parallel"
      />

      {status === 'ready' && (
        <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3">
          <SegmentedControl
            options={GLAMSTERDAM_WINDOW_OPTIONS}
            value={window}
            onChange={value => choose({ t: value })}
            ariaLabel="Time range"
            className="pointer-coarse:h-10"
          />
          {days.length > 0 && (
            <span className="text-sm/6 text-muted">{spanLabel({ from: days[0] ?? '', to: days.at(-1) ?? '' })}</span>
          )}
        </div>
      )}

      <GlamsterdamNotice
        status={status}
        networkName={networkName}
        activation={activation}
        unscheduled="Blocks carry access lists from the Glamsterdam fork on."
        pending={{
          title: 'No block access lists yet',
          description: `Lab has no block access lists for ${networkName} yet.`,
        }}
      />
      {error && <Alert variant="error" title="Could not load block access lists" description={error.message} />}
      {!error && (status === 'loading' || (status === 'ready' && isLoading)) && <BlockAccessListsSkeleton />}
      {!error && span && !isLoading && days.length === 0 && (
        <Alert
          variant="info"
          title="No block access lists in this range"
          description={`Lab has no block access lists for ${spanLabel(span)} yet.`}
        />
      )}

      {!error && span && !isLoading && days.length > 0 && (
        <div className="flex flex-col gap-4">
          {behind && (
            <Alert
              variant="warning"
              title={`${networkName} access lists stop at ${bucketLabel(days.at(-1) ?? '')}${isHourly(span) ? ' UTC' : ''}`}
              description="Later blocks aren't in Lab yet."
            />
          )}
          <AccessListSizeCard rows={shownRows} timeline={timeline} />
          <SpeedupCeilingCard
            sample={sample.blocks}
            isLoading={sample.isLoading}
            error={sample.error}
            timeline={timeline}
            view={search.ceiling ?? 'fullness'}
            onViewChange={value => choose({ ceiling: value === 'fullness' ? undefined : value })}
          />
          <OverlapCard rows={shownRows} timeline={timeline} />
          {latestDay && network && (
            <BlocksTable
              day={latestDay}
              genesisTime={network.genesis_time}
              order={order}
              onOrderChange={value => choose({ blocks: value === 'overlap' ? undefined : value })}
              blocks={dayBlocks.blocks}
              isLoading={dayBlocks.isLoading}
              error={dayBlocks.error}
            />
          )}
          <InfoBox summary="How this is measured">
            <dl className="grid gap-3">
              {METHOD.map(([term, text]) => (
                <div key={term}>
                  <dt className="font-semibold text-foreground">{term}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </InfoBox>
        </div>
      )}
    </Container>
  );
}

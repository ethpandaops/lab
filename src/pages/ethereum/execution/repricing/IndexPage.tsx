import { type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { createForkMarkLines, MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useBounds } from '@/hooks/useBounds';
import { useForks } from '@/hooks/useForks';
import { useNetwork } from '@/hooks/useNetwork';
import { useNow } from '@/hooks/useNow';
import { useThemeColors } from '@/hooks/useThemeColors';
import { getDataVizColors } from '@/utils';
import {
  bucketLabel,
  bucketSeconds,
  forkThisWeek,
  glamsterdamActivation,
  hourKey,
  hourSpan,
  isHourly,
  lastCompleteDays,
  rowBucket,
  shiftDay,
  spanBuckets,
  spanDays,
  spanLabel,
  type BucketSpan,
  type DaySpan,
  type GlamsterdamActivation,
  type GlamsterdamGrain,
} from '@/utils/glamsterdam';
import { GLAMSTERDAM_GRAIN_OPTIONS } from '@/utils/glamsterdam-search';
import { currentUtcDate, formatDayLabel } from '@/utils/time';

import { FailingRecipientsTable } from './components/FailingRecipientsTable';
import { RepricingSkeleton } from './components/RepricingSkeleton';
import {
  FAILURE_TABLE,
  FORK_WINDOW_DAYS,
  RECIPIENT_TABLE,
  WINDOW_DAYS,
  type RecipientsWindow,
  type RepricingWindow,
} from './constants';
import { useFailureDays } from './hooks/useFailureDays';
import { useRecipientRows } from './hooks/useRecipientRows';
import { failingRecipients, failureRates, forkSides, recipientsWindowFor } from './utils/repricing';

const minDay = (a: string, b: string): string => (a < b ? a : b);

const DAY_SECONDS = 86_400;

/** The week either side of the fork day, cut short at `yesterday` */
const forkWeek = (activation: GlamsterdamActivation, yesterday: string): DaySpan => ({
  from: shiftDay(activation.day, -FORK_WINDOW_DAYS),
  to: minDay(shiftDay(activation.day, FORK_WINDOW_DAYS), yesterday),
});

/** The hours of the week either side of the fork day, cut short at the last complete hour */
const forkWeekHours = (activation: GlamsterdamActivation, nowMs: number): BucketSpan | null => {
  const forkDay = bucketSeconds(activation.day);
  return hourSpan(forkDay - FORK_WINDOW_DAYS * DAY_SECONDS, forkDay + (FORK_WINDOW_DAYS + 1) * DAY_SECONDS - 1, nowMs);
};

/**
 * Transactions that fail or run out of gas, to watch Glamsterdam's repricing: each day's failed and out-of-gas share
 * of transactions, and apart from it the share of fixed 21,000-gas transactions that fail, from one row a day over
 * any range, or one an hour over the fork week and the last 7 days. Hours are the default for the week after the
 * fork, which they show from its first hour, while the fork day isn't over and days can't. The recipients behind the failures read one row per recipient a day, so their table keeps its own
 * window of a month or less, matching the chart's range by default; with the fork in it, recipients rank by the
 * daily out-of-gas failures added since the fork. Before the fork, the page says the charts are the baseline.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/execution/repricing' });
  const search = useSearch({ from: '/ethereum/execution/repricing' });

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const { allForks } = useForks();
  const { currentNetwork: network } = useNetwork();
  const bounds = useBounds();
  const nowMs = useNow(60_000);
  const today = currentUtcDate(nowMs);
  const yesterday = lastCompleteDays(1, undefined, nowMs).to;
  const activation = glamsterdamActivation(network);
  const fork = activation && activation.day < today ? activation : null;
  const started = activation && nowMs / 1000 >= activation.timestamp ? activation : null;
  const hasHours = !!bounds.data?.[FAILURE_TABLE.hour];
  const askedGrain: GlamsterdamGrain = hasHours
    ? (search.g ?? (started && forkThisWeek(started, nowMs) ? 'hour' : 'day'))
    : 'day';
  const forkWindow = askedGrain === 'hour' ? started : fork;
  const pick = <T extends string>(value: T | undefined, fallback: T): T =>
    value === 'fork' && !forkWindow ? fallback : (value ?? (forkWindow ? ('fork' as T) : fallback));
  const window: RepricingWindow = pick(search.t, '30d');
  const hourly = hasHours && (window === '7d' || (window === 'fork' && !!started));
  const grain: GlamsterdamGrain = hourly ? askedGrain : 'day';
  const recipientsWindow: RecipientsWindow =
    search.r && !(search.r === 'fork' && !fork) ? search.r : recipientsWindowFor(window);

  const hasFailures = !!bounds.data?.[FAILURE_TABLE[grain]];
  const hasRecipients = !!bounds.data?.[RECIPIENT_TABLE];
  const lastHour = Math.floor(nowMs / 1000 / 3600) * 3600 - 3600;
  const chartSpan: BucketSpan | 'all' | null =
    !network || !hasFailures
      ? null
      : grain === 'hour'
        ? window === 'fork' && started
          ? forkWeekHours(started, nowMs)
          : hourSpan(lastHour - (WINDOW_DAYS['7d'] * 24 - 1) * 3600, lastHour, nowMs)
        : window === 'all'
          ? 'all'
          : window === 'fork' && fork
            ? forkWeek(fork, yesterday)
            : lastCompleteDays(WINDOW_DAYS[window === 'fork' ? '30d' : window], undefined, nowMs);
  const recipientsSpan: DaySpan | null =
    !network || !hasRecipients
      ? null
      : recipientsWindow === 'fork' && fork
        ? forkWeek(fork, yesterday)
        : lastCompleteDays(recipientsWindow === '30d' ? 30 : 7, undefined, nowMs);

  const failures = useFailureDays(chartSpan, today);
  const recipientRows = useRecipientRows(recipientsSpan);

  const first = failures.rows[0] && rowBucket(failures.rows[0]);
  const days =
    chartSpan === 'all'
      ? first
        ? spanDays({ from: first, to: yesterday })
        : []
      : chartSpan
        ? spanBuckets(first && first > chartSpan.from ? { ...chartSpan, from: first } : chartSpan)
        : [];
  const labels = days.map(bucketLabel);
  const rates = failureRates(failures.rows, days);
  const sides = fork && recipientsSpan ? forkSides(recipientsSpan, fork.day) : null;
  const recipients = failingRecipients(recipientRows.rows, sides);
  const markLines = network
    ? createForkMarkLines({
        forks: allForks,
        labels,
        genesisTime: network.genesis_time,
        labelOf: chartSpan && chartSpan !== 'all' && isHourly(chartSpan) ? t => bucketLabel(hourKey(t)) : undefined,
      })
    : [];
  const period = grain === 'hour' ? 'hour' : 'day';

  const loading = !network || bounds.isPending;
  const rangeControl = (
    <SegmentedControl
      options={[
        { value: 'fork' as const, label: 'Fork week', disabled: !forkWindow },
        { value: '7d' as const, label: '7d' },
        { value: '30d' as const, label: '30d' },
        { value: '90d' as const, label: '90d' },
        { value: '1y' as const, label: '1y' },
        { value: 'all' as const, label: 'All' },
      ]}
      value={window}
      onChange={value => navigate({ search: prev => ({ ...prev, t: value }), replace: true, resetScroll: false })}
      ariaLabel="Chart range"
    />
  );
  const grainControl = hourly && (
    <SegmentedControl
      options={GLAMSTERDAM_GRAIN_OPTIONS}
      value={grain}
      onChange={value => navigate({ search: prev => ({ ...prev, g: value }), replace: true, resetScroll: false })}
      ariaLabel="Rows per day or hour"
    />
  );
  const preFork = fork
    ? null
    : activation
      ? `Glamsterdam forks ${network?.display_name} on ${formatDayLabel(activation.day)}; until then this is the baseline before the fork.`
      : `Glamsterdam isn't scheduled on ${network?.display_name} yet, so this is the baseline before the fork.`;

  return (
    <Container>
      <Header
        title="Repricing Watch"
        description="Transactions that fail or run out of gas, and where they were sent, to watch Glamsterdam's gas repricing"
      />

      {loading && <RepricingSkeleton />}

      {!loading && (
        <div className="flex flex-col gap-4">
          {!hasFailures && (
            <Alert
              variant="info"
              title="No daily failure totals yet"
              description={`Lab hasn't counted failed transactions per day on ${network?.display_name} yet.`}
            />
          )}
          {hasFailures && failures.error && (
            <Alert variant="error" title="Could not load daily failures" description={failures.error.message} />
          )}
          {hasFailures && !failures.error && (
            <>
              {preFork && <Alert variant="info" description={preFork} />}
              <div className="flex flex-wrap gap-3 self-start">
                {rangeControl}
                {grainControl}
              </div>
              {failures.isLoading ? (
                <RepricingSkeleton chartOnly />
              ) : failures.rows.length === 0 ? (
                <Alert
                  variant="info"
                  title={`No ${grain === 'hour' ? 'hourly' : 'daily'} failure totals in this range`}
                  description={`Lab hasn't counted these ${period}s yet.`}
                />
              ) : (
                <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
                  <PopoutCard
                    title="Failed transactions"
                    subtitle={`Share of each ${period}'s transactions that failed, and those that ran out of gas`}
                    modalDescription="Out of gas is a failure that used at least 98% of the gas it could spend: the lower of its gas limit and EIP-7825's cap of 2^24, which Glamsterdam keeps for execution gas only. A failure inside a call with fixed gas counts only as failed."
                    anchorId="failed-transactions"
                    modalSize="full"
                  >
                    {({ inModal }) => (
                      <MultiLineChart
                        series={[
                          {
                            name: 'Failed',
                            data: rates.map(r => r.failed),
                            color: themeColors.danger,
                            showSymbol: false,
                          },
                          {
                            name: 'Out of gas',
                            data: rates.map(r => r.outOfGas),
                            color: palette[2],
                            showSymbol: false,
                          },
                        ]}
                        xAxis={{ type: 'category', labels }}
                        yAxis={{ name: '% of transactions', min: 0, formatter: v => `${v}%` }}
                        height={inModal ? 600 : 320}
                        showLegend
                        legendPosition="top"
                        enableDataZoom
                        markLines={markLines}
                        syncGroup={inModal ? undefined : 'repricing'}
                      />
                    )}
                  </PopoutCard>
                  <PopoutCard
                    title="21,000-gas transactions that failed"
                    subtitle="Glamsterdam adds two ways a 21,000-gas transaction fails: creating its recipient's account, and resolving a delegated recipient"
                    modalDescription="The share of transactions sent with exactly 21,000 gas that failed. Under EIP-2780 and EIP-8037 a transfer to an existing account still costs 21,000 gas, but one that creates the account costs 204,600 (183,600 of state gas for its 120 new bytes), and one to an EIP-7702 delegated account pays 3,000 more to resolve the delegation. A 21,000-gas send into delegated code could already fail before the fork."
                    anchorId="failed-21000-gas"
                    modalSize="full"
                  >
                    {({ inModal }) => (
                      <MultiLineChart
                        series={[
                          {
                            name: 'Failed',
                            data: rates.map(r => r.failed21k),
                            color: themeColors.danger,
                            showSymbol: false,
                          },
                        ]}
                        xAxis={{ type: 'category', labels }}
                        yAxis={{ name: '% of 21,000-gas transactions', min: 0, formatter: v => `${v}%` }}
                        height={inModal ? 600 : 320}
                        enableDataZoom
                        markLines={markLines}
                        syncGroup={inModal ? undefined : 'repricing'}
                      />
                    )}
                  </PopoutCard>
                </div>
              )}
            </>
          )}

          {!hasRecipients || !recipientsSpan ? (
            <Alert
              variant="info"
              title="No failed transactions by recipient yet"
              description={`Lab hasn't counted failed transactions by recipient on ${network?.display_name} yet.`}
            />
          ) : recipientRows.error ? (
            <Alert
              variant="error"
              title="Could not load failed transactions by recipient"
              description={recipientRows.error.message}
            />
          ) : (
            <FailingRecipientsTable
              recipients={recipients}
              aroundFork={!!sides}
              title={`Recipients of failed transactions, ${spanLabel(recipientsSpan)}`}
              isLoading={recipientRows.isLoading}
              windowControl={
                <SegmentedControl
                  options={[
                    { value: 'fork' as const, label: 'Fork week', disabled: !fork },
                    { value: '7d' as const, label: '7d' },
                    { value: '30d' as const, label: '30d' },
                  ]}
                  value={recipientsWindow}
                  onChange={value =>
                    navigate({ search: prev => ({ ...prev, r: value }), replace: true, resetScroll: false })
                  }
                  ariaLabel="Recipients window"
                />
              }
            />
          )}
        </div>
      )}
    </Container>
  );
}

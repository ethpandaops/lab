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
  glamsterdamActivation,
  lastCompleteDays,
  shiftDay,
  spanDays,
  spanLabel,
  type DaySpan,
  type GlamsterdamActivation,
} from '@/utils/glamsterdam';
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
import { failingRecipients, failureRates, forkSides } from './utils/repricing';

const minDay = (a: string, b: string): string => (a < b ? a : b);

/** The week either side of the fork day, cut short at `yesterday` */
const forkWeek = (activation: GlamsterdamActivation, yesterday: string): DaySpan => ({
  from: shiftDay(activation.day, -FORK_WINDOW_DAYS),
  to: minDay(shiftDay(activation.day, FORK_WINDOW_DAYS), yesterday),
});

/**
 * Transactions that fail or run out of gas, to watch Glamsterdam's repricing: each day's failed and out-of-gas share
 * of transactions and the share of fixed 21,000-gas transactions that fail, from one row a day over any range. The
 * recipients behind the failures read one row per recipient a day, so their table keeps its own window of a month
 * or less, the last 7 days by default, since the table may not reach back to the fork; with the fork in it,
 * recipients rank by the daily out-of-gas failures added since the fork.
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
  const pick = <T extends string>(value: T | undefined, fallback: T): T =>
    value === 'fork' && !fork ? fallback : (value ?? (fork ? ('fork' as T) : fallback));
  const window: RepricingWindow = pick(search.t, '30d');
  const recipientsWindow: RecipientsWindow = search.r === 'fork' && !fork ? '7d' : (search.r ?? '7d');

  const hasFailures = !!bounds.data?.[FAILURE_TABLE];
  const hasRecipients = !!bounds.data?.[RECIPIENT_TABLE];
  const chartSpan: DaySpan | 'all' | null =
    !network || !hasFailures
      ? null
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

  const firstDay = failures.rows[0]?.day_start_date;
  const days =
    chartSpan === 'all'
      ? firstDay
        ? spanDays({ from: firstDay, to: yesterday })
        : []
      : chartSpan
        ? spanDays(chartSpan)
        : [];
  const labels = days.map(formatDayLabel);
  const rates = failureRates(failures.rows, days);
  const sides = fork && recipientsSpan ? forkSides(recipientsSpan, fork.day) : null;
  const recipients = failingRecipients(recipientRows.rows, sides);
  const markLines = network ? createForkMarkLines({ forks: allForks, labels, genesisTime: network.genesis_time }) : [];

  const loading = !network || bounds.isPending;
  const rangeControl = (
    <SegmentedControl
      options={[
        { value: 'fork' as const, label: 'Fork week', disabled: !fork },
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
            <PopoutCard
              title="Failed transactions"
              subtitle="Share of each day's transactions that failed or ran out of gas, and of its 21,000-gas transactions that failed. Out of gas is a failure that used at least 98% of the gas it could spend, the lower of its limit and 2^24 from Glamsterdam; failures inside a call with fixed gas count only as failed"
              anchorId="failed-transactions"
              modalSize="full"
              headerActions={rangeControl}
            >
              {({ inModal }) =>
                failures.isLoading ? (
                  <RepricingSkeleton chartOnly />
                ) : failures.rows.length === 0 ? (
                  <Alert
                    variant="info"
                    title="No daily failure totals in this range"
                    description="Lab hasn't counted these days yet."
                  />
                ) : (
                  <MultiLineChart
                    series={[
                      { name: 'Failed', data: rates.map(r => r.failed), color: themeColors.danger, showSymbol: false },
                      { name: 'Out of gas', data: rates.map(r => r.outOfGas), color: palette[2], showSymbol: false },
                      {
                        name: '21,000-gas transactions failed',
                        data: rates.map(r => r.failed21k),
                        color: palette[0],
                        showSymbol: false,
                      },
                    ]}
                    xAxis={{ type: 'category', labels }}
                    yAxis={{ name: 'Failed', min: 0, formatter: v => `${v}%` }}
                    height={inModal ? 600 : 340}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={markLines}
                  />
                )
              }
            </PopoutCard>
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

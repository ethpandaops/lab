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
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { currentUtcDate, getDataVizColors } from '@/utils';
import {
  glamsterdamActivation,
  lastCompleteDays,
  shiftDay,
  spanDays,
  type DaySpan,
  type GlamsterdamActivation,
} from '@/utils/glamsterdam';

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
import { failingRecipients, failureRates } from './utils/repricing';

const minDay = (a: string, b: string): string => (a < b ? a : b);

/** The week either side of the fork day, cut short at yesterday */
const forkWeek = (activation: GlamsterdamActivation): DaySpan => ({
  from: shiftDay(activation.day, -FORK_WINDOW_DAYS),
  to: minDay(shiftDay(activation.day, FORK_WINDOW_DAYS), lastCompleteDays(1).to),
});

const spanLabel = ({ from, to }: DaySpan): string => `${formatDayLabel(from)} to ${formatDayLabel(to)}`;

/**
 * Transactions that fail since Glamsterdam repriced gas, observed on chain: each day's failed and out-of-gas share of
 * transactions and the share of fixed 21,000-gas transactions that fail, from one row a day over any range. The
 * recipients behind the failures read one row per recipient a day, so their table keeps its own window of a month
 * or less: the week either side of the fork ranks them by failures added since it.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/execution/repricing' });
  const search = useSearch({ from: '/ethereum/execution/repricing' });

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const { allForks } = useForks();
  const { currentNetwork: network } = useNetwork();
  const bounds = useBounds();
  const activation = glamsterdamActivation(network);
  const fork = activation && activation.day < currentUtcDate() ? activation : null;
  const pick = <T extends string>(value: T | undefined, fallback: T): T =>
    value === 'fork' && !fork ? fallback : (value ?? (fork ? ('fork' as T) : fallback));
  const window: RepricingWindow = pick(search.t, '30d');
  const recipientsWindow: RecipientsWindow = pick(search.r, '7d');

  const hasFailures = !!bounds.data?.[FAILURE_TABLE];
  const hasRecipients = !!bounds.data?.[RECIPIENT_TABLE];
  const chartSpan: DaySpan | 'all' | null =
    !network || !hasFailures
      ? null
      : window === 'all'
        ? 'all'
        : window === 'fork' && fork
          ? forkWeek(fork)
          : lastCompleteDays(WINDOW_DAYS[window === 'fork' ? '30d' : window]);
  const recipientsSpan: DaySpan | null =
    !network || !hasRecipients
      ? null
      : recipientsWindow === 'fork' && fork
        ? forkWeek(fork)
        : lastCompleteDays(recipientsWindow === '30d' ? 30 : 7);

  const failures = useFailureDays(chartSpan);
  const recipientRows = useRecipientRows(recipientsSpan);

  const firstDay = failures.rows[0]?.day_start_date;
  const days =
    chartSpan === 'all'
      ? firstDay
        ? spanDays({ from: firstDay, to: lastCompleteDays(1).to })
        : []
      : chartSpan
        ? spanDays(chartSpan)
        : [];
  const labels = days.map(formatDayLabel);
  const rates = failureRates(failures.rows, days);
  const forkInWindow = !!fork && !!recipientsSpan && fork.day >= recipientsSpan.from && fork.day <= recipientsSpan.to;
  const recipients = failingRecipients(recipientRows.rows, forkInWindow ? (fork?.day ?? null) : null);
  const markLines = network ? createForkMarkLines({ forks: allForks, labels, genesisTime: network.genesis_time }) : [];

  const error = failures.error ?? recipientRows.error;
  const loading = !network || bounds.isPending || (hasFailures && failures.isLoading);

  return (
    <Container>
      <Header
        title="Repricing Watch"
        description="Transactions that run out of gas since Glamsterdam repriced state and intrinsic gas, and where they were sent"
      />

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
        ariaLabel="Time range"
        className="mb-6"
      />

      {error && <Alert variant="error" title="Could not load failed transactions" description={error.message} />}
      {!error && loading && <RepricingSkeleton />}

      {!error && !loading && (
        <div className="flex flex-col gap-4">
          {hasFailures ? (
            <PopoutCard
              title="Failed transactions"
              subtitle="Share of each day's transactions that failed or ran out of gas, and of its 21,000-gas transactions that failed. Out of gas is a failure that used at least 98% of the gas it could spend"
              anchorId="failed-transactions"
              modalSize="full"
            >
              {({ inModal }) => (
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
              )}
            </PopoutCard>
          ) : (
            <Alert
              variant="info"
              title="No daily failure totals yet"
              description={`Lab hasn't counted failed transactions per day on ${network?.display_name} yet.`}
            />
          )}

          {hasRecipients && recipientsSpan ? (
            <FailingRecipientsTable
              recipients={recipients}
              aroundFork={forkInWindow}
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
          ) : (
            <Alert
              variant="info"
              title="No failed transactions by recipient yet"
              description={`Lab hasn't counted failed transactions by recipient on ${network?.display_name} yet.`}
            />
          )}
        </div>
      )}
    </Container>
  );
}

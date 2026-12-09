import { type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { createForkMarkLines, MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useTableBounds } from '@/hooks/useBounds';
import { useForks } from '@/hooks/useForks';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { currentUtcDate, getDataVizColors } from '@/utils';
import { glamsterdamActivation, lastCompleteDays, shiftDay, spanDays, type DaySpan } from '@/utils/glamsterdam';

import { FailingRecipientsTable } from './components/FailingRecipientsTable';
import { RepricingSkeleton } from './components/RepricingSkeleton';
import { FORK_WINDOW_DAYS, REPRICING_TABLE, type RepricingWindow } from './constants';
import { useFailureRows } from './hooks/useFailureRows';
import { failingRecipients, failureDays, ratePercent } from './utils/repricing';

const minDay = (a: string, b: string): string => (a < b ? a : b);

/**
 * Transactions that fail since Glamsterdam repriced gas, observed on chain: each day's failed and out-of-gas share of
 * transactions, fixed 21,000-gas transfers that fail, and the recipients behind them. The fork window compares the
 * week before the fork with the week after.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/execution/repricing' });

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();
  const { allForks } = useForks();
  const { currentNetwork: network } = useNetwork();
  const bounds = useTableBounds(REPRICING_TABLE);
  const activation = glamsterdamActivation(network);
  const forked = !!activation && activation.day < currentUtcDate();
  const window: RepricingWindow = search.t === 'fork' && !forked ? '7d' : (search.t ?? (forked ? 'fork' : '7d'));

  const ready = !!network && !!bounds.data;
  const span: DaySpan | null = !ready
    ? null
    : window === 'fork' && activation
      ? {
          from: shiftDay(activation.day, -FORK_WINDOW_DAYS),
          to: minDay(shiftDay(activation.day, FORK_WINDOW_DAYS), lastCompleteDays(1).to),
        }
      : lastCompleteDays(window === '30d' ? 30 : 7);
  const { rows, totals, isLoading, error } = useFailureRows(span);

  const days = span ? spanDays(span) : [];
  const labels = days.map(formatDayLabel);
  const failures = failureDays(rows, totals, days);
  const forkInRange = !!activation && !!span && activation.day >= span.from && activation.day <= span.to;
  const recipients = failingRecipients(rows, forkInRange ? (activation?.day ?? null) : null);
  const markLines = network
    ? createForkMarkLines({ forks: allForks, labels, genesisTime: network.genesis_time, includeForks: ['gloas'] })
    : [];

  const options = [
    { value: 'fork' as const, label: 'Fork week', disabled: !forked },
    { value: '7d' as const, label: '7d' },
    { value: '30d' as const, label: '30d' },
  ];

  return (
    <Container>
      <Header
        title="Repricing Watch"
        description="Transactions that run out of gas since Glamsterdam repriced state and intrinsic gas, and where they were sent"
      />

      <SegmentedControl
        options={options}
        value={window}
        onChange={value =>
          navigate({ to: '/ethereum/execution/repricing', search: { t: value }, replace: true, resetScroll: false })
        }
        ariaLabel="Time range"
        className="mb-6"
      />

      {network && !bounds.isPending && !bounds.data && (
        <Alert
          variant="info"
          title="No failure data yet"
          description={`Lab hasn't counted failed transactions by recipient on ${network.display_name} yet.`}
        />
      )}
      {error && <Alert variant="error" title="Could not load failed transactions" description={error.message} />}
      {!error && (!network || bounds.isPending || (ready && isLoading)) && <RepricingSkeleton />}

      {!error && ready && !isLoading && (
        <div className="flex flex-col gap-4">
          <PopoutCard
            title="Failed transactions"
            subtitle="Share of each day's transactions; out of gas is a failure that used at least 98% of its gas limit"
            anchorId="failed-transactions"
            modalSize="full"
          >
            {({ inModal }) => (
              <MultiLineChart
                series={[
                  {
                    name: 'Failed',
                    data: failures.map(d => ratePercent(d.failed, d.transactions)),
                    color: themeColors.danger,
                    showSymbol: false,
                  },
                  {
                    name: 'Out of gas',
                    data: failures.map(d => ratePercent(d.outOfGas, d.transactions)),
                    color: palette[2],
                    showSymbol: false,
                  },
                  {
                    name: 'Failed at 21,000 gas',
                    data: failures.map(d => d.failed21k),
                    color: palette[0],
                    seriesType: 'bar',
                    yAxisIndex: 1,
                  },
                ]}
                xAxis={{ type: 'category', labels }}
                yAxis={{ name: 'Of transactions', min: 0, formatter: v => `${v}%` }}
                secondaryYAxis={{ name: 'Transactions', min: 0 }}
                height={inModal ? 600 : 340}
                showLegend
                legendPosition="top"
                enableDataZoom
                markLines={markLines}
              />
            )}
          </PopoutCard>

          <FailingRecipientsTable recipients={recipients} aroundFork={forkInRange} />
        </div>
      )}
    </Container>
  );
}

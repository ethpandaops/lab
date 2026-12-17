import { type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { Stats } from '@/components/DataDisplay/Stats';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { SelectMenu } from '@/components/Forms/SelectMenu';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useTableBounds } from '@/hooks/useBounds';
import { useThemeColors } from '@/hooks/useThemeColors';
import { getDataVizColors } from '@/utils';
import { completeUtcDays, formatDayLabel, toUtcDate } from '@/utils/time';

import { ExecutionRequestsSkeleton } from './components/ExecutionRequestsSkeleton';
import { RejectedSendersTable } from './components/RejectedSendersTable';
import { REQUESTS_WINDOW_DAYS, REQUESTS_WINDOW_OPTIONS, type RequestsWindow } from './constants';
import { useExecutionRequests } from './hooks/useExecutionRequests';
import {
  REQUEST_TYPE_LABELS,
  REQUEST_TYPES,
  groupRejectedSenders,
  rejectionReasonLabel,
  summarizeOutcomes,
  type RequestType,
} from '@/pages/ethereum/validators/utils/execution-requests';

const TYPE_OPTIONS = REQUEST_TYPES.map(type => ({ value: type, label: REQUEST_TYPE_LABELS[type] }));

/**
 * Exit, partial withdrawal, consolidation and switch-to-compounding requests sent from the execution layer: how many
 * took effect, why the rest didn't per day, and who sent the ones that didn't.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/validators/execution-requests' });
  const window: RequestsWindow = search.t ?? '14d';
  const type: RequestType = search.type ?? 'exit_request';
  const setSearch = (next: { t?: RequestsWindow; type?: RequestType }): void => {
    navigate({
      to: '/ethereum/validators/execution-requests',
      search: { ...search, ...next },
      replace: true,
      resetScroll: false,
    });
  };

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette } = getDataVizColors();

  // The table has rows once CBT has processed an interval of it; until then the network has no data to show
  const bounds = useTableBounds('fct_execution_request_outcome_daily');
  const firstDay = bounds.data ? toUtcDate(bounds.data.min) : null;
  const days = firstDay ? completeUtcDays(REQUESTS_WINDOW_DAYS[window]).filter(day => day >= firstDay) : [];
  const requests = useExecutionRequests(days, days.length > 0);

  const summary = summarizeOutcomes(requests.daily, days);
  const senders = groupRejectedSenders(requests.rejected);
  const selected = summary[type];
  const labels = days.map(formatDayLabel);

  const noData = !bounds.isPending && !bounds.data;
  const isLoading = bounds.isPending || requests.isLoading;
  const error = bounds.error ? new Error('Could not load data coverage') : requests.error;

  return (
    <Container>
      <Header
        title="Execution requests"
        description="Exit, withdrawal and consolidation requests sent from the execution layer, and whether each took effect"
      />

      <SegmentedControl
        options={REQUESTS_WINDOW_OPTIONS}
        value={window}
        onChange={t => setSearch({ t })}
        ariaLabel="Time range"
        className="mb-6"
      />

      {error && <Alert variant="error" title="Could not load execution requests" description={error.message} />}
      {!error && noData && <Alert variant="info" title="No execution request data for this network" />}
      {!error && !noData && isLoading && <ExecutionRequestsSkeleton />}

      {!error && !noData && !isLoading && (
        <div className="flex flex-col gap-6">
          <Stats
            gridClassName="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
            stats={REQUEST_TYPES.map(t => ({
              id: t,
              name: REQUEST_TYPE_LABELS[t],
              value: `${summary[t].applied.toLocaleString()} of ${summary[t].sent.toLocaleString()}`,
              subtitle: 'took effect',
            }))}
          />

          <PopoutCard
            title="Requests per day"
            subtitle="By the day the beacon chain decided each one"
            anchorId="per-day"
            modalSize="full"
          >
            {({ inModal }) => (
              <div className="flex flex-col gap-3">
                <SelectMenu
                  value={type}
                  onChange={value => setSearch({ type: value as RequestType })}
                  options={TYPE_OPTIONS}
                  expandToFit
                />
                <MultiLineChart
                  series={[
                    {
                      name: 'Took effect',
                      data: selected.byDay.map(d => d.applied),
                      color: themeColors.success,
                      seriesType: 'bar',
                      stack: 'requests',
                    },
                    ...selected.reasons.map((reason, i) => ({
                      name: rejectionReasonLabel(reason),
                      data: selected.byDay.map(d => d.rejected[reason] ?? 0),
                      color: palette[(i + 2) % palette.length],
                      seriesType: 'bar' as const,
                      stack: 'requests',
                    })),
                  ]}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'Requests', min: 0 }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                />
                {selected.unknown > 0 && (
                  <p className="text-xs text-muted">
                    {`Outcome unclear for ${selected.unknown.toLocaleString()} of these requests. They count as sent, not as taking effect.`}
                  </p>
                )}
              </div>
            )}
          </PopoutCard>

          <RejectedSendersTable senders={senders} />
        </div>
      )}
    </Container>
  );
}

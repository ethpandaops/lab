import { type JSX } from 'react';
import { TabGroup, TabPanel, TabPanels } from '@headlessui/react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useTableBounds } from '@/hooks/useBounds';
import { useThemeColors } from '@/hooks/useThemeColors';
import { getDataVizColors } from '@/utils';
import { formatDayLabel } from '@/utils/time';

import { ExecutionRequestsSkeleton } from './components/ExecutionRequestsSkeleton';
import { RejectedSendersTable } from './components/RejectedSendersTable';
import { RequestTypeTabs } from './components/RequestTypeTabs';
import {
  REQUEST_TYPE_TABS,
  REQUESTS_WINDOW_DAYS,
  REQUESTS_WINDOW_OPTIONS,
  requestTypeOf,
  type RequestsWindow,
  type RequestTypeSlug,
} from './constants';
import { useExecutionRequests } from './hooks/useExecutionRequests';
import {
  REQUEST_TYPES,
  coveredDays,
  groupRejectedSenders,
  rejectionReasonColor,
  rejectionReasonLabel,
  summarizeOutcomes,
  type RequestType,
} from '@/pages/ethereum/validators/utils/execution-requests';

/**
 * Exit, partial withdrawal, consolidation and switch-to-compounding requests sent from the execution layer: how many of
 * each took effect, and for the type picked, why the rest didn't per day and who sent them.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/validators/execution-requests' });
  const window: RequestsWindow = search.t ?? '30d';
  const type: RequestType = requestTypeOf(search.type);
  const setSearch = (next: { t?: RequestsWindow; type?: RequestTypeSlug }): void => {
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
  const days = bounds.data ? coveredDays(REQUESTS_WINDOW_DAYS[window], bounds.data) : [];
  const requests = useExecutionRequests(days);

  const summary = summarizeOutcomes(requests.daily, days);
  const senders = groupRejectedSenders(requests.rejected);
  const labels = days.map(formatDayLabel);

  const error = bounds.error ? new Error('Could not load data coverage') : requests.error;
  const noData = !bounds.isPending && !error && days.length === 0;
  const isLoading = bounds.isPending || requests.isLoading;

  return (
    <Container>
      <Header
        title="Execution requests"
        description="Exit, partial withdrawal, consolidation and switch to 0x02 requests sent from the execution layer, and whether each took effect"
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
        <TabGroup
          selectedIndex={REQUEST_TYPES.indexOf(type)}
          onChange={index => setSearch({ type: REQUEST_TYPE_TABS[REQUEST_TYPES[index] ?? 'exit_request'].slug })}
        >
          <RequestTypeTabs counts={summary} />
          <TabPanels className="mt-6">
            {REQUEST_TYPES.map(panelType => {
              const selected = summary[panelType];
              return (
                <TabPanel key={panelType} className="flex flex-col gap-6">
                  <PopoutCard
                    title={`${REQUEST_TYPE_TABS[panelType].label} per day`}
                    subtitle="By the day the beacon chain decided each one"
                    anchorId="per-day"
                    modalSize="full"
                  >
                    {({ inModal }) => (
                      <MultiLineChart
                        series={[
                          {
                            name: 'Took effect',
                            data: selected.byDay.map(d => d.applied),
                            color: themeColors.success,
                            seriesType: 'bar',
                            stack: 'requests',
                          },
                          ...selected.reasons.map(reason => ({
                            name: rejectionReasonLabel(reason),
                            data: selected.byDay.map(d => d.rejected[reason] ?? 0),
                            color: rejectionReasonColor(reason, palette),
                            seriesType: 'bar' as const,
                            stack: 'requests',
                          })),
                          ...(selected.unknown
                            ? [
                                {
                                  name: 'Outcome unclear',
                                  data: selected.byDay.map(d => d.unknown),
                                  color: themeColors.muted,
                                  seriesType: 'bar' as const,
                                  stack: 'requests',
                                },
                              ]
                            : []),
                        ]}
                        xAxis={{ type: 'category', labels }}
                        yAxis={{ name: 'Requests', min: 0 }}
                        height={inModal ? 600 : 300}
                        showLegend
                        legendPosition="top"
                        enableDataZoom
                      />
                    )}
                  </PopoutCard>

                  <RejectedSendersTable
                    type={panelType}
                    senders={senders.filter(sender => sender.requestType === panelType)}
                  />
                </TabPanel>
              );
            })}
          </TabPanels>
        </TabGroup>
      )}
    </Container>
  );
}

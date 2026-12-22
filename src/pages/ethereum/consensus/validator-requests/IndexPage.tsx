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

import { ValidatorRequestsSkeleton } from './components/ValidatorRequestsSkeleton';
import { PendingConsolidationsCard } from './components/PendingConsolidationsCard';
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
 * Exits, partial withdrawals, consolidations, switches to compounding and deposits sent from the execution layer: how
 * many of each took effect, and for the type picked, why the rest didn't per day and who sent them. Consolidations also
 * show the queue they wait in.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/consensus/validator-requests' });
  const window: RequestsWindow = search.t ?? '30d';
  const type: RequestType = requestTypeOf(search.type);
  const setSearch = (next: { t?: RequestsWindow; type?: RequestTypeSlug }): void => {
    navigate({
      to: '/ethereum/consensus/validator-requests',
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
  const requests = useExecutionRequests(days, type);

  const summary = summarizeOutcomes(requests.daily, days);
  const senders = groupRejectedSenders(requests.rejected);
  const labels = days.map(formatDayLabel);

  const error = bounds.error ? new Error('Could not load data coverage') : requests.error;
  const noData = !bounds.isPending && !error && days.length === 0;
  const isLoading = bounds.isPending || requests.isLoading;

  return (
    <Container>
      <Header
        title="Validator Requests"
        description="Deposits, withdrawals, exits and consolidations sent from the execution layer, and whether each took effect"
      />

      <SegmentedControl
        options={REQUESTS_WINDOW_OPTIONS}
        value={window}
        onChange={t => setSearch({ t })}
        ariaLabel="Time range"
        className="mb-6"
      />

      {error && <Alert variant="error" title="Could not load validator requests" description={error.message} />}
      {!error && noData && <Alert variant="info" title="No validator requests on this network yet" />}
      {!error && !noData && isLoading && <ValidatorRequestsSkeleton />}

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
                  {selected.sent === 0 ? (
                    <Alert
                      variant="info"
                      title={`No ${REQUEST_TYPE_TABS[panelType].label.toLowerCase()} in this range`}
                    />
                  ) : (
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
                  )}

                  {panelType === 'consolidation' && <PendingConsolidationsCard days={days} />}

                  {selected.reasons.length > 0 && (
                    <RejectedSendersTable
                      type={panelType}
                      senders={senders.filter(sender => sender.requestType === panelType)}
                      isLoading={requests.isLoadingRejected}
                    />
                  )}
                </TabPanel>
              );
            })}
          </TabPanels>
        </TabGroup>
      )}
    </Container>
  );
}

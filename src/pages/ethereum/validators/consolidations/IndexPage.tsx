import { type JSX } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';

import { fctExecutionRequestOutcomeDailyServiceList } from '@/api/sdk.gen';
import type { FctExecutionRequestOutcomeDaily } from '@/api/types.gen';

import { MultiLineChart, type MarkLineConfig, type SeriesData } from '@/components/Charts/MultiLine';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useTableBounds } from '@/hooks/useBounds';
import { useForks } from '@/hooks/useForks';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { useConsolidationHistory } from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import { useCredentialHistory } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { useEntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';
import { TableFromNote } from '@/pages/ethereum/entities/components/TableFromNote';
import { coveredDays } from '@/pages/ethereum/validators/utils/execution-requests';
import {
  CREDENTIAL_LABELS,
  CREDENTIAL_TYPES,
  formatDayLabel,
  type CredentialType,
} from '@/pages/ethereum/validators/utils/overview';
import { epochToTimestamp, getDataVizColors } from '@/utils';
import { fetchAllPages } from '@/utils/api-pagination';
import { GLAMSTERDAM_RETRY } from '@/utils/glamsterdam';
import { currentUtcDate } from '@/utils/time';

import { ConsolidationsSkeleton } from './components/ConsolidationsSkeleton';
import { EntityCredentialsTable } from './components/EntityCredentialsTable';
import { CONSOLIDATIONS_WINDOW_DAYS, CONSOLIDATIONS_WINDOW_OPTIONS, type ConsolidationsWindow } from './constants';
import { dailyConsolidationChurnEth, rangeStartEpoch } from './utils/consolidations';

const HOURS_PER_EPOCH = 384 / 3_600;

const bar = (stack?: string): Partial<SeriesData> => ({ seriesType: 'bar', stack });

/**
 * Consolidations since Electra: how much stake sits on compounding credentials, how many validators consolidate
 * each day against the consolidation churn, how long the queue makes them wait, and each entity's validators by
 * credential type.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const search = useSearch({ from: '/ethereum/validators/consolidations' });
  const window: ConsolidationsWindow = search.t ?? 'all';

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette, DATA_COLORS } = getDataVizColors();
  const credentialColors: Record<CredentialType, string | undefined> = {
    '0x00': themeColors.muted,
    '0x01': palette[0],
    '0x02': palette[1],
  };

  const { currentNetwork } = useNetwork();
  const { allForks } = useForks();
  const electraEpoch = currentNetwork?.forks?.consensus?.electra?.epoch;
  const gloasEpoch = currentNetwork?.forks?.consensus?.gloas?.epoch ?? null;
  const fromEpoch =
    currentNetwork && electraEpoch !== undefined
      ? rangeStartEpoch(CONSOLIDATIONS_WINDOW_DAYS[window], electraEpoch, currentNetwork.genesis_time)
      : undefined;

  const credentials = useCredentialHistory(fromEpoch);
  const consolidations = useConsolidationHistory(fromEpoch);
  const first = credentials.days[0];
  const last = credentials.days.at(-1);
  const entities = useEntityCredentials(first?.day, last?.day);

  // Consolidation requests the beacon chain ignored, switches to compounding included, once the network has outcome data
  const outcomeBounds = useTableBounds('fct_execution_request_outcome_daily');
  const today = currentUtcDate();
  const rejected = useQuery({
    queryKey: ['validators', 'rejected-consolidation-requests', currentNetwork?.name, today],
    queryFn: ({ signal }) =>
      fetchAllPages<FctExecutionRequestOutcomeDaily>(
        fctExecutionRequestOutcomeDailyServiceList,
        {
          query: {
            day_start_date_ne: today,
            request_type_in_values: 'consolidation,switch_to_compounding',
            status_eq: 'rejected',
            order_by: 'day_start_date',
            page_size: 10_000,
          },
        },
        'fct_execution_request_outcome_daily',
        signal
      ),
    enabled: !!currentNetwork && !!outcomeBounds.data,
    retry: GLAMSTERDAM_RETRY,
  });
  // Counted over the range's days the outcome table covers in full; the note names a later start
  const outcomeDays = outcomeBounds.data && first && last ? coveredDays(null, outcomeBounds.data) : [];
  const countDays = outcomeDays.filter(day => day >= (first?.day ?? '') && day <= (last?.day ?? ''));
  const countFrom = countDays[0];
  const countTo = countDays.at(-1);
  const rejectedCount =
    outcomeBounds.data && countFrom && countTo && rejected.data
      ? rejected.data
          .filter(r => (r.day_start_date ?? '') >= countFrom && (r.day_start_date ?? '') <= countTo)
          .reduce((sum, r) => sum + (r.request_count ?? 0), 0)
      : null;
  const countSince = countFrom && first && countFrom > first.day ? ` since ${formatDayLabel(countFrom)}` : '';

  const error = credentials.error ?? consolidations.error ?? entities.error;
  const isLoading = !currentNetwork || credentials.isLoading || consolidations.isLoading || entities.isLoading;

  const days = credentials.days;
  const labels = days.map(d => formatDayLabel(d.day));
  const totalByDay = new Map(days.map(d => [d.day, d]));
  const consolidationDays = consolidations.days.filter(d => totalByDay.has(d.day));
  const consolidationLabels = consolidationDays.map(d => formatDayLabel(d.day));
  const capacity = (day: string): number | null => {
    const snapshot = totalByDay.get(day);
    return snapshot ? dailyConsolidationChurnEth(snapshot.totalStakeEth, snapshot.epoch, gloasEpoch) : null;
  };

  const average = (d: { totalStakeEth: number; activeCount: number }): number =>
    d.activeCount ? d.totalStakeEth / d.activeCount : 0;
  const windowLabel = first && last ? `${formatDayLabel(first.day)} to ${formatDayLabel(last.day)}` : '';

  const forkMarks = (dayList: string[], labelList: string[]): MarkLineConfig[] =>
    currentNetwork
      ? allForks
          .filter(f => f.name !== 'phase0')
          .flatMap(f => {
            const day = new Date(epochToTimestamp(f.epoch, currentNetwork.genesis_time) * 1000)
              .toISOString()
              .slice(0, 10);
            const idx = dayList.findIndex(d => d >= day);
            const dayLabel = labelList[idx];
            if (idx <= 0 || dayLabel === undefined) return [];
            return [
              {
                xValue: dayLabel,
                label: f.displayName,
                labelPosition: 'end' as const,
                color: DATA_COLORS.violet,
                lineStyle: 'dashed' as const,
                lineWidth: 1,
              },
            ];
          })
      : [];
  const dayMarks = forkMarks(
    days.map(d => d.day),
    labels
  );
  const consolidationMarks = forkMarks(
    consolidationDays.map(d => d.day),
    consolidationLabels
  );

  return (
    <Container>
      <Header
        title="Consolidations"
        description="Validators merging onto compounding (0x02) credentials, against the churn that paces them"
      />

      <SegmentedControl
        options={CONSOLIDATIONS_WINDOW_OPTIONS}
        value={window}
        onChange={value =>
          navigate({
            to: '/ethereum/validators/consolidations',
            search: { t: value },
            replace: true,
            resetScroll: false,
          })
        }
        ariaLabel="Time range"
        className="mb-6"
      />

      {error && <Alert variant="error" title="Could not load consolidations" description={error.message} />}
      {!error && isLoading && <ConsolidationsSkeleton />}
      {!error && !isLoading && (!first || !last) && (
        <Alert
          variant="info"
          title="No consolidation data for this network"
          description="Consolidations start at Electra; no complete day since then has been recorded."
        />
      )}

      {!error && !isLoading && first && last && (
        <div className="flex flex-col gap-10">
          <InspectSection
            title="Overview"
            meta={windowLabel}
            note={
              rejectedCount ? (
                <>
                  {`${rejectedCount.toLocaleString()} consolidation ${rejectedCount === 1 ? 'request' : 'requests'} didn't take effect${countSince}. `}
                  <Link
                    to="/ethereum/validators/execution-requests"
                    search={{ type: 'consolidation', t: window }}
                    className="text-primary hover:underline"
                  >
                    See why
                  </Link>
                </>
              ) : undefined
            }
          >
            <PopoutCard title="Stake by credential type" anchorId="credential-share" modalSize="full">
              {({ inModal }) => (
                <MultiLineChart
                  series={CREDENTIAL_TYPES.map(ct => ({
                    name: CREDENTIAL_LABELS[ct],
                    data: days.map(d =>
                      d.totalStakeEth ? Number(((d.byType[ct].stakeEth / d.totalStakeEth) * 100).toFixed(2)) : null
                    ),
                    color: credentialColors[ct],
                    stack: 'share',
                    showArea: true,
                    areaOpacity: 0.85,
                    lineWidth: 0,
                    showSymbol: false,
                  }))}
                  xAxis={{ type: 'category', labels }}
                  yAxis={{ name: 'Share of stake', min: 0, max: 100, formatter: v => `${v}%` }}
                  height={inModal ? 600 : 340}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  markLines={dayMarks}
                  syncGroup={inModal ? undefined : 'consolidations'}
                />
              )}
            </PopoutCard>

            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard
                title="Consolidations per day"
                subtitle="By the day they joined the queue"
                anchorId="consolidations-per-day"
                modalSize="full"
              >
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        name: 'Consolidations',
                        data: consolidationDays.map(d => d.queued),
                        color: palette[1],
                        ...bar('requests'),
                      },
                      {
                        name: 'Switches to 0x02',
                        data: consolidationDays.map(d => d.switches),
                        color: palette[10],
                        ...bar('requests'),
                      },
                    ]}
                    xAxis={{ type: 'category', labels: consolidationLabels }}
                    yAxis={{ name: 'Validators', min: 0 }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={consolidationMarks}
                  />
                )}
              </PopoutCard>

              <PopoutCard
                title="Consolidation churn per day"
                subtitle="Source balance queued against the limit"
                anchorId="churn"
                modalSize="full"
              >
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        name: 'Queued',
                        data: consolidationDays.map(d => Math.round(d.queuedEth)),
                        color: palette[1],
                        ...bar(),
                      },
                      {
                        name: 'Churn limit',
                        data: consolidationDays.map(d => capacity(d.day)),
                        color: themeColors.foreground,
                        showSymbol: false,
                        step: 'middle',
                      },
                    ]}
                    xAxis={{ type: 'category', labels: consolidationLabels }}
                    yAxis={{ name: 'ETH', min: 0 }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={consolidationMarks}
                  />
                )}
              </PopoutCard>
            </div>

            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard title="Pending consolidations" anchorId="queue" modalSize="full">
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        name: 'Queued ETH',
                        data: consolidationDays.map(d => (d.pendingEth === null ? null : Math.round(d.pendingEth))),
                        color: palette[1],
                        showArea: true,
                        areaOpacity: 0.3,
                        showSymbol: false,
                      },
                      {
                        name: 'Median wait',
                        data: consolidationDays.map(d =>
                          d.waitEpochsP50 === null ? null : Number((d.waitEpochsP50 * HOURS_PER_EPOCH).toFixed(1))
                        ),
                        color: themeColors.foreground,
                        yAxisIndex: 1,
                        showSymbol: false,
                      },
                      {
                        name: 'Longest wait',
                        data: consolidationDays.map(d =>
                          d.waitEpochsMax === null ? null : Number((d.waitEpochsMax * HOURS_PER_EPOCH).toFixed(1))
                        ),
                        color: themeColors.warning,
                        yAxisIndex: 1,
                        showSymbol: false,
                        lineStyle: 'dashed',
                      },
                    ]}
                    xAxis={{ type: 'category', labels: consolidationLabels }}
                    yAxis={{ name: 'Queued ETH', min: 0 }}
                    secondaryYAxis={{ name: 'Wait (hours)', min: 0 }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={consolidationMarks}
                  />
                )}
              </PopoutCard>

              <PopoutCard title="Validators and average balance" anchorId="validators" modalSize="full">
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        name: 'Active validators',
                        data: days.map(d => d.activeCount),
                        color: palette[0],
                        showSymbol: false,
                      },
                      {
                        name: 'Average balance',
                        data: days.map(d => Number(average(d).toFixed(2))),
                        color: palette[1],
                        yAxisIndex: 1,
                        showSymbol: false,
                      },
                    ]}
                    xAxis={{ type: 'category', labels }}
                    yAxis={{ name: 'Validators' }}
                    secondaryYAxis={{ name: 'ETH' }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={dayMarks}
                    syncGroup={inModal ? undefined : 'consolidations'}
                  />
                )}
              </PopoutCard>
            </div>
          </InspectSection>

          <div className="flex flex-col gap-4">
            <TableFromNote
              tables={['fct_validator_stake_by_entity_daily', 'fct_validator_consolidation_by_entity_daily']}
              rangeStart={first?.day}
            />
            <EntityCredentialsTable entities={entities.entities} range={window === 'all' ? 'since Electra' : window} />
          </div>
        </div>
      )}
    </Container>
  );
}

import { type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart, type MarkLineConfig, type SeriesData } from '@/components/Charts/MultiLine';
import { Stats } from '@/components/DataDisplay/Stats';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { useForks } from '@/hooks/useForks';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { useConsolidationHistory } from '@/pages/ethereum/validators/hooks/useConsolidationHistory';
import { useCredentialHistory } from '@/pages/ethereum/validators/hooks/useCredentialHistory';
import { useEntityCredentials } from '@/pages/ethereum/validators/hooks/useEntityCredentials';
import {
  CREDENTIAL_LABELS,
  CREDENTIAL_TYPES,
  formatCompact,
  formatDayLabel,
  type CredentialType,
} from '@/pages/ethereum/validators/utils/overview';
import { epochToTimestamp, getDataVizColors } from '@/utils';

import { ConsolidationsSkeleton } from './components/ConsolidationsSkeleton';
import { EntityCredentialsTable } from './components/EntityCredentialsTable';
import { CONSOLIDATIONS_WINDOW_DAYS, CONSOLIDATIONS_WINDOW_OPTIONS, type ConsolidationsWindow } from './constants';
import { dailyConsolidationChurnEth, formatWaitEpochs, rangeStartEpoch } from './utils/consolidations';

const HOURS_PER_EPOCH = 384 / 3_600;

const percent = (fraction: number): string => `${(fraction * 100).toFixed(1)}%`;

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

  const queuedEth = consolidationDays.reduce((sum, d) => sum + d.queuedEth, 0);
  const queuedCount = consolidationDays.reduce((sum, d) => sum + d.queued, 0);
  const capacityEth = consolidationDays.reduce((sum, d) => sum + (capacity(d.day) ?? 0), 0);
  const latestConsolidation = consolidationDays.at(-1);

  const share = (d: { byType: Record<CredentialType, { stakeEth: number }>; totalStakeEth: number }): number =>
    d.totalStakeEth ? d.byType['0x02'].stakeEth / d.totalStakeEth : 0;
  const average = (d: { totalStakeEth: number; activeCount: number }): number =>
    d.activeCount ? d.totalStakeEth / d.activeCount : 0;
  const from = (value: string): string | undefined => (first && first.day !== last?.day ? `From ${value}` : undefined);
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
          <InspectSection title="Overview" meta={windowLabel}>
            <Stats
              gridClassName="grid grid-cols-2 gap-px md:grid-cols-3 2xl:grid-cols-6"
              stats={[
                {
                  id: 'compounding-share',
                  name: 'Stake on 0x02',
                  value: percent(share(last)),
                  subtitle: from(percent(share(first))),
                },
                {
                  id: 'compounding-validators',
                  name: '0x02 validators',
                  value: last.byType['0x02'].count.toLocaleString(),
                  subtitle: from(first.byType['0x02'].count.toLocaleString()),
                },
                {
                  id: 'active',
                  name: 'Active validators',
                  value: last.activeCount.toLocaleString(),
                  subtitle: from(first.activeCount.toLocaleString()),
                },
                {
                  id: 'average',
                  name: 'Average balance',
                  value: `${average(last).toFixed(1)} ETH`,
                  subtitle: from(`${average(first).toFixed(1)} ETH`),
                },
                {
                  id: 'consolidations',
                  name: 'Consolidations',
                  value: queuedCount.toLocaleString(),
                  subtitle: `${formatCompact(queuedEth)} ETH`,
                },
                {
                  id: 'churn-used',
                  name: 'Consolidation churn used',
                  value: capacityEth ? percent(queuedEth / capacityEth) : '-',
                },
              ]}
            />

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
              <PopoutCard
                title="Pending consolidations"
                subtitle={
                  latestConsolidation?.waitEpochsP50 != null
                    ? `Median wait on the latest day: ${formatWaitEpochs(latestConsolidation.waitEpochsP50)}`
                    : undefined
                }
                anchorId="queue"
                modalSize="full"
              >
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

          <EntityCredentialsTable entities={entities.entities} range={window === 'all' ? 'since Electra' : window} />
        </div>
      )}
    </Container>
  );
}

import { type JSX, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/Layout/Card';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { Stats } from '@/components/DataDisplay/Stats';
import { StackedBar } from '@/components/Charts/StackedBar';
import { MultiLineChart } from '@/components/Charts/MultiLine';
import type { MarkLineConfig, SeriesData } from '@/components/Charts/MultiLine';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Toggle } from '@/components/Forms/Toggle';
import { useForks } from '@/hooks/useForks';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import { epochToTimestamp, getDataVizColors } from '@/utils';
import { fctProposerRewardDailyServiceListOptions } from '@/api/@tanstack/react-query.gen';
import { buildProposerRewardChartConfig } from '@/pages/ethereum/consensus/overview/overview.utils';
import { Alert } from '@/components/Feedback/Alert';
import { InspectSection, RequestFees, ValidatorsSkeleton } from './components';
import { useOverviewData } from './hooks/useOverviewData';
import type { OverviewPeriod } from './hooks/useOverviewData';
import {
  CREDENTIAL_LABELS,
  CREDENTIAL_TYPES,
  formatCompact,
  formatDayLabel,
  lowestSince,
  OVERVIEW_WINDOW_OPTIONS,
  type CredentialType,
  type OverviewWindow,
} from './utils/overview';
import { weekStartOf } from './utils/week';
import { currentUtcDate, formatWeekRange } from '@/utils/time';

const EB_BUCKETS: { label: string; min: number; max: number }[] = [
  { label: '<32', min: 0, max: 31 },
  { label: '32', min: 32, max: 32 },
  { label: '33–63', min: 33, max: 63 },
  { label: '64–127', min: 64, max: 127 },
  { label: '128–255', min: 128, max: 255 },
  { label: '256–511', min: 256, max: 511 },
  { label: '512–1023', min: 512, max: 1023 },
  { label: '1024–2047', min: 1024, max: 2047 },
  { label: '2048', min: 2048, max: 2048 },
];

const area = (stack: string): Partial<SeriesData> => ({
  stack,
  showArea: true,
  areaOpacity: 0.85,
  lineWidth: 0,
  showSymbol: false,
});

const bar = (stack: string): Partial<SeriesData> => ({ stack, seriesType: 'bar' });

const formatEth = (v: number): string => `${formatCompact(v)} ETH`;

/** Average effective balance of the period's active validators, in ETH; null without any */
const averageBalanceEth = (d: OverviewPeriod): number | null => {
  const count = CREDENTIAL_TYPES.reduce((a, ct) => a + d.credential[ct].count, 0);
  const stake = CREDENTIAL_TYPES.reduce((a, ct) => a + d.credential[ct].effectiveBalanceEth, 0);
  return count ? Number((stake / count).toFixed(2)) : null;
};

/** True when the operations table covers the period */
const hasOps = (d: OverviewPeriod): boolean => Object.keys(d.ops).length > 0;

/** An operation's count for the period; null when the operations table doesn't cover it */
const opCount = (d: OverviewPeriod, name: string): number | null => (hasOps(d) ? (d.ops[name]?.count ?? 0) : null);

/** ETH in minus ETH out for the period, rounded; null when the operations table doesn't cover it */
const flow = (d: OverviewPeriod, ins: string[], outs: string[]): number | null => {
  if (!hasOps(d)) return null;
  const total = (names: string[]): number => names.reduce((a, n) => a + (d.ops[n]?.amountEth ?? 0), 0);
  return Math.round(total(ins) - total(outs));
};

/**
 * Network-wide validator overview: validator set size, stake by withdrawal credential type, queues,
 * operations, rewards and duty performance.
 */
export function OverviewTab(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/validators/' });
  const search = useSearch({ from: '/ethereum/validators/' });
  const window: OverviewWindow = search.t ?? 'all';
  const [showForks, setShowForks] = useState(true);
  const [ebMode, setEbMode] = useState<'stake' | 'validators'>('stake');
  const [mixMode, setMixMode] = useState<'stake' | 'validators'>('stake');

  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette, DATA_COLORS } = getDataVizColors();
  const credentialColors: Record<CredentialType, string | undefined> = {
    '0x00': themeColors.muted,
    '0x01': palette[0],
    '0x02': palette[1],
  };

  const { period, periods: days, current, snapshot, isLoading, error } = useOverviewData(window);
  const weekly = period === 'week';
  const labels = days.map(d => formatDayLabel(d.day));
  const snapshotDays = current ? [...days, current] : days;
  const snapshotLabels = snapshotDays.map(d => formatDayLabel(d.day));
  const tooltipLabels = (list: OverviewPeriod[]): string[] | undefined =>
    weekly ? list.map(d => formatWeekRange(d.day, { to: snapshot?.day })) : undefined;
  const perPeriod = weekly ? 'per week' : 'per day';
  // Some tables start inside long windows; say where, rather than leave the early periods blank
  const dataStart = (has: (d: OverviewPeriod) => boolean): string | undefined => {
    const first = days.find(has)?.day;
    if (!first || first === days[0]?.day) return undefined;
    const date = new Date(`${first}T00:00:00Z`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return `Data starts ${date}`;
  };
  const opsStart = dataStart(hasOps);

  // --- Fork marks: nearest label on or after each fork ---
  const { allForks } = useForks();
  const { currentNetwork } = useNetwork();
  const forkMarks = (dayList: string[], labelList: string[]): MarkLineConfig[] => {
    if (!showForks || !currentNetwork) return [];
    return allForks
      .filter(f => f.name !== 'phase0')
      .flatMap(f => {
        const day = new Date(epochToTimestamp(f.epoch, currentNetwork.genesis_time) * 1000).toISOString().slice(0, 10);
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
      });
  };
  const periodForkMarks = forkMarks(
    days.map(d => d.day),
    labels
  );
  const snapshotForkMarks = forkMarks(
    snapshotDays.map(d => d.day),
    snapshotLabels
  );

  // --- Latest snapshot ---
  const activeByType =
    snapshot?.byType ??
    (Object.fromEntries(CREDENTIAL_TYPES.map(ct => [ct, { count: 0, stake: 0 }])) as Record<
      CredentialType,
      { count: number; stake: number }
    >);
  const activeCount = CREDENTIAL_TYPES.reduce((a, ct) => a + activeByType[ct].count, 0);
  const activeStake = CREDENTIAL_TYPES.reduce((a, ct) => a + activeByType[ct].stake, 0);
  // Weeks before the snapshot's, across all history, so the range control doesn't change it
  const lowDay = snapshot?.activeHistory
    ? lowestSince(
        snapshot.activeHistory
          .filter(h => h.day < weekStartOf(snapshot.day))
          .map(h => ({ day: h.day, value: h.active })),
        activeCount
      )
    : null;
  const queue = snapshot?.queue;
  const entryEth = queue
    ? ((queue.activation_queue_effective_balance ?? 0) + (queue.pending_deposit_amount ?? 0)) / 1e9
    : null;
  const exitEth = queue ? (queue.exit_queue_effective_balance ?? 0) / 1e9 : null;

  // MEV relay reward per canonical MEV block: one row per day, plotted on its own daily axis
  const dailyQuery = { day_start_date_ne: currentUtcDate(), order_by: 'day_start_date desc', page_size: 10_000 };
  const proposerReward = useQuery(fctProposerRewardDailyServiceListOptions({ query: dailyQuery }));
  const firstDay = days[0]?.day ?? '';
  const rewardRows = (proposerReward.data?.fct_proposer_reward_daily ?? [])
    .filter(r => (r.day_start_date ?? '') >= firstDay)
    .sort((a, b) => (a.day_start_date ?? '').localeCompare(b.day_start_date ?? ''));
  const rewardDays = rewardRows.map(r => r.day_start_date ?? '');
  const rewardChart = buildProposerRewardChartConfig(rewardRows, rewardDays, true);
  const rewardForkMarks = forkMarks(rewardDays, rewardChart.labels);
  // The reward table starts inside long windows; weekly windows start on a Monday, so allow a week's slack
  const rewardStart =
    rewardDays[0] && firstDay && Date.parse(rewardDays[0]) - Date.parse(firstDay) > 7 * 86_400_000
      ? new Date(`${rewardDays[0]}T00:00:00Z`).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          timeZone: 'UTC',
        })
      : undefined;

  const rangeControls = (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted">Forks</span>
        <Toggle checked={showForks} onChange={setShowForks} size="small" />
      </div>
      <SegmentedControl
        options={OVERVIEW_WINDOW_OPTIONS}
        value={window}
        onChange={value => navigate({ search: prev => ({ ...prev, t: value }), replace: true, resetScroll: false })}
        ariaLabel="Time window"
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <RequestFees isLinked />
      {error && <Alert variant="error" title="Could not load validator data" description={error.message} />}
      {!error && isLoading && <ValidatorsSkeleton />}
      {!error && !isLoading && !snapshot && (
        <Alert
          variant="info"
          title="No validator data yet"
          description="No complete day of validator data has been recorded for this network."
        />
      )}

      {!error && !isLoading && snapshot && (
        <div className="flex flex-col gap-10">
          <InspectSection
            title="Latest day"
            meta={snapshot.day}
            actions={
              currentNetwork?.name !== 'mainnet' && (
                <Link
                  to="/ethereum/validators/inspect"
                  className="rounded-xs border border-primary bg-primary-10 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary-20"
                >
                  Inspect validators
                </Link>
              )
            }
          >
            <Stats
              gridClassName="grid grid-cols-2 gap-px md:grid-cols-3 2xl:grid-cols-6"
              stats={[
                {
                  id: 'active',
                  name: 'Active validators',
                  value: activeCount.toLocaleString(),
                  subtitle: lowDay
                    ? `Lowest since ${new Date(`${lowDay}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`
                    : undefined,
                },
                {
                  id: 'stake',
                  name: 'Staked',
                  value: formatEth(activeStake),
                  subtitle: 'Effective balance',
                },
                {
                  id: 'compounding',
                  name: 'Compounding (0x02)',
                  value: activeByType['0x02'].count.toLocaleString(),
                  subtitle: `${((activeByType['0x02'].stake / activeStake) * 100).toFixed(1)}% of stake`,
                },
                {
                  id: 'avg-eb',
                  name: 'Avg effective balance',
                  value: `${(activeStake / activeCount).toFixed(1)} ETH`,
                },
                {
                  id: 'entry',
                  name: 'Entry queue',
                  value: entryEth === null ? '—' : formatEth(entryEth),
                  subtitle: 'Includes pending top-ups',
                },
                {
                  id: 'exit',
                  name: 'Exit queue',
                  value: exitEth === null ? '—' : formatEth(exitEth),
                },
              ]}
            />

            <Card
              title="Credential mix"
              actions={
                <SegmentedControl
                  options={[
                    { value: 'stake', label: 'Stake' },
                    { value: 'validators', label: 'Validators' },
                  ]}
                  value={mixMode}
                  onChange={setMixMode}
                  ariaLabel="Credential mix measure"
                />
              }
            >
              <StackedBar
                segments={CREDENTIAL_TYPES.map(ct => ({
                  name: CREDENTIAL_LABELS[ct],
                  value: mixMode === 'stake' ? activeByType[ct].stake : activeByType[ct].count,
                  color: credentialColors[ct],
                }))}
                showPercentages
                showLegend
                valueFormatter={v => (mixMode === 'stake' ? formatEth(v) : formatCompact(v))}
              />
            </Card>

            <PopoutCard
              title="Effective balance distribution"
              anchorId="effective-balance-distribution"
              modalSize="full"
              headerActions={
                <SegmentedControl
                  options={[
                    { value: 'stake', label: 'Stake' },
                    { value: 'validators', label: 'Validators' },
                  ]}
                  value={ebMode}
                  onChange={setEbMode}
                  ariaLabel="Distribution measure"
                />
              }
            >
              {({ inModal }) => (
                <MultiLineChart
                  series={CREDENTIAL_TYPES.map(ct => ({
                    name: CREDENTIAL_LABELS[ct],
                    data: EB_BUCKETS.map(b =>
                      snapshot.histogram
                        .filter(
                          h =>
                            h.credential_type === ct &&
                            (h.effective_balance_eth ?? 0) >= b.min &&
                            (h.effective_balance_eth ?? 0) <= b.max
                        )
                        .reduce(
                          (a, h) =>
                            a +
                            (ebMode === 'stake'
                              ? (h.validator_count ?? 0) * (h.effective_balance_eth ?? 0)
                              : (h.validator_count ?? 0)),
                          0
                        )
                    ),
                    color: credentialColors[ct],
                    ...bar('eb'),
                  }))}
                  xAxis={{ type: 'category', labels: EB_BUCKETS.map(b => b.label), interval: 0 }}
                  yAxis={{ name: ebMode === 'stake' ? 'ETH' : 'Validators', min: 0 }}
                  height={inModal ? 600 : 300}
                  showLegend
                  legendPosition="top"
                />
              )}
            </PopoutCard>
          </InspectSection>

          <InspectSection title="History" actions={rangeControls}>
            <PopoutCard title="Stake by credential type" anchorId="stake-by-credential" modalSize="full">
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    ...CREDENTIAL_TYPES.map(ct => ({
                      name: CREDENTIAL_LABELS[ct],
                      data: snapshotDays.map(d => Math.round(d.credential[ct].effectiveBalanceEth)),
                      color: credentialColors[ct],
                      ...area('stake'),
                    })),
                    {
                      name: 'Active validators',
                      data: snapshotDays.map(d => Math.round(d.status.active)),
                      color: themeColors.foreground,
                      yAxisIndex: 1,
                      showSymbol: false,
                    },
                  ]}
                  xAxis={{ type: 'category', labels: snapshotLabels, tooltipLabels: tooltipLabels(snapshotDays) }}
                  yAxis={{ name: 'Staked ETH', min: 0 }}
                  secondaryYAxis={{ name: 'Active validators', min: 0 }}
                  height={inModal ? 600 : 380}
                  showLegend
                  legendPosition="top"
                  enableDataZoom
                  markLines={snapshotForkMarks}
                  syncGroup={inModal ? undefined : 'validators-overview'}
                />
              )}
            </PopoutCard>

            <PopoutCard title="Average effective balance" anchorId="average-balance" modalSize="full">
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Average effective balance',
                      data: snapshotDays.map(d => averageBalanceEth(d)),
                      color: palette[1],
                      showSymbol: false,
                    },
                  ]}
                  xAxis={{ type: 'category', labels: snapshotLabels, tooltipLabels: tooltipLabels(snapshotDays) }}
                  yAxis={{ name: 'ETH', min: 'dataMin' }}
                  height={inModal ? 600 : 240}
                  // Lines the plot up with the two-axis chart above
                  grid={inModal ? undefined : { left: 52, right: 56, top: 32, bottom: 28 }}
                  enableDataZoom
                  markLines={snapshotForkMarks}
                  syncGroup={inModal ? undefined : 'validators-overview'}
                />
              )}
            </PopoutCard>

            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard title="Validators by status" anchorId="validators-by-status" modalSize="full">
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        // `active` already counts validators that are exiting; they stack on top
                        name: 'Active (not exiting)',
                        data: snapshotDays.map(d => Math.round(d.status.active - d.status.exiting)),
                        color: themeColors.success,
                        ...area('status'),
                      },
                      {
                        name: 'Exiting',
                        data: snapshotDays.map(d => Math.round(d.status.exiting)),
                        color: themeColors.warning,
                        ...area('status'),
                      },
                      {
                        name: 'Pending',
                        data: snapshotDays.map(d => Math.round(d.status.pending)),
                        color: palette[0],
                        ...area('status'),
                      },
                      {
                        name: 'Exited',
                        initiallyVisible: false,
                        data: snapshotDays.map(d => Math.round(d.status.exited)),
                        color: themeColors.muted,
                        showSymbol: false,
                        lineStyle: 'dashed',
                      },
                    ]}
                    xAxis={{ type: 'category', labels: snapshotLabels, tooltipLabels: tooltipLabels(snapshotDays) }}
                    yAxis={{ name: 'Validators', min: 0 }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={snapshotForkMarks}
                    syncGroup={inModal ? undefined : 'validators-overview'}
                  />
                )}
              </PopoutCard>

              <PopoutCard
                title="Entry and exit queues"
                subtitle="Entry includes pending top-ups. Partial withdrawals use the exit churn"
                anchorId="queues"
                modalSize="full"
              >
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        name: 'Entry',
                        data: snapshotDays.map(d =>
                          d.activationQueueEth === null ? null : Math.round(d.activationQueueEth)
                        ),
                        color: themeColors.success,
                        showArea: true,
                        areaOpacity: 0.3,
                        showSymbol: false,
                      },
                      {
                        name: 'Exit',
                        data: snapshotDays.map(d => (d.exitQueueEth === null ? null : -Math.round(d.exitQueueEth))),
                        color: themeColors.danger,
                        showArea: true,
                        areaOpacity: 0.3,
                        showSymbol: false,
                      },
                      {
                        name: 'Partial withdrawals',
                        data: snapshotDays.map(d =>
                          d.partialWithdrawalQueueEth === null ? null : -Math.round(d.partialWithdrawalQueueEth)
                        ),
                        color: themeColors.warning,
                        showSymbol: false,
                        lineStyle: 'dashed',
                      },
                    ]}
                    xAxis={{ type: 'category', labels: snapshotLabels, tooltipLabels: tooltipLabels(snapshotDays) }}
                    yAxis={{ name: 'Queued ETH', formatter: v => formatCompact(Math.abs(v)) }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={snapshotForkMarks}
                    syncGroup={inModal ? undefined : 'validators-overview'}
                  />
                )}
              </PopoutCard>
            </div>

            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard
                title={`Validator operations ${perPeriod}`}
                subtitle={opsStart}
                anchorId="operations"
                modalSize="full"
              >
                {({ inModal }) => (
                  <MultiLineChart
                    series={(
                      [
                        ['New deposits', d => opCount(d, 'deposit'), palette[0]],
                        ['Top-ups', d => opCount(d, 'top_up'), palette[4]],
                        ['Consolidations', d => opCount(d, 'consolidation'), palette[1]],
                        ['Switch to 0x02', d => opCount(d, 'switch_to_compounding'), palette[10]],
                        ['Partial withdrawal requests', d => opCount(d, 'withdrawal_request'), palette[2]],
                        ['Exit requests (EL)', d => opCount(d, 'exit_request'), palette[6]],
                        ['Voluntary exits', d => opCount(d, 'voluntary_exit'), palette[3]],
                      ] as [string, (d: OverviewPeriod) => number | null, string][]
                    ).map(([name, pick, color]) => ({
                      name,
                      data: days.map(pick),
                      color,
                      ...bar('ops'),
                    }))}
                    xAxis={{ type: 'category', labels, tooltipLabels: tooltipLabels(days) }}
                    yAxis={{ name: 'Operations', min: 0 }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={periodForkMarks}
                  />
                )}
              </PopoutCard>

              <PopoutCard title={`ETH in and out ${perPeriod}`} subtitle={opsStart} anchorId="flows" modalSize="full">
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        name: 'Deposited',
                        data: days.map(d => flow(d, ['deposit', 'top_up'], [])),
                        color: themeColors.success,
                        ...bar('flows'),
                      },
                      {
                        name: 'Reward skims',
                        data: days.map(d => flow(d, [], ['withdrawal_partial'])),
                        color: palette[2],
                        ...bar('flows'),
                      },
                      {
                        name: 'Full withdrawals',
                        data: days.map(d => flow(d, [], ['withdrawal_full'])),
                        color: themeColors.danger,
                        ...bar('flows'),
                      },
                      {
                        name: 'Net',
                        data: days.map(d => flow(d, ['deposit', 'top_up'], ['withdrawal_partial', 'withdrawal_full'])),
                        color: themeColors.foreground,
                        showSymbol: false,
                      },
                    ]}
                    xAxis={{ type: 'category', labels, tooltipLabels: tooltipLabels(days) }}
                    yAxis={{ name: 'ETH' }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={periodForkMarks}
                  />
                )}
              </PopoutCard>
            </div>

            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard
                title={`Consensus rewards ${perPeriod}`}
                subtitle={dataStart(d => d.rewards !== null)}
                anchorId="rewards"
                modalSize="full"
              >
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        name: 'Attestations',
                        data: days.map(d => (d.rewards ? Math.round(d.rewards.attestationEth) : null)),
                        color: palette[0],
                        ...bar('rewards'),
                      },
                      {
                        name: 'Proposals',
                        data: days.map(d => (d.rewards ? Math.round(d.rewards.proposerEth) : null)),
                        color: palette[7],
                        ...bar('rewards'),
                      },
                      {
                        name: 'Sync committee',
                        data: days.map(d => (d.rewards ? Math.round(d.rewards.syncEth) : null)),
                        color: palette[4],
                        ...bar('rewards'),
                      },
                      {
                        name: 'Penalties',
                        data: days.map(d => (d.rewards ? -Math.round(d.rewards.penaltiesEth) : null)),
                        color: themeColors.danger,
                        ...bar('rewards'),
                      },
                      {
                        name: 'APR',
                        data: days.map(d => {
                          const stake = CREDENTIAL_TYPES.reduce((a, ct) => a + d.credential[ct].effectiveBalanceEth, 0);
                          if (!d.rewards?.dayCount || !stake) return null;
                          const r =
                            d.rewards.attestationEth +
                            d.rewards.proposerEth +
                            d.rewards.syncEth -
                            d.rewards.penaltiesEth;
                          return Number(((((r / d.rewards.dayCount) * 365) / stake) * 100).toFixed(2));
                        }),
                        color: themeColors.foreground,
                        yAxisIndex: 1,
                        showSymbol: false,
                      },
                    ]}
                    xAxis={{ type: 'category', labels, tooltipLabels: tooltipLabels(days) }}
                    yAxis={{ name: 'ETH' }}
                    secondaryYAxis={{ name: 'APR', formatter: v => `${v}%` }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={periodForkMarks}
                  />
                )}
              </PopoutCard>

              <PopoutCard
                title="Proposer reward (MEV relay)"
                subtitle={`Per canonical MEV block, per day${rewardStart ? `. Data starts ${rewardStart}` : ''}`}
                anchorId="proposer-reward"
                modalSize="full"
              >
                {({ inModal }) => (
                  <MultiLineChart
                    series={rewardChart.series}
                    xAxis={{ type: 'category', labels: rewardChart.labels }}
                    yAxis={{ name: 'Reward (ETH)', min: 0 }}
                    height={inModal ? 600 : 280}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    markLines={rewardForkMarks}
                    syncGroup={inModal ? undefined : 'validators-overview'}
                  />
                )}
              </PopoutCard>
            </div>
          </InspectSection>
        </div>
      )}
    </div>
  );
}

import { useMemo, type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { Stats } from '@/components/DataDisplay/Stats';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Card } from '@/components/Layout/Card';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { Table } from '@/components/Lists/Table';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import { entityGroupOf } from '@/pages/ethereum/clients/utils/client-share';
import { AGGREGATE_ENTITIES } from '@/pages/ethereum/entities/constants';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { formatWaitEpochs } from '@/pages/ethereum/validators/consolidations/utils/consolidations';
import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { epochToTimestamp, getDataVizColors } from '@/utils';
import { consolidationChurnEth, EPOCHS_PER_DAY } from '@/utils/churn';

import { FullyCompoundingTable } from './components/FullyCompoundingTable';
import { ReadinessSkeleton } from './components/ReadinessSkeleton';
import { ReadinessVerdict } from './components/ReadinessVerdict';
import { RemainingStakeTable } from './components/RemainingStakeTable';
import {
  ACDT_106_ESTIMATES,
  ACDT_106_URL,
  DEFAULT_READINESS_RANGE,
  PQ_COMMITTEES_PER_SLOT,
  READINESS_RANGE_OPTIONS,
  type ReadinessRange,
} from './constants';
import { useReadinessData } from './hooks/useReadinessData';
import { churnCapacity } from './utils/capacity';
import { crossing, crossingAtPace, fullChurnPath, SHARE_TARGETS, type SharePoint } from './utils/projection';
import { entitiesToReach, fullyCompounding, movedByEntity, remainingStake } from './utils/remaining';
import { checkSchedule, formatSpan } from './utils/verdict';

const DAY = 86_400;
const SLOTS_PER_EPOCH = 32;
const HORIZON_DAYS = 3 * 365;
/** Bookings beyond this run off the chart, so one heavy day doesn't flatten the rest */
const BOOKED_AXIS_CAP = 2;

/** How column headers and stat labels name each range */
const RANGE_SHORT: Record<ReadinessRange, string> = {
  '30d': '30d',
  '90d': '90d',
  '1y': '1y',
  all: 'since Electra',
};
/** How column headers and legends name each range's pace */
const RANGE_PACE_SHORT: Record<ReadinessRange, string> = {
  '30d': '30d pace',
  '90d': '90d pace',
  '1y': '1y pace',
  all: 'pace since Electra',
};
/** How sentences name each range's pace */
const RANGE_PACE: Record<ReadinessRange, string> = {
  '30d': "the last 30 days' pace",
  '90d': "the last 90 days' pace",
  '1y': "the last year's pace",
  all: 'the pace since Electra',
};
/** How sentences name each range */
const RANGE_WORDS: Record<ReadinessRange, string> = {
  '30d': 'the last 30 days',
  '90d': 'the last 90 days',
  '1y': 'the last year',
  all: 'everything since Electra',
};

const percent = (fraction: number, digits = 1): string => `${(fraction * 100).toFixed(digits)}%`;
const points = (fraction: number, digits = 1): string =>
  `${fraction > 0 ? '+' : ''}${(fraction * 100).toFixed(digits)} pp`;
const formatDate = (seconds: number): string =>
  new Date(seconds * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
const toChart = ([seconds, share]: SharePoint): [number, number] => [seconds, Number((share * 100).toFixed(2))];

/**
 * Whether the validator set will be ready for post-quantum signatures: why stake has to move onto compounding
 * credentials, whether it is on track for the dates estimated at ACDT #106, whether the consolidation churn or the
 * stakers set the pace, how large committees would be, and who still has stake to move. Everything follows the range.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const range: ReadinessRange = useSearch({ from: '/ethereum/post-quantum/readiness' }).t ?? DEFAULT_READINESS_RANGE;
  const { currentNetwork } = useNetwork();
  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette, DATA_COLORS } = getDataVizColors();
  const data = useReadinessData(range);
  const { history, gloas, genesisTime } = data;
  const estimates = currentNetwork ? ACDT_106_ESTIMATES[currentNetwork.name] : undefined;
  const first = history[0];
  const last = history.at(-1);

  const model = useMemo(() => {
    if (!first || !last) return null;
    const share = (d: typeof first): number => (d.totalStakeEth ? d.byType['0x02'].stakeEth / d.totalStakeEth : 0);
    const compoundingEth = last.byType['0x02'].stakeEth;
    const totalEth = last.totalStakeEth;
    const fromSeconds = epochToTimestamp(first.epoch, genesisTime);
    const toSeconds = epochToTimestamp(last.epoch, genesisTime);
    const paceDays = (toSeconds - fromSeconds) / DAY;
    const pace = paceDays > 0 ? (share(last) - share(first)) / paceDays : 0;
    const gloasSeconds = gloas ? epochToTimestamp(gloas.epoch, genesisTime) : null;
    const top = SHARE_TARGETS.at(-1)?.share ?? 0.9;
    const churnPath = fullChurnPath({ seconds: toSeconds, compoundingEth, totalEth }, gloasSeconds, top);
    const targets = SHARE_TARGETS.map(target => ({
      ...target,
      remainingEth: Math.max(0, target.share * totalEth - compoundingEth),
      atPace: crossingAtPace([toSeconds, share(last)], pace, target.share),
      atChurn: crossing(churnPath, target.share),
    }));
    const schedule = estimates
      ? checkSchedule(targets, Object.fromEntries(Object.entries(estimates).map(([label, e]) => [label, e.day])), {
          seconds: toSeconds,
          share: share(last),
        })
      : [];
    const topTarget = targets.at(-1);
    const estimateEnd = Math.max(0, ...schedule.map(c => Date.parse(`${c.due}T00:00:00Z`) / 1000));
    const end = Math.min(
      toSeconds + HORIZON_DAYS * DAY,
      Math.max(topTarget?.atPace ?? Infinity, topTarget?.atChurn ?? 0, estimateEnd) + 30 * DAY
    );
    const paceEnd = topTarget?.atPace ?? end;
    return {
      share: share(last),
      startShare: share(first),
      compoundingEth,
      startNotCompoundingEth: first.totalStakeEth - first.byType['0x02'].stakeEth,
      totalEth,
      pace,
      fromSeconds,
      toSeconds,
      gloasSeconds,
      churnPath,
      targets,
      schedule,
      end,
      pacePath: [
        [toSeconds, share(last)],
        [paceEnd, Math.min(1, share(last) + (pace * (paceEnd - toSeconds)) / DAY)],
      ] as SharePoint[],
    };
  }, [first, last, gloas, genesisTime, estimates]);

  const capacity = useMemo(
    () => churnCapacity(data.consolidations, history, data.moves, gloas?.epoch ?? null),
    [data.consolidations, history, data.moves, gloas]
  );
  const remaining = useMemo(
    () =>
      model && first && last
        ? remainingStake(
            data.entities,
            movedByEntity(data.moves, first.day, last.day, entity => entityGroupOf(entity) ?? entity),
            model.compoundingEth,
            model.totalEth,
            AGGREGATE_ENTITIES,
            model.fromSeconds,
            model.toSeconds
          )
        : { rows: [], aggregateEth: 0 },
    [data.entities, data.moves, model, first, last]
  );

  const fully = useMemo(() => fullyCompounding(data.sinceElectra, AGGREGATE_ENTITIES), [data.sinceElectra]);
  const fullyStakeEth = fully.reduce((sum, r) => sum + r.stakeEth, 0);

  const latestWait = [...capacity.days].reverse().find(d => d.waitDays !== null);
  const atCapacity = (latestWait?.waitDays ?? 0) > 1;
  const unusedEth = Math.max(0, capacity.limitEth - capacity.movedEth);
  const capacityLabels = capacity.days.map(d => formatDayLabel(d.day));
  const windowLabel = first && last ? `${formatDayLabel(first.day)} to ${formatDayLabel(last.day)}` : '';
  const glamsterdamLabel = gloas?.penciledIn ? 'Glamsterdam (penciled in)' : 'Glamsterdam';
  const firstLate = model?.schedule.find(c => c.daysLate === null || c.daysLate > 0);
  const onTrack = model ? model.schedule.length > 0 && !firstLate : false;
  const headline = firstLate ?? model?.schedule[0];

  return (
    <Container>
      <Header
        title="Post-quantum readiness"
        description="Whether enough stake will be on compounding credentials by the post-quantum fork"
      />

      <div className="mb-6 flex max-w-4xl flex-col gap-2 text-sm/6 text-foreground">
        <p>
          The post-quantum consensus proposal (
          <a href="https://eips.ethereum.org/EIPS/eip-8530" className="text-primary hover:underline">
            EIP-8530
          </a>
          ) swaps BLS signatures for hash-based ones, which can&apos;t be added together. Each committee&apos;s votes
          are proven into one aggregate instead, and every validator adds work to that proof, so the fewer validators
          there are, the cheaper and safer the switch.
        </p>
        <p>
          Compounding (0x02) validators hold up to 2,048 ETH, so the same stake on 0x02 needs far fewer of them. Only
          0x02 validators can register a post-quantum key (
          <a href="https://eips.ethereum.org/EIPS/eip-8483" className="text-primary hover:underline">
            EIP-8483
          </a>
          ), and validators without one exit at the fork.
        </p>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <SegmentedControl
          options={READINESS_RANGE_OPTIONS}
          value={range}
          onChange={value =>
            navigate({
              to: '/ethereum/post-quantum/readiness',
              search: { t: value },
              replace: true,
              resetScroll: false,
            })
          }
          ariaLabel="Time range"
        />
        {first && last && (
          <p className="text-xs/5 text-muted">
            Stake on {formatDayLabel(last.day)}; pace, churn use and moves since {formatDayLabel(first.day)}
          </p>
        )}
      </div>

      {data.error && <Alert variant="error" title="Could not load validator data" description={data.error.message} />}
      {!data.error && data.isLoading && <ReadinessSkeleton />}
      {!data.error && !data.isLoading && !model && (
        <Alert
          variant="info"
          title="No validator data for this network"
          description="Compounding credentials start at Electra; no complete day since then has been recorded."
        />
      )}

      {!data.error && !data.isLoading && model && first && last && (
        <div className="flex flex-col gap-10">
          <ReadinessVerdict
            answers={[
              ...(headline
                ? [
                    {
                      question: 'On track for the ACDT #106 dates?',
                      answer: onTrack ? ('Yes' as const) : ('No' as const),
                      good: onTrack,
                      detail: (
                        <>
                          At {RANGE_PACE[range]} of {points(model.pace, 2)} a day, {headline.label} of stake reaches
                          0x02{' '}
                          {headline.atPace === null
                            ? 'never'
                            : `on ${formatDate(headline.atPace)}, ${formatSpan(headline.daysLate ?? 0)} ${
                                (headline.daysLate ?? 0) > 0 ? 'after' : 'before'
                              } ${lowerFirst(estimates?.[headline.label]?.label ?? '')}`}
                          .
                          {!onTrack && headline.neededPerDay !== null && (
                            <> Making it takes {points(headline.neededPerDay, 2)} a day.</>
                          )}
                        </>
                      ),
                    },
                  ]
                : []),
              {
                question: 'Is the consolidation churn at capacity?',
                answer: atCapacity ? ('Yes' as const) : ('No' as const),
                good: !atCapacity,
                detail: (
                  <>
                    Over {RANGE_WORDS[range]}, consolidations moved{' '}
                    {capacity.limitEth ? percent(capacity.movedEth / capacity.limitEth, 0) : 'none'} of what the churn
                    allowed
                    {latestWait?.waitDays != null &&
                      `, and those joining the queue on ${formatDayLabel(latestWait.day)} waited ${formatWaitEpochs(latestWait.waitDays * EPOCHS_PER_DAY)} for it`}
                    .{' '}
                    {atCapacity
                      ? "Consolidations can't go faster without more churn."
                      : 'The pace is up to stakers, not the protocol.'}
                  </>
                ),
              },
            ]}
          />

          <InspectSection title="Compounding stake" meta={windowLabel}>
            <Stats
              gridClassName="grid grid-cols-1 gap-px sm:grid-cols-3"
              stats={[
                {
                  id: 'share',
                  name: 'Stake on 0x02',
                  value: percent(model.share),
                  subtitle: `From ${percent(model.startShare)}`,
                },
                {
                  id: 'pace',
                  name: `Pace, ${RANGE_SHORT[range]}`,
                  value: `${points(model.pace, 2)} a day`,
                  subtitle: `${points(model.share - model.startShare)} in all`,
                },
                {
                  id: 'churn',
                  name: 'Consolidation churn per epoch',
                  value: `${consolidationChurnEth(model.totalEth, 'electra').toLocaleString()} ETH`,
                  subtitle: gloas
                    ? `${consolidationChurnEth(model.totalEth, 'gloas').toLocaleString()} ETH from Glamsterdam`
                    : undefined,
                },
              ]}
            />

            <PopoutCard title="Stake on 0x02, observed and projected" anchorId="projection" modalSize="full">
              {({ inModal }) => (
                <MultiLineChart
                  series={[
                    {
                      name: 'Stake on 0x02',
                      data: history.map(d =>
                        toChart([
                          epochToTimestamp(d.epoch, genesisTime),
                          d.totalStakeEth ? d.byType['0x02'].stakeEth / d.totalStakeEth : 0,
                        ])
                      ),
                      color: palette[1],
                      showSymbol: false,
                      lineWidth: 2,
                    },
                    {
                      name: `At ${RANGE_PACE_SHORT[range]}`,
                      data: model.pacePath.map(toChart),
                      color: palette[1],
                      lineStyle: 'dashed',
                      showSymbol: false,
                    },
                    {
                      name: 'At full consolidation churn',
                      data: model.churnPath.map(toChart),
                      color: palette[0],
                      lineStyle: 'dashed',
                      showSymbol: false,
                    },
                    ...(model.schedule.length > 0
                      ? [
                          {
                            name: 'ACDT #106 estimate',
                            data: model.schedule.map(
                              c =>
                                [Date.parse(`${c.due}T00:00:00Z`) / 1000, Number((c.share * 100).toFixed(2))] as [
                                  number,
                                  number,
                                ]
                            ),
                            color: themeColors.warning,
                            lineWidth: 0,
                            showSymbol: true,
                            symbolSize: 9,
                          },
                        ]
                      : []),
                    ...SHARE_TARGETS.map(({ label, share }) => ({
                      name: label,
                      data: [
                        [model.fromSeconds, share * 100],
                        [model.end, share * 100],
                      ] as Array<[number, number]>,
                      color: themeColors.muted,
                      lineStyle: 'dotted' as const,
                      lineWidth: 1,
                      showSymbol: false,
                      group: 'Thresholds',
                    })),
                  ]}
                  xAxis={{ type: 'time', min: model.fromSeconds, max: model.end }}
                  yAxis={{ name: 'Share of stake', min: 0, max: 100, formatter: v => `${v}%` }}
                  height={inModal ? 600 : 380}
                  showLegend
                  legendPosition="top"
                  markLines={
                    model.gloasSeconds !== null && model.gloasSeconds > model.toSeconds
                      ? [
                          {
                            xValue: model.gloasSeconds,
                            label: glamsterdamLabel,
                            labelPosition: 'end',
                            color: DATA_COLORS.violet,
                            lineStyle: 'dashed',
                            lineWidth: 1,
                          },
                        ]
                      : []
                  }
                />
              )}
            </PopoutCard>

            <Card
              title="When each threshold falls"
              footer={
                <p className="text-xs/5 text-muted">
                  Full consolidation churn moves every epoch&apos;s churn onto 0x02 at today&apos;s total stake
                  {gloas
                    ? `, with Glamsterdam's higher churn from ${formatDate(epochToTimestamp(gloas.epoch, genesisTime))}${gloas.penciledIn ? ', the date penciled in' : ''}`
                    : ''}
                  . The thresholds and estimates come from{' '}
                  <a
                    href={ACDT_106_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    Francesco D&apos;Amato at ACDT #106
                  </a>
                  , who assumed full churn; none is an agreed target.
                </p>
              }
            >
              <Table
                variant="nested"
                data={model.targets}
                getRowKey={row => row.label}
                columns={[
                  { header: 'Stake on 0x02', accessor: row => row.label, cellClassName: 'text-foreground font-medium' },
                  {
                    header: 'Still to move',
                    accessor: row => (row.remainingEth ? `${formatCompact(row.remainingEth)} ETH` : 'Reached'),
                    cellClassName: 'tabular-nums whitespace-nowrap',
                  },
                  {
                    header: `At ${RANGE_PACE_SHORT[range]}`,
                    accessor: row => (row.atPace === null ? 'Not at this pace' : formatDate(row.atPace)),
                    cellClassName: 'tabular-nums whitespace-nowrap text-foreground',
                  },
                  ...(estimates
                    ? [
                        {
                          header: 'Against ACDT #106',
                          accessor: (row: (typeof model.targets)[number]) => {
                            const check = model.schedule.find(c => c.label === row.label);
                            if (!check) return '-';
                            if (check.daysLate === null) return <span className="text-danger">Never</span>;
                            return (
                              <span className={check.daysLate > 0 ? 'text-danger' : 'text-success'}>
                                {formatSpan(check.daysLate)} {check.daysLate > 0 ? 'late' : 'early'}
                              </span>
                            );
                          },
                          cellClassName: 'tabular-nums whitespace-nowrap',
                        },
                        {
                          header: 'Pace to make it',
                          accessor: (row: (typeof model.targets)[number]) => {
                            const check = model.schedule.find(c => c.label === row.label);
                            return check?.neededPerDay != null ? `${points(check.neededPerDay, 2)} a day` : '-';
                          },
                          cellClassName: 'tabular-nums whitespace-nowrap',
                        },
                      ]
                    : []),
                  {
                    header: 'At full churn',
                    accessor: row => (row.atChurn === null ? 'Not within ten years' : formatDate(row.atChurn)),
                    cellClassName: 'tabular-nums whitespace-nowrap',
                  },
                  ...(estimates
                    ? [
                        {
                          header: 'ACDT #106 estimate',
                          accessor: (row: (typeof model.targets)[number]) => estimates[row.label]?.label ?? '-',
                          cellClassName: 'text-muted whitespace-nowrap',
                        },
                      ]
                    : []),
                ]}
              />
            </Card>
          </InspectSection>

          <InspectSection title="Churn capacity" meta={windowLabel}>
            <Stats
              gridClassName="grid grid-cols-2 gap-px md:grid-cols-4"
              stats={[
                {
                  id: 'used',
                  name: `Churn used, ${RANGE_SHORT[range]}`,
                  value: capacity.limitEth ? percent(capacity.movedEth / capacity.limitEth, 0) : '-',
                  subtitle: `${formatCompact(capacity.movedEth)} of ${formatCompact(capacity.limitEth)} ETH allowed`,
                },
                {
                  id: 'onto',
                  name: `Reached 0x02, ${RANGE_SHORT[range]}`,
                  value: `${formatCompact(capacity.ontoEth)} ETH`,
                  subtitle: `${formatCompact(capacity.mergedEth)} ETH more merged 0x02 validators`,
                },
                {
                  id: 'unused',
                  name: `Churn left unused, ${RANGE_SHORT[range]}`,
                  value: `${formatCompact(unusedEth)} ETH`,
                  subtitle: `Worth ${((unusedEth / model.totalEth) * 100).toFixed(1)} pp of stake on 0x02`,
                },
                {
                  id: 'backed-up',
                  name: `Days backed up, ${RANGE_SHORT[range]}`,
                  value: capacity.backedUpDays.toLocaleString(),
                  subtitle: `Of ${capacity.days.length.toLocaleString()}, with a median wait over a day`,
                },
              ]}
            />

            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard
                title="Consolidation churn per day"
                subtitle="What the queue moved, by whether it reached 0x02, and what joined it, against the day's limit"
                anchorId="churn-booked"
                modalSize="full"
              >
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        name: 'Moved onto 0x02',
                        data: capacity.days.map(d => (d.onto === null ? null : Number((d.onto * 100).toFixed(1)))),
                        color: palette[1],
                        seriesType: 'bar',
                        stack: 'moved',
                      },
                      {
                        name: 'Merged 0x02 validators',
                        data: capacity.days.map(d => (d.merged === null ? null : Number((d.merged * 100).toFixed(1)))),
                        color: themeColors.muted,
                        seriesType: 'bar',
                        stack: 'moved',
                      },
                      {
                        name: 'Booked',
                        data: capacity.days.map(d => Number((d.booked * 100).toFixed(1))),
                        color: themeColors.foreground,
                        showSymbol: false,
                      },
                      {
                        name: 'Limit',
                        data: capacity.days.map(() => 100),
                        color: themeColors.danger,
                        lineStyle: 'dashed',
                        lineWidth: 1,
                        showSymbol: false,
                      },
                    ]}
                    xAxis={{ type: 'category', labels: capacityLabels }}
                    yAxis={{
                      name: 'Share of the limit',
                      min: 0,
                      max: capacity.days.some(d => d.booked > BOOKED_AXIS_CAP) ? BOOKED_AXIS_CAP * 100 : undefined,
                      formatter: v => `${v}%`,
                    }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    syncGroup={inModal ? undefined : 'readiness-churn'}
                  />
                )}
              </PopoutCard>

              <PopoutCard
                title="Wait for churn"
                subtitle="Median, from joining the queue to the source's exit epoch"
                anchorId="churn-wait"
                modalSize="full"
              >
                {({ inModal }) => (
                  <MultiLineChart
                    series={[
                      {
                        name: 'Median wait',
                        data: capacity.days.map(d =>
                          d.waitDays === null ? null : Number((d.waitDays * 24).toFixed(1))
                        ),
                        color: themeColors.foreground,
                        showSymbol: false,
                      },
                      {
                        name: 'One day',
                        data: capacity.days.map(() => 24),
                        color: themeColors.danger,
                        lineStyle: 'dashed',
                        lineWidth: 1,
                        showSymbol: false,
                      },
                    ]}
                    xAxis={{ type: 'category', labels: capacityLabels }}
                    yAxis={{ name: 'Hours', min: 0 }}
                    height={inModal ? 600 : 300}
                    showLegend
                    legendPosition="top"
                    enableDataZoom
                    syncGroup={inModal ? undefined : 'readiness-churn'}
                  />
                )}
              </PopoutCard>
            </div>
          </InspectSection>

          <InspectSection title="Validator set" meta={windowLabel}>
            <Stats
              gridClassName="grid grid-cols-1 gap-px sm:grid-cols-3"
              stats={[
                {
                  id: 'active',
                  name: 'Active validators',
                  value: last.activeCount.toLocaleString(),
                  subtitle: `From ${first.activeCount.toLocaleString()}`,
                },
                {
                  id: 'average',
                  name: 'Average balance',
                  value: `${(last.totalStakeEth / last.activeCount).toFixed(1)} ETH`,
                  subtitle: `From ${(first.totalStakeEth / first.activeCount).toFixed(1)} ETH`,
                },
                {
                  id: 'committee',
                  name: 'Validators per aggregate under EIP-8530',
                  value: Math.round(last.activeCount / SLOTS_PER_EPOCH / PQ_COMMITTEES_PER_SLOT).toLocaleString(),
                  subtitle: `From ${Math.round(first.activeCount / SLOTS_PER_EPOCH / PQ_COMMITTEES_PER_SLOT).toLocaleString()}, at ${PQ_COMMITTEES_PER_SLOT} committees a slot`,
                },
              ]}
            />
          </InspectSection>

          {fully.length > 0 && (
            <InspectSection title="Fully on 0x02" meta={formatDayLabel(last.day)}>
              <Stats
                gridClassName="grid grid-cols-1 gap-px sm:grid-cols-2"
                stats={[
                  {
                    id: 'fully-entities',
                    name: 'Entities',
                    value: fully.length.toLocaleString(),
                    subtitle: `${fully.filter(r => r.cutOver).length.toLocaleString()} cut over since Electra`,
                  },
                  {
                    id: 'fully-stake',
                    name: 'Their stake',
                    value: `${formatCompact(fullyStakeEth)} ETH`,
                    subtitle: `${percent(fullyStakeEth / model.totalEth)} of all stake`,
                  },
                ]}
              />
              <FullyCompoundingTable rows={fully} />
            </InspectSection>
          )}

          <InspectSection title="Stake not on 0x02" meta={windowLabel}>
            <Stats
              gridClassName="grid grid-cols-2 gap-px md:grid-cols-4"
              stats={[
                {
                  id: 'remaining',
                  name: 'Not on 0x02',
                  value: `${formatCompact(model.totalEth - model.compoundingEth)} ETH`,
                  subtitle: `From ${formatCompact(model.startNotCompoundingEth)} ETH`,
                },
                ...SHARE_TARGETS.slice(0, 2).map(target => {
                  const count = entitiesToReach(remaining.rows, target.share);
                  return {
                    id: `reach-${target.label}`,
                    name: `Entities to reach ${target.label}`,
                    value: count === null ? '-' : count.toLocaleString(),
                    subtitle: 'Largest holders moving everything',
                  };
                }),
                {
                  id: 'aggregate',
                  name: 'Solo and unlabelled',
                  value: `${formatCompact(remaining.aggregateEth)} ETH`,
                  subtitle:
                    model.totalEth > model.compoundingEth
                      ? `${percent(remaining.aggregateEth / (model.totalEth - model.compoundingEth))} of the stake not on 0x02`
                      : undefined,
                },
              ]}
            />
            <RemainingStakeTable rows={remaining.rows} range={RANGE_SHORT[range]} pace={RANGE_PACE_SHORT[range]} />
          </InspectSection>
        </div>
      )}
    </Container>
  );
}

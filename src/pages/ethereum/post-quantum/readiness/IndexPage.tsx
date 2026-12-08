import { useMemo, type JSX } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';

import { MultiLineChart } from '@/components/Charts/MultiLine';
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
import { EPOCHS_PER_DAY } from '@/utils/churn';

import { EntityProgressTable } from './components/EntityProgressTable';
import { ReadinessSkeleton } from './components/ReadinessSkeleton';
import { ReadinessVerdict } from './components/ReadinessVerdict';
import {
  ACDT_106_ESTIMATES,
  ACDT_106_URL,
  DEFAULT_READINESS_RANGE,
  READINESS_RANGE_OPTIONS,
  type ReadinessRange,
} from './constants';
import { useReadinessData } from './hooks/useReadinessData';
import { churnCapacity } from './utils/capacity';
import { crossing, crossingAtPace, fullChurnPath, SHARE_TARGETS, type SharePoint } from './utils/projection';
import { entityRows, movedByEntity } from './utils/remaining';
import { checkSchedule, formatSpan } from './utils/verdict';

const DAY = 86_400;
const HORIZON_DAYS = 3 * 365;
/** Bookings beyond this run off the chart, so one heavy day doesn't flatten the rest */
const BOOKED_AXIS_CAP = 2;

/** How column headers name each range */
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
const toChart = ([seconds, share]: SharePoint): [number, number] => [seconds, Number((share * 100).toFixed(2))];

/**
 * Whether the validator set will be ready for post-quantum signatures: why stake has to move onto compounding
 * credentials, whether it is on track for the dates estimated at ACDT #106, whether the consolidation churn or the
 * stakers set the pace, and each entity's progress. Everything follows the range.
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
      compoundingEth,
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
  const entities = useMemo(
    () =>
      model && first && last
        ? entityRows(
            data.entities,
            movedByEntity(data.moves, first.day, last.day, entity => entityGroupOf(entity) ?? entity),
            AGGREGATE_ENTITIES,
            model.fromSeconds,
            model.toSeconds
          )
        : { rows: [], aggregateEth: 0 },
    [data.entities, data.moves, model, first, last]
  );

  const latestWait = [...capacity.days].reverse().find(d => d.waitDays !== null);
  const atCapacity = (latestWait?.waitDays ?? 0) > 1;
  const capacityLabels = capacity.days.map(d => formatDayLabel(d.day));
  const glamsterdamLabel = gloas?.penciledIn ? 'Glamsterdam (penciled in)' : 'Glamsterdam';
  const firstLate = model?.schedule.find(c => c.daysLate === null || c.daysLate > 0);
  const onTrack = model ? model.schedule.length > 0 && !firstLate : false;
  const headline = firstLate ?? model?.schedule[0];
  const estimateLabel = headline ? (estimates?.[headline.label]?.label ?? '') : '';
  const headlineEstimate = estimateLabel.charAt(0).toLowerCase() + estimateLabel.slice(1);

  return (
    <Container>
      <Header
        title="Post-quantum readiness"
        description="Whether enough stake will be on compounding credentials by the post-quantum fork"
      />

      <p className="mb-6 max-w-4xl text-sm/6 text-foreground">
        Post-quantum signatures can&apos;t be added together like BLS ones, so{' '}
        <a href="https://eips.ethereum.org/EIPS/eip-8530" className="text-primary hover:underline">
          EIP-8530
        </a>{' '}
        proves each committee&apos;s votes into one aggregate, and every validator adds work to that proof. Compounding
        (0x02) validators hold up to 2,048 ETH, so the same stake needs far fewer of them, and only they can register a
        post-quantum key (
        <a href="https://eips.ethereum.org/EIPS/eip-8483" className="text-primary hover:underline">
          EIP-8483
        </a>
        ); the rest exit at the fork.
      </p>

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
          <span className="text-sm text-muted">
            {formatDayLabel(first.day)} to {formatDayLabel(last.day)}
          </span>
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
                      question: 'On track for the ACDT #106 estimates?',
                      answer: onTrack ? ('Yes' as const) : ('No' as const),
                      good: onTrack,
                      detail: (
                        <>
                          At {points(model.pace, 2)} a day, {headline.label} of stake reaches 0x02{' '}
                          {headline.atPace === null
                            ? 'never'
                            : `on ${formatDate(headline.atPace)}, ${formatSpan(headline.daysLate ?? 0)} ${
                                (headline.daysLate ?? 0) > 0 ? 'after' : 'before'
                              } the estimate of ${headlineEstimate}`}
                          .
                          {!onTrack && headline.neededPerDay !== null && (
                            <> It needs {points(headline.neededPerDay, 2)} a day.</>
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
                    {capacity.limitEth ? percent(capacity.movedEth / capacity.limitEth, 0) : 'None'} of the churn used
                    {latestWait?.waitDays != null &&
                      `; the latest median wait was ${formatWaitEpochs(latestWait.waitDays * EPOCHS_PER_DAY)}`}
                    .{atCapacity && " Consolidations can't go faster without more churn."}
                  </>
                ),
              },
            ]}
          />

          <InspectSection title="Stake on 0x02">
            <PopoutCard title="Observed and projected" anchorId="projection" modalSize="full">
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
                  Estimates from{' '}
                  <a
                    href={ACDT_106_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    Francesco D&apos;Amato at ACDT #106
                  </a>
                  , assuming full churn; none is an agreed target.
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

          <InspectSection title="Churn capacity">
            <div className="grid gap-4 *:min-w-0 xl:grid-cols-2">
              <PopoutCard title="Consolidation churn per day" anchorId="churn-booked" modalSize="full">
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
                        name: 'Joined the queue',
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

              <PopoutCard title="Wait for churn" anchorId="churn-wait" modalSize="full">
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

          <EntityProgressTable
            rows={entities.rows}
            range={RANGE_SHORT[range]}
            pace={RANGE_PACE_SHORT[range]}
            unlistedEth={entities.aggregateEth}
          />
        </div>
      )}
    </Container>
  );
}

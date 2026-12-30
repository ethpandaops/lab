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
import { useThemeColors } from '@/hooks/useThemeColors';
import { AGGREGATE_ENTITIES } from '@/pages/ethereum/entities/utils/labels';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { epochToTimestamp, getDataVizColors } from '@/utils';

import { EntityProgressTable } from './components/EntityProgressTable';
import { ReadinessSkeleton } from './components/ReadinessSkeleton';
import { ReadinessVerdict } from './components/ReadinessVerdict';
import { ACDT_106_URL, DEFAULT_READINESS_RANGE, READINESS_RANGE_OPTIONS, type ReadinessRange } from './constants';
import { useReadinessData } from './hooks/useReadinessData';
import { churnCapacity, limitFullSince, raisedChurnEpoch } from './utils/capacity';
import {
  crossing,
  crossingAtPace,
  fullChurnPath,
  SHARE_TARGETS,
  type SharePoint,
  type Threshold,
} from './utils/projection';
import { entityRows, movedByEntity } from './utils/remaining';
import { TableFromNote } from '@/pages/ethereum/entities/components/TableFromNote';
import { BEHIND_TOLERANCE_DAYS, formatDate, formatSpan, limitDetail } from './utils/verdict';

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

const toChart = ([seconds, share]: SharePoint): [number, number] => [seconds, Number((share * 100).toFixed(2))];

/**
 * Whether the validator set will be ready for post-quantum signatures: why stake has to move onto compounding
 * credentials, whether consolidations use the whole churn and when each threshold falls, and each entity's
 * progress. Everything follows the range.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const range: ReadinessRange = useSearch({ from: '/ethereum/pqai/readiness' }).t ?? DEFAULT_READINESS_RANGE;
  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette, DATA_COLORS } = getDataVizColors();
  const data = useReadinessData(range);
  const { history, consolidations, moves, gloas, genesisTime } = data;
  const first = history[0];
  const last = history.at(-1);

  const capacity = useMemo(
    () => churnCapacity(consolidations, history, moves, gloas?.epoch ?? null),
    [consolidations, history, moves, gloas]
  );
  const fullSince = limitFullSince(capacity);
  const isFull = fullSince !== null;

  const model = useMemo(() => {
    if (!first || !last) return null;
    const share = (d: typeof first): number => (d.totalStakeEth ? d.byType['0x02'].stakeEth / d.totalStakeEth : 0);
    const compoundingEth = last.byType['0x02'].stakeEth;
    const totalEth = last.totalStakeEth;
    const fromSeconds = epochToTimestamp(first.epoch, genesisTime);
    const toSeconds = epochToTimestamp(last.epoch, genesisTime);
    const paceDays = (toSeconds - fromSeconds) / DAY;
    const pace = paceDays > 0 ? (share(last) - share(first)) / paceDays : 0;
    const churnedEth = moves
      .filter(m => m.day > first.day && m.day <= last.day)
      .reduce((sum, m) => sum + m.consolidatedEth + m.mergedEth, 0);
    const otherEthPerDay = paceDays > 0 ? pace * totalEth - churnedEth / paceDays : 0;
    const gloasSeconds = gloas ? epochToTimestamp(gloas.epoch, genesisTime) : null;
    const raisedSeconds = gloas ? epochToTimestamp(raisedChurnEpoch(consolidations, gloas.epoch), genesisTime) : null;
    const top = SHARE_TARGETS.at(-1)?.share ?? 0.9;
    const churnPath = fullChurnPath(
      { seconds: toSeconds, compoundingEth, totalEth },
      otherEthPerDay,
      raisedSeconds,
      top
    );
    const targets = SHARE_TARGETS.map((target): Threshold => {
      const atPace = crossingAtPace([toSeconds, share(last)], pace, target.share);
      const atChurn = crossing(churnPath, target.share);
      return {
        ...target,
        remainingEth: Math.max(0, target.share * totalEth - compoundingEth),
        atPace,
        atChurn,
        daysBehind: atPace === null ? null : atChurn === null ? 0 : Math.max(0, (atPace - atChurn) / DAY),
      };
    });
    const topTarget = targets.at(-1);
    const end = Math.min(
      toSeconds + HORIZON_DAYS * DAY,
      Math.max(isFull ? 0 : (topTarget?.atPace ?? Infinity), topTarget?.atChurn ?? Infinity) + 30 * DAY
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
      raisedSeconds,
      churnPath,
      targets,
      end,
      pacePath: [
        [toSeconds, share(last)],
        [paceEnd, Math.min(1, share(last) + (pace * (paceEnd - toSeconds)) / DAY)],
      ] as SharePoint[],
    };
  }, [first, last, consolidations, moves, isFull, gloas, genesisTime]);

  const entities = useMemo(
    () =>
      model && first && last
        ? entityRows(
            data.entities,
            movedByEntity(moves, first.day, last.day),
            AGGREGATE_ENTITIES,
            model.fromSeconds,
            model.toSeconds
          )
        : { rows: [], aggregateEth: 0 },
    [data.entities, moves, model, first, last]
  );

  const latest = capacity.at(-1);
  const capacityLabels = capacity.map(d => formatDayLabel(d.day));
  const glamsterdamLabel = gloas?.penciledIn ? 'Glamsterdam (penciled in)' : 'Glamsterdam';
  const next = model?.targets.find(t => t.remainingEth > 0);

  return (
    <Container>
      <Header
        title="Post-quantum readiness"
        description="Whether enough stake will be on compounding credentials by the post-quantum fork"
      />

      <p className="mb-6 max-w-4xl text-sm/6 text-foreground">
        Under the post-quantum proposal, a validator without a post-quantum key exits at the fork (
        <a href="https://eips.ethereum.org/EIPS/eip-8530" className="text-primary hover:underline">
          EIP-8530
        </a>
        ), and only compounding (0x02) validators can register one (
        <a href="https://eips.ethereum.org/EIPS/eip-8483" className="text-primary hover:underline">
          EIP-8483
        </a>
        ). 0x02 validators also hold up to 2,048 ETH, so the same stake needs far fewer of them, and fewer validators
        make post-quantum signatures cheaper to aggregate.
      </p>

      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <SegmentedControl
          options={READINESS_RANGE_OPTIONS}
          value={range}
          onChange={value =>
            navigate({
              to: '/ethereum/pqai/readiness',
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
          {latest && (
            <ReadinessVerdict
              question="Are consolidations running at the protocol's limit?"
              answer={isFull ? 'Yes' : 'No'}
              good={isFull}
              detail={limitDetail(latest, fullSince, next, RANGE_PACE_SHORT[range])}
            />
          )}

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
                    ...(isFull
                      ? []
                      : [
                          {
                            name: `At ${RANGE_PACE_SHORT[range]}`,
                            data: model.pacePath.map(toChart),
                            color: palette[1],
                            lineStyle: 'dashed' as const,
                            showSymbol: false,
                          },
                        ]),
                    {
                      name: 'At full consolidation churn',
                      data: model.churnPath.map(toChart),
                      color: palette[0],
                      lineStyle: 'dashed',
                      showSymbol: false,
                    },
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
                  Full churn uses the whole daily consolidation limit. Deposits, switches, exits and merges of
                  validators already on 0x02 keep their {RANGE_PACE_SHORT[range]}.{' '}
                  {gloas &&
                    model.raisedSeconds !== null &&
                    model.raisedSeconds > model.toSeconds &&
                    `Glamsterdam raises the limit on ${formatDate(epochToTimestamp(gloas.epoch, genesisTime))}${gloas.penciledIn ? ' (penciled in)' : ''}, but only for consolidations that join after it, so it takes hold around ${formatDate(model.raisedSeconds)} if the queue stays this long. `}
                  <a
                    href={ACDT_106_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    Francesco D&apos;Amato
                  </a>{' '}
                  estimated the same dates at ACDT #106; none is an agreed target.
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
                  ...(isFull
                    ? []
                    : [
                        {
                          header: `At ${RANGE_PACE_SHORT[range]}`,
                          accessor: (row: Threshold) =>
                            row.atPace === null ? 'Not at this pace' : formatDate(row.atPace),
                          cellClassName: 'tabular-nums whitespace-nowrap text-foreground',
                        },
                      ]),
                  {
                    header: 'At full churn',
                    accessor: row => (row.atChurn === null ? 'Not within ten years' : formatDate(row.atChurn)),
                    cellClassName: 'tabular-nums whitespace-nowrap',
                  },
                  ...(isFull
                    ? []
                    : [
                        {
                          header: 'Behind full churn',
                          accessor: (row: Threshold) =>
                            row.daysBehind === null ? (
                              <span className="text-danger">Never at this pace</span>
                            ) : row.daysBehind < BEHIND_TOLERANCE_DAYS ? (
                              <span className="text-success">Keeping up</span>
                            ) : (
                              <span className="text-danger">{formatSpan(row.daysBehind)}</span>
                            ),
                          cellClassName: 'tabular-nums whitespace-nowrap',
                        },
                      ]),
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
                        data: capacity.map(d => (d.onto === null ? null : Number((d.onto * 100).toFixed(1)))),
                        color: palette[1],
                        seriesType: 'bar',
                        stack: 'moved',
                      },
                      {
                        name: 'Merged 0x02 validators',
                        data: capacity.map(d => (d.merged === null ? null : Number((d.merged * 100).toFixed(1)))),
                        color: themeColors.muted,
                        seriesType: 'bar',
                        stack: 'moved',
                      },
                      {
                        name: 'Joined the queue',
                        data: capacity.map(d => Number((d.booked * 100).toFixed(1))),
                        color: themeColors.foreground,
                        showSymbol: false,
                      },
                      {
                        name: 'Limit',
                        data: capacity.map(() => 100),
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
                      max: capacity.some(d => d.booked > BOOKED_AXIS_CAP) ? BOOKED_AXIS_CAP * 100 : undefined,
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
                        data: capacity.map(d => (d.waitDays === null ? null : Number(d.waitDays.toFixed(2)))),
                        color: themeColors.foreground,
                        showSymbol: false,
                      },
                      {
                        name: 'One day',
                        data: capacity.map(() => 1),
                        color: themeColors.danger,
                        lineStyle: 'dashed',
                        lineWidth: 1,
                        showSymbol: false,
                      },
                    ]}
                    xAxis={{ type: 'category', labels: capacityLabels }}
                    yAxis={{ name: 'Days', min: 0 }}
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

          <div className="flex flex-col gap-4">
            <TableFromNote
              tables={['fct_validator_stake_by_entity_daily', 'fct_validator_consolidation_by_entity_daily']}
              rangeStart={data.electraDay}
            />
            <EntityProgressTable
              rows={entities.rows}
              range={RANGE_SHORT[range]}
              pace={RANGE_PACE_SHORT[range]}
              unlistedEth={entities.aggregateEth}
            />
          </div>
        </div>
      )}
    </Container>
  );
}

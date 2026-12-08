import { useMemo, type JSX } from 'react';

import { MultiLineChart } from '@/components/Charts/MultiLine';
import { Stats } from '@/components/DataDisplay/Stats';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { PopoutCard } from '@/components/Layout/PopoutCard';
import { Table } from '@/components/Lists/Table';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import { AGGREGATE_ENTITIES } from '@/pages/ethereum/entities/constants';
import { InspectSection } from '@/pages/ethereum/validators/components';
import { dailyConsolidationChurnEth } from '@/pages/ethereum/validators/consolidations/utils/consolidations';
import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { epochToTimestamp, getDataVizColors } from '@/utils';
import { consolidationChurnEth } from '@/utils/churn';

import { ReadinessSkeleton } from './components/ReadinessSkeleton';
import { RemainingStakeTable } from './components/RemainingStakeTable';
import { ACDT_106_ESTIMATES, ACDT_106_URL, PACE_DAYS, PQ_COMMITTEES_PER_SLOT } from './constants';
import { useReadinessData } from './hooks/useReadinessData';
import { crossing, crossingAtPace, fullChurnPath, SHARE_TARGETS, type SharePoint } from './utils/projection';
import { entitiesToReach, remainingStake } from './utils/remaining';

const DAY = 86_400;
const SLOTS_PER_EPOCH = 32;
/** Committees per slot today: the 64 cap binds once each would otherwise pass 128 validators */
const COMMITTEES_PER_SLOT = 64;
const HORIZON_DAYS = 3 * 365;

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
 * Whether the validator set is ready for post-quantum signatures: how much stake sits on compounding credentials,
 * which alone can register a post-quantum key, when the thresholds fall at today's pace and at full consolidation
 * churn, how large committees would be, and who holds the stake still to move.
 */
export function IndexPage(): JSX.Element {
  const { currentNetwork } = useNetwork();
  const themeColors = useThemeColors();
  const { CHART_CATEGORICAL_COLORS: palette, DATA_COLORS } = getDataVizColors();
  const data = useReadinessData();
  const { history, latest, paceStart, gloas, genesisTime } = data;
  const estimates = currentNetwork ? ACDT_106_ESTIMATES[currentNetwork.name] : undefined;

  const model = useMemo(() => {
    if (!latest || !paceStart) return null;
    const compoundingEth = latest.byType['0x02'].stakeEth;
    const totalEth = latest.totalStakeEth;
    const share = totalEth ? compoundingEth / totalEth : 0;
    const latestSeconds = epochToTimestamp(latest.epoch, genesisTime);
    const paceDays = ((latest.epoch - paceStart.epoch) * SLOTS_PER_EPOCH * 12) / DAY;
    const startShare = paceStart.totalStakeEth ? paceStart.byType['0x02'].stakeEth / paceStart.totalStakeEth : 0;
    const pace = paceDays > 0 ? (share - startShare) / paceDays : 0;
    const gloasSeconds = gloas ? epochToTimestamp(gloas.epoch, genesisTime) : null;
    const top = SHARE_TARGETS.at(-1)?.share ?? 0.9;
    const churnPath = fullChurnPath({ seconds: latestSeconds, compoundingEth, totalEth }, gloasSeconds, top);
    const targets = SHARE_TARGETS.map(target => ({
      ...target,
      remainingEth: Math.max(0, target.share * totalEth - compoundingEth),
      atPace: crossingAtPace([latestSeconds, share], pace, target.share),
      atChurn: crossing(churnPath, target.share),
    }));
    const topTarget = targets.at(-1);
    const end = Math.min(
      latestSeconds + HORIZON_DAYS * DAY,
      Math.max(topTarget?.atPace ?? Infinity, topTarget?.atChurn ?? 0) + 30 * DAY
    );
    const paceEnd = topTarget?.atPace ?? end;
    return {
      start: epochToTimestamp(history[0]?.epoch ?? latest.epoch, genesisTime),
      compoundingEth,
      totalEth,
      share,
      startShare,
      pace,
      latestSeconds,
      gloasSeconds,
      churnPath,
      targets,
      end,
      pacePath: [
        [latestSeconds, share],
        [paceEnd, Math.min(1, share + (pace * (paceEnd - latestSeconds)) / DAY)],
      ] as SharePoint[],
    };
  }, [history, latest, paceStart, gloas, genesisTime]);

  const remaining = useMemo(
    () =>
      model
        ? remainingStake(data.entities, model.compoundingEth, model.totalEth, AGGREGATE_ENTITIES)
        : { rows: [], aggregateEth: 0 },
    [data.entities, model]
  );

  const totalByDay = new Map(history.map(d => [d.day, d]));
  const churnUsed = (() => {
    let used = 0;
    let limit = 0;
    for (const d of data.consolidations) {
      const snapshot = totalByDay.get(d.day);
      if (!snapshot) continue;
      used += d.queuedEth;
      limit += dailyConsolidationChurnEth(snapshot.totalStakeEth, snapshot.epoch, gloas?.epoch ?? null);
    }
    return limit ? used / limit : null;
  })();

  const paceWindow = paceStart && latest ? `${formatDayLabel(paceStart.day)} to ${formatDayLabel(latest.day)}` : '';
  const glamsterdamLabel = gloas?.penciledIn ? 'Glamsterdam (penciled in)' : 'Glamsterdam';

  return (
    <Container>
      <Header
        title="Post-quantum readiness"
        description="How much stake can register a post-quantum key, and when the rest could get there"
      />

      {data.error && <Alert variant="error" title="Could not load validator data" description={data.error.message} />}
      {!data.error && data.isLoading && <ReadinessSkeleton />}
      {!data.error && !data.isLoading && !model && (
        <Alert
          variant="info"
          title="No validator data for this network"
          description="Compounding credentials start at Electra; no complete day since then has been recorded."
        />
      )}

      {!data.error && !data.isLoading && model && latest && (
        <div className="flex flex-col gap-10">
          <InspectSection
            title="Compounding stake"
            meta={formatDayLabel(latest.day)}
            note="Only validators on compounding (0x02) credentials can register a post-quantum key (EIP-8483), and validators without one exit at the post-quantum fork (EIP-8530)."
          >
            <Stats
              gridClassName="grid grid-cols-2 gap-px md:grid-cols-4"
              stats={[
                {
                  id: 'share',
                  name: 'Stake on 0x02',
                  value: percent(model.share),
                  subtitle: `${formatCompact(model.compoundingEth)} ETH`,
                },
                {
                  id: 'pace',
                  name: `Last ${PACE_DAYS} days`,
                  value: points(model.share - model.startShare),
                  subtitle: `${points(model.pace, 2)} a day`,
                },
                {
                  id: 'churn',
                  name: 'Consolidation churn per epoch',
                  value: `${consolidationChurnEth(model.totalEth, 'electra').toLocaleString()} ETH`,
                  subtitle: gloas
                    ? `${consolidationChurnEth(model.totalEth, 'gloas').toLocaleString()} ETH from Glamsterdam`
                    : undefined,
                },
                {
                  id: 'churn-used',
                  name: `Churn used, last ${PACE_DAYS} days`,
                  value: churnUsed === null ? '-' : percent(churnUsed, 0),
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
                      name: `At the last ${PACE_DAYS} days' pace`,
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
                    ...SHARE_TARGETS.map(({ label, share }) => ({
                      name: label,
                      data: [
                        [model.start, share * 100],
                        [model.end, share * 100],
                      ] as Array<[number, number]>,
                      color: themeColors.muted,
                      lineStyle: 'dotted' as const,
                      lineWidth: 1,
                      showSymbol: false,
                      group: 'Thresholds',
                    })),
                  ]}
                  xAxis={{ type: 'time', min: model.start, max: model.end }}
                  yAxis={{ name: 'Share of stake', min: 0, max: 100, formatter: v => `${v}%` }}
                  height={inModal ? 600 : 380}
                  showLegend
                  legendPosition="top"
                  markLines={
                    model.gloasSeconds !== null && model.gloasSeconds > model.latestSeconds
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
                  . The thresholds come from{' '}
                  <a
                    href={ACDT_106_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline"
                  >
                    Francesco D&apos;Amato&apos;s estimate at ACDT #106
                  </a>
                  ; none is an agreed target.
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
                    cellClassName: 'tabular-nums',
                  },
                  {
                    header: `At the last ${PACE_DAYS} days' pace`,
                    accessor: row => (row.atPace === null ? 'Not at this pace' : formatDate(row.atPace)),
                    cellClassName: 'tabular-nums',
                  },
                  {
                    header: 'At full consolidation churn',
                    accessor: row => (row.atChurn === null ? 'Not within ten years' : formatDate(row.atChurn)),
                    cellClassName: 'tabular-nums',
                  },
                  ...(estimates
                    ? [
                        {
                          header: 'ACDT #106 estimate',
                          accessor: (row: (typeof model.targets)[number]) => estimates[row.label] ?? '-',
                          cellClassName: 'text-muted',
                        },
                      ]
                    : []),
                ]}
              />
            </Card>
          </InspectSection>

          <InspectSection title="Validator set" meta={formatDayLabel(latest.day)}>
            <Stats
              gridClassName="grid grid-cols-2 gap-px md:grid-cols-4"
              stats={[
                {
                  id: 'active',
                  name: 'Active validators',
                  value: latest.activeCount.toLocaleString(),
                  subtitle: paceStart
                    ? `${paceStart.activeCount.toLocaleString()} ${PACE_DAYS} days before`
                    : undefined,
                },
                {
                  id: 'average',
                  name: 'Average balance',
                  value: `${(latest.totalStakeEth / latest.activeCount).toFixed(1)} ETH`,
                },
                {
                  id: 'committee-now',
                  name: 'Validators per committee',
                  value: Math.round(latest.activeCount / SLOTS_PER_EPOCH / COMMITTEES_PER_SLOT).toLocaleString(),
                  subtitle: `${COMMITTEES_PER_SLOT} committees a slot`,
                },
                {
                  id: 'committee-pq',
                  name: 'Per committee under EIP-8530',
                  value: Math.round(latest.activeCount / SLOTS_PER_EPOCH / PQ_COMMITTEES_PER_SLOT).toLocaleString(),
                  subtitle: `${PQ_COMMITTEES_PER_SLOT} committees a slot`,
                },
              ]}
            />
          </InspectSection>

          <InspectSection title="Stake not on 0x02" meta={formatDayLabel(latest.day)}>
            <Stats
              gridClassName="grid grid-cols-2 gap-px md:grid-cols-4"
              stats={[
                {
                  id: 'remaining',
                  name: 'Not on 0x02',
                  value: `${formatCompact(model.totalEth - model.compoundingEth)} ETH`,
                },
                ...SHARE_TARGETS.slice(0, 2).map(target => {
                  const count = entitiesToReach(remaining.rows, target.share);
                  return {
                    id: `reach-${target.label}`,
                    name: `Entities to reach ${target.label}`,
                    value: count === null ? '-' : count.toLocaleString(),
                    subtitle: 'Largest holders first',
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
            <RemainingStakeTable rows={remaining.rows} window={paceWindow} />
          </InspectSection>
        </div>
      )}
    </Container>
  );
}

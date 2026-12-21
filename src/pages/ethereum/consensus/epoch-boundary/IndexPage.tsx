import { type JSX, useCallback, useMemo, useState } from 'react';
import clsx from 'clsx';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Alert } from '@/components/Feedback/Alert';
import { Stats } from '@/components/DataDisplay/Stats';
import { Table } from '@/components/Lists/Table';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { Toggle } from '@/components/Forms/Toggle';
import { MultiLineChart, createForkMarkLines } from '@/components/Charts/MultiLine';
import { useNetwork } from '@/hooks/useNetwork';
import { useForks } from '@/hooks/useForks';
import { useThemeColors } from '@/hooks/useThemeColors';
import { firstForkDay, glamsterdamActivation } from '@/utils/glamsterdam';
import { formatDayLabel } from '@/utils/time';
import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { labelName } from '@/pages/ethereum/entities/utils/labels';
import { EpochBoundarySkeleton } from '@/pages/ethereum/consensus/epoch-boundary/components/EpochBoundarySkeleton';
import { SlotZeroTimingCard } from '@/pages/ethereum/consensus/epoch-boundary/components/SlotZeroTimingCard';
import { ClientOutcomesCard } from '@/pages/ethereum/consensus/epoch-boundary/components/ClientOutcomesCard';
import { useEpochBoundaryData } from '@/pages/ethereum/consensus/epoch-boundary/hooks/useEpochBoundaryData';
import {
  DEFAULT_WINDOW,
  INFERENCE_AGREEMENT,
  WINDOWS,
  type EpochBoundaryWindow,
} from '@/pages/ethereum/consensus/epoch-boundary/constants';
import {
  MIN_SAMPLE,
  dailyFirstSeenMedians,
  dailyPoints,
  entityOutcomes,
  failures,
  firstSeenSummary,
  formatRate,
  formatRatio,
  largestFailingEntity,
  sumByPosition,
  sumGroup,
  without,
  type EntityOutcomes,
  type OutcomeCounts,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

type Metric = 'failed' | 'missed';

const METRICS = [
  { value: 'failed', label: 'Orphaned or empty' },
  { value: 'missed', label: 'Missed' },
] as const;

/** Headline counts over the window or one side of the Gloas split, with and without the entity that fails slot 0 most */
interface HeadlinePart {
  title: string | undefined;
  slot0: OutcomeCounts;
  rest: OutcomeCounts;
  withoutTop: { failures: number; slot0: OutcomeCounts; rest: OutcomeCounts } | undefined;
}

/** "1.2%" or "n/a" */
const rate = (num: number, den: number): string => formatRate(num, den) ?? 'n/a';

/** A share over its counts, or the counts alone below the sample floor */
function ShareValue({ num, den }: { num: number; den: number }): JSX.Element {
  return (
    <span className="flex flex-col">
      <span className={clsx('text-xs sm:text-sm', den < MIN_SAMPLE ? 'text-muted' : 'font-semibold text-foreground')}>
        {den < MIN_SAMPLE ? 'too few' : rate(num, den)}
      </span>
      <span className="text-xs text-muted tabular-nums">
        {num.toLocaleString()} of {den.toLocaleString()}
      </span>
    </span>
  );
}

/** Headline figures for slot 0 against slots 2–31 */
function HeadlineStats({
  slot0,
  rest,
  title,
}: {
  slot0: OutcomeCounts;
  rest: OutcomeCounts;
  title?: string;
}): JSX.Element {
  return (
    <Stats
      title={title}
      gridClassName="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
      stats={[
        {
          id: 'slot0',
          name: 'Slot 0 orphaned or empty',
          value: rate(failures(slot0), slot0.slots),
          subtitle: `${failures(slot0).toLocaleString()} of ${slot0.slots.toLocaleString()} proposals`,
        },
        {
          id: 'rest',
          name: 'Slots 2–31 orphaned or empty',
          value: rate(failures(rest), rest.slots),
          subtitle: `${failures(rest).toLocaleString()} of ${rest.slots.toLocaleString()} proposals`,
        },
        {
          id: 'ratio',
          name: 'Slot 0 against slots 2–31',
          value: formatRatio(failures(slot0) / slot0.slots, failures(rest) / rest.slots) ?? 'n/a',
          valueClassName: 'text-danger',
          subtitle: 'as often orphaned or empty',
        },
        {
          id: 'missed',
          name: 'Slot 0 missed',
          value: rate(slot0.missed, slot0.slots),
          subtitle: `${rate(rest.missed, rest.slots)} at slots 2–31`,
        },
      ]}
    />
  );
}

/**
 * Epoch Boundary page: how often the first slot of an epoch is missed, orphaned or left with an empty payload against
 * slots 2–31, and how late its blocks are first seen.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/consensus/epoch-boundary' });
  const { t } = useSearch({ from: '/ethereum/consensus/epoch-boundary' });
  const window: EpochBoundaryWindow = t ?? DEFAULT_WINDOW;
  const windowDays = WINDOWS.find(w => w.value === window)?.days ?? 30;
  const [metric, setMetric] = useState<Metric>('failed');
  const [showForks, setShowForks] = useState(true);

  const { currentNetwork } = useNetwork();
  const { allForks } = useForks();
  const themeColors = useThemeColors();
  const {
    days,
    outcomes,
    firstSeen,
    entities,
    entityRows,
    imports,
    payloads,
    isLoading,
    error,
    timingLoading,
    timingError,
    clientRows,
    clientTopOperators,
    clientLoading,
    clientError,
  } = useEpochBoundaryData(windowDays);
  const labelledOperators = useMemo(
    () => [
      ...new Set([
        ...entities.map(e => e.operatorOrganisation),
        ...[...clientTopOperators.values()].map(t => t.operator),
      ]),
    ],
    [entities, clientTopOperators]
  );
  const { labels: entityLabels } = useValidatorLabels('operator_organisation', labelledOperators);

  const activation = useMemo(() => glamsterdamActivation(currentNetwork), [currentNetwork]);
  const gloasDay = activation?.day;
  const gloasActive = !!allForks.find(f => f.name === 'gloas')?.isActive;

  const coveredDays = useMemo(() => new Set(outcomes.map(r => r.day_start_date ?? '')), [outcomes]);
  const firstCovered = days.find(d => coveredDays.has(d));
  const splitsAtGloas =
    gloasActive && !!gloasDay && !!firstCovered && gloasDay > firstCovered && gloasDay <= days[days.length - 1]!;

  const top = largestFailingEntity(entities);
  const headline = useMemo(() => {
    const part = (title: string | undefined, include: (day: string) => boolean = () => true): HeadlinePart => {
      const slot0 = sumGroup(outcomes, '0', include);
      const rest = sumGroup(outcomes, '2-31', include);
      const topPart =
        top &&
        entityOutcomes(entityRows.filter(r => include(r.day_start_date ?? ''))).find(
          e => e.operatorOrganisation === top.operatorOrganisation
        );
      const withoutTop = topPart && {
        failures: failures(topPart.slot0),
        slot0: without(slot0, topPart.slot0),
        rest: without(rest, topPart.rest),
      };
      return { title, slot0, rest, withoutTop };
    };
    if (!splitsAtGloas || !gloasDay) return [part(undefined)];
    return [
      part('Before Gloas', d => d < gloasDay),
      part(`Since Gloas on ${formatDayLabel(gloasDay)}`, d => d >= gloasDay),
    ];
  }, [outcomes, entityRows, top, splitsAtGloas, gloasDay]);

  const firstGloasDay = gloasActive && activation ? firstForkDay(activation) : undefined;
  // Timing compares one regime: from the first whole Gloas day when the window holds the fork day, as import events
  // change at the fork and the fork day still holds pre-Gloas blocks
  const timingFrom =
    firstGloasDay && gloasDay && gloasDay >= days[0]! && gloasDay <= days[days.length - 1]! ? firstGloasDay : undefined;
  const includeTiming = useCallback((day: string) => !timingFrom || day >= timingFrom, [timingFrom]);

  const points = useMemo(() => dailyPoints(outcomes), [outcomes]);
  const labels = useMemo(() => points.map(p => formatDayLabel(p.day)), [points]);
  // Marks name the consensus fork (Gloas), as the page's copy does, not the combined upgrade (Glamsterdam)
  const forkMarkLines = useMemo(
    () =>
      showForks && currentNetwork
        ? createForkMarkLines({
            forks: allForks.map(fork => ({ ...fork, combinedName: undefined })),
            labels,
            genesisTime: currentNetwork.genesis_time,
            isDaily: true,
          })
        : [],
    [showForks, currentNetwork, allForks, labels]
  );

  const share = (count: number, slots: number): number | null => (slots > 0 ? (count / slots) * 100 : null);
  const trendSeries = [
    {
      name: 'Slot 0',
      color: themeColors.primary,
      lineWidth: 2,
      data: points.map(p => share(metric === 'failed' ? failures(p.slot0) : p.slot0.missed, p.slot0.slots)),
    },
    {
      name: 'Slots 2–31',
      color: themeColors.muted,
      data: points.map(p => share(metric === 'failed' ? failures(p.rest) : p.rest.missed, p.rest.slots)),
    },
  ];

  const medians0 = useMemo(() => dailyFirstSeenMedians(firstSeen, '0'), [firstSeen]);
  const mediansRest = useMemo(() => dailyFirstSeenMedians(firstSeen, '2-31'), [firstSeen]);
  const firstSeenSeries = [
    {
      name: 'Slot 0',
      color: themeColors.primary,
      lineWidth: 2,
      data: points.map(p => {
        const m = medians0.get(p.day);
        return m && m.blocks >= MIN_SAMPLE ? m.median / 1000 : null;
      }),
    },
    {
      name: 'Slots 2–31',
      color: themeColors.muted,
      data: points.map(p => {
        const m = mediansRest.get(p.day);
        return m ? m.median / 1000 : null;
      }),
    },
  ];
  const late0 = firstSeenSummary(firstSeen, '0', firstGloasDay);
  const lateRest = firstSeenSummary(firstSeen, '2-31', firstGloasDay);

  const positions = useMemo(() => sumByPosition(outcomes), [outcomes]);
  const positionSeries = [
    { name: 'Empty', color: themeColors.warning, key: (c: OutcomeCounts) => c.empty },
    { name: 'Orphaned', color: themeColors.accent, key: (c: OutcomeCounts) => c.orphaned },
    { name: 'Missed', color: themeColors.danger, key: (c: OutcomeCounts) => c.missed },
  ].map(s => ({
    name: s.name,
    color: s.color,
    seriesType: 'bar' as const,
    stack: 'outcome',
    data: positions.map(c => share(s.key(c), c.slots)),
  }));
  const slot0Position = positions[0];

  if (error) {
    return (
      <Container>
        <Header title="Epoch Boundary" />
        <Alert variant="error" title="Could not load the epoch boundary rollups" description={error.message} />
      </Container>
    );
  }

  return (
    <Container>
      <Header
        title="Epoch Boundary"
        description="How often the first slot of an epoch is missed, orphaned or left with an empty payload, against slots 2–31, and how late its blocks are first seen."
      />

      <div className="mb-6 flex flex-wrap items-center gap-6">
        <SegmentedControl
          options={WINDOWS}
          value={window}
          onChange={value => navigate({ search: prev => ({ ...prev, t: value }), replace: true })}
          ariaLabel="Time window"
        />
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">Forks</span>
          <Toggle checked={showForks} onChange={setShowForks} size="small" />
        </div>
      </div>

      {isLoading && outcomes.length === 0 ? (
        <EpochBoundarySkeleton />
      ) : outcomes.length === 0 ? (
        <Alert
          variant="info"
          title="No proposals in this range"
          description={`Lab has no slot outcomes for ${currentNetwork?.display_name ?? 'this network'} over the last ${windowDays} days yet.`}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {!gloasActive && (
            <Alert
              variant="info"
              description={`Gloas isn't active on ${currentNetwork?.display_name ?? 'this network'} yet, so every canonical block is full and empty payloads read n/a. Once it activates the charts mark it and the figures split before and after it.`}
            />
          )}
          {firstCovered && firstCovered > days[0]! && (
            <p className="text-sm text-muted">
              These rollups start on {formatDayLabel(firstCovered)}, so the window covers fewer than {windowDays} days.
            </p>
          )}

          {headline.map(part => (
            <div key={part.title ?? 'all'} className="flex flex-col gap-4">
              <HeadlineStats title={part.title} slot0={part.slot0} rest={part.rest} />
              {top && part.withoutTop && (
                <p className="text-sm text-muted">
                  Without {labelName(entityLabels, top.operatorOrganisation)}, the entity with the most slot-0 failures
                  ({part.withoutTop.failures.toLocaleString()} of {failures(part.slot0).toLocaleString()}), slot 0 is
                  orphaned or empty {rate(failures(part.withoutTop.slot0), part.withoutTop.slot0.slots)} of the time
                  against {rate(failures(part.withoutTop.rest), part.withoutTop.rest.slots)} at slots 2–31:{' '}
                  {formatRatio(
                    failures(part.withoutTop.slot0) / part.withoutTop.slot0.slots,
                    failures(part.withoutTop.rest) / part.withoutTop.rest.slots
                  ) ?? 'n/a'}{' '}
                  as often.
                </p>
              )}
            </div>
          ))}

          <Card
            title="Slot 0 against slots 2–31"
            subtitle={
              metric === 'failed'
                ? 'Daily share of proposals orphaned or left with an empty payload. Empty payloads start at Gloas.'
                : 'Daily share of proposals missed, with no block seen at all.'
            }
            actions={<SegmentedControl options={METRICS} value={metric} onChange={setMetric} ariaLabel="Outcome" />}
          >
            <MultiLineChart
              series={trendSeries}
              xAxis={{ type: 'category', labels }}
              yAxis={{ name: 'Proposals (%)', min: 0, formatter: v => `${v.toFixed(1)}%` }}
              height={260}
              showLegend
              legendPosition="top"
              connectNulls
              markLines={forkMarkLines}
            />
          </Card>

          <Card
            title="When blocks are first seen"
            subtitle="Daily median of each canonical block's median arrival across beacon nodes, from block_gossip events. Days with fewer than 20 slot-0 blocks are left out."
          >
            <MultiLineChart
              series={firstSeenSeries}
              xAxis={{ type: 'category', labels }}
              yAxis={{ name: 'Seconds from slot start', min: 0, formatter: v => `${v.toFixed(1)} s` }}
              height={240}
              showLegend
              legendPosition="top"
              connectNulls
              markLines={forkMarkLines}
            />
            <div className="mt-4 border-t border-border pt-4">
              <h4 className="text-sm/6 font-semibold text-foreground">
                First seen after the attestation deadline{' '}
                <span className="font-normal text-muted">4 s before Gloas, 3 s after</span>
              </h4>
              <dl className="mt-2 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted">Orphaned slot-0 blocks</dt>
                  <dd>
                    <ShareValue num={late0.orphanedLate} den={late0.orphaned} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Canonical slot-0 blocks</dt>
                  <dd>
                    <ShareValue num={late0.canonicalLate} den={late0.canonical} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Canonical blocks at slots 2–31</dt>
                  <dd>
                    <ShareValue num={lateRest.canonicalLate} den={lateRest.canonical} />
                  </dd>
                </div>
              </dl>
            </div>
          </Card>

          <SlotZeroTimingCard
            firstSeen={firstSeen}
            imports={imports}
            payloads={payloads}
            include={includeTiming}
            scope={timingFrom ? `Since Gloas, from ${formatDayLabel(timingFrom)}` : undefined}
            isLoading={timingLoading}
            error={timingError}
          />

          <Card
            title="Outcomes by position in the epoch"
            subtitle="Share of proposals at each slot of the epoch over the window that were missed, orphaned or empty."
          >
            <MultiLineChart
              series={positionSeries}
              xAxis={{ type: 'category', labels: positions.map((_, i) => String(i)), name: 'Slot in epoch' }}
              yAxis={{ name: 'Proposals (%)', min: 0, formatter: v => `${v.toFixed(1)}%` }}
              height={240}
              showLegend
              legendPosition="top"
            />
            {slot0Position && (
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm sm:grid-cols-5">
                <div>
                  <dt className="text-xs text-muted">Slot 0 proposals</dt>
                  <dd className="font-semibold text-foreground tabular-nums">{slot0Position.slots.toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Full</dt>
                  <dd className="font-semibold text-foreground tabular-nums">
                    {rate(slot0Position.full, slot0Position.slots)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Empty</dt>
                  <dd className="font-semibold text-foreground tabular-nums">
                    {gloasActive ? rate(slot0Position.empty, slot0Position.slots) : 'n/a before Gloas'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Orphaned</dt>
                  <dd className="font-semibold text-foreground tabular-nums">
                    {rate(slot0Position.orphaned, slot0Position.slots)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Missed</dt>
                  <dd className="font-semibold text-foreground tabular-nums">
                    {rate(slot0Position.missed, slot0Position.slots)}
                  </dd>
                </div>
              </dl>
            )}
          </Card>

          <Card
            title="By entity"
            subtitle="The operators with the most orphaned or empty slot-0 proposals over the window, from validator attribution, against their own slots 2–31."
          >
            {isLoading && entities.length === 0 ? (
              <LoadingContainer className="h-80" />
            ) : (
              <Table<EntityOutcomes>
                variant="nested"
                data={entities}
                getRowKey={row => row.operatorOrganisation}
                columns={[
                  {
                    header: 'Entity',
                    accessor: row => (
                      <EntityName
                        id={row.operatorOrganisation}
                        group="operator"
                        labels={entityLabels}
                        className={row.operatorOrganisation === 'unknown' ? 'text-muted' : 'text-foreground'}
                      />
                    ),
                  },
                  {
                    header: 'Slot 0',
                    accessor: row => <ShareValue num={failures(row.slot0)} den={row.slot0.slots} />,
                    cellClassName: 'tabular-nums',
                  },
                  {
                    header: 'Slots 2–31',
                    accessor: row => <ShareValue num={failures(row.rest)} den={row.rest.slots} />,
                    cellClassName: 'tabular-nums',
                  },
                  {
                    header: '×',
                    accessor: row =>
                      row.slot0.slots < MIN_SAMPLE || row.rest.slots < MIN_SAMPLE
                        ? '–'
                        : (formatRatio(failures(row.slot0) / row.slot0.slots, failures(row.rest) / row.rest.slots) ??
                          '–'),
                    cellClassName: 'text-right tabular-nums',
                    headerClassName: 'text-right',
                  },
                ]}
              />
            )}
          </Card>

          <ClientOutcomesCard
            rows={clientRows}
            topOperators={clientTopOperators}
            operatorLabels={entityLabels}
            networkLabel={currentNetwork?.display_name ?? 'this network'}
            agreement={currentNetwork ? INFERENCE_AGREEMENT[currentNetwork.name] : undefined}
            isLoading={clientLoading}
            error={clientError}
          />
        </div>
      )}
    </Container>
  );
}

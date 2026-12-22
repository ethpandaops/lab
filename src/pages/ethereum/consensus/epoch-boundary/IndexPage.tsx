import { Fragment, type JSX, useCallback, useMemo } from 'react';
import clsx from 'clsx';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Alert } from '@/components/Feedback/Alert';
import { InfoBox } from '@/components/Feedback/InfoBox';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { MultiLineChart, createForkMarkLines } from '@/components/Charts/MultiLine';
import { useNetwork } from '@/hooks/useNetwork';
import { useForks } from '@/hooks/useForks';
import { useThemeColors } from '@/hooks/useThemeColors';
import { firstForkDay, glamsterdamActivation, shiftDay } from '@/utils/glamsterdam';
import { formatDayLabel } from '@/utils/time';
import { EntityName } from '@/pages/ethereum/entities/components/EntityName';
import { StakalyticsCredit } from '@/pages/ethereum/entities/components/StakalyticsCredit';
import { useValidatorLabels } from '@/pages/ethereum/entities/hooks/useValidatorLabels';
import { usePayloadHistogram } from '@/pages/ethereum/consensus/builders/hooks/usePayloadHistogram';
import { operatorName, payloadSenders } from '@/pages/ethereum/consensus/builders/utils/builders';
import { ClientOutcomesCard } from '@/pages/ethereum/consensus/epoch-boundary/components/ClientOutcomesCard';
import { EpochBoundarySkeleton } from '@/pages/ethereum/consensus/epoch-boundary/components/EpochBoundarySkeleton';
import { ShareValue } from '@/pages/ethereum/consensus/epoch-boundary/components/ShareValue';
import { SlotZeroArrivalCard } from '@/pages/ethereum/consensus/epoch-boundary/components/SlotZeroArrivalCard';
import { SlotComparisonCard } from '@/pages/ethereum/consensus/epoch-boundary/components/SlotComparisonCard';
import { SlotZeroShareTable } from '@/pages/ethereum/consensus/epoch-boundary/components/SlotZeroShareTable';
import { SlotZeroTimingCard } from '@/pages/ethereum/consensus/epoch-boundary/components/SlotZeroTimingCard';
import { useEpochBoundaryData } from '@/pages/ethereum/consensus/epoch-boundary/hooks/useEpochBoundaryData';
import {
  CONTROL_CLASS,
  DEFAULT_WINDOW,
  INFERENCE_AGREEMENT,
  TABLE_ROWS,
  WINDOWS,
  type EpochBoundarySearch,
  type EpochBoundaryWindow,
} from '@/pages/ethereum/consensus/epoch-boundary/constants';
import {
  MIN_SAMPLE,
  OUTCOME_VIEWS,
  dailyFirstSeenMedians,
  dailyPoints,
  firstSeenSummary,
  formatRate,
  formatShareTick,
  isWholeDayOnSide,
  onSide,
  slot0FailuresBySource,
  operatorOutcomes,
  type ForkSide,
  type OutcomeCounts,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

const SIDES: { value: ForkSide; label: string }[] = [
  { value: 'since', label: 'Since Gloas' },
  { value: 'before', label: 'Before' },
];

/** Whose slot-0 blocks failed: a phone shows one table at a time */
const TABLES: { value: 'operator' | 'builder'; label: string }[] = [
  { value: 'operator', label: 'Orphaned, by operator' },
  { value: 'builder', label: 'Empty, by builder' },
];

/** A builder's name that wraps after the dots of a domain or the gap of a short address, never inside a word */
function WrappableName({ name }: { name: string }): JSX.Element {
  const parts = name.replace(/\.{3}|\.(?=[a-z]{3})/gi, '$&\n').split('\n');
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={part}>
          {i > 0 && <wbr />}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/** Lifts a mark's label clear of the axis name, in pixels */
const ABOVE_AXIS_NAME: [number, number] = [0, -15];

/** "19:12 UTC" */
const utcTime = (seconds: number): string => `${new Date(seconds * 1000).toISOString().slice(11, 16)} UTC`;

/**
 * Epoch Boundary page: how often the first slot of an epoch fails against slots 2–31, where it loses time, and whose
 * slots they are. A window that holds the Gloas fork shows one side of it at a time, counted from the fork itself.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate({ from: '/ethereum/consensus/epoch-boundary' });
  const search = useSearch({ from: '/ethereum/consensus/epoch-boundary' });
  const window: EpochBoundaryWindow = search.t ?? DEFAULT_WINDOW;
  const windowDays = WINDOWS.find(w => w.value === window)?.days ?? 30;
  const choose = (choice: Partial<EpochBoundarySearch>): void =>
    void navigate({ search: prev => ({ ...prev, ...choice }), replace: true, resetScroll: false });

  const { currentNetwork } = useNetwork();
  const { allForks } = useForks();
  const themeColors = useThemeColors();
  const data = useEpochBoundaryData(windowDays);
  const { days, fork, outcomes, firstSeen, operatorRows, clientRows } = data;
  const networkLabel = currentNetwork?.display_name ?? 'this network';

  const activation = useMemo(() => glamsterdamActivation(currentNetwork), [currentNetwork]);
  const gloasActive = !!allForks.find(f => f.name === 'gloas')?.isActive;
  const lastDay = days[days.length - 1] ?? '';
  const firstCovered = useMemo(() => {
    const covered = new Set(outcomes.map(r => r.day_start_date ?? ''));
    return days.find(d => covered.has(d));
  }, [days, outcomes]);
  const hasBothSides = !!fork && !!firstCovered && firstCovered < fork.day;
  // The window alone says whether it reaches both sides, so the control holds its place while the rows load
  const offersSides = data.isLoading ? !!activation && days.slice(1).includes(activation.day) : hasBothSides;
  const side: ForkSide = hasBothSides && search.side === 'before' ? 'before' : 'since';
  // Whether the slots on show can have empty payloads
  const showsGloas = gloasActive && side === 'since' && !!activation && lastDay >= activation.day;
  const table = showsGloas ? (search.by ?? 'operator') : 'operator';

  const sideRows = useMemo(() => onSide(outcomes, fork, side), [outcomes, fork, side]);
  const beforeRows = useMemo(
    () => (hasBothSides && side === 'since' ? onSide(outcomes, fork, 'before') : undefined),
    [hasBothSides, side, outcomes, fork]
  );
  const operators = useMemo(() => operatorOutcomes(onSide(operatorRows, fork, side)), [operatorRows, fork, side]);
  const sideClientRows = useMemo(() => onSide(clientRows, fork, side), [clientRows, fork, side]);
  const listedOperators = operators.filter(o => o.slot0.orphaned > 0).slice(0, TABLE_ROWS);
  const { labels } = useValidatorLabels(
    'operator_organisation',
    listedOperators.map(o => o.operator)
  );
  const gloasDays = useMemo(() => days.filter(day => !!activation && day >= activation.day), [days, activation]);
  const payloads = usePayloadHistogram(gloasDays, showsGloas);
  const senders = useMemo(
    () =>
      payloadSenders(payloads.rows, payloads.operatorOf)
        .filter(sender => sender.slot0.empty > 0)
        .sort((a, b) => b.slot0.empty - a.slot0.empty || b.slot0.blocks - a.slot0.blocks),
    [payloads.rows, payloads.operatorOf]
  );
  const builderEmpties = senders.filter(sender => sender.sender !== null);
  const emptyCount = builderEmpties.reduce((a, sender) => a + sender.slot0.empty, 0);
  const emptySeen = builderEmpties.reduce((a, sender) => a + sender.slot0EmptySeen, 0);

  // Timing rollups hold a median per day, so they can't split the fork day and leave it out
  const forkDay = fork?.day;
  const includeDay = useCallback((day: string) => isWholeDayOnSide(day, forkDay, side), [forkDay, side]);
  const wholeDayScope = !forkDay
    ? undefined
    : side === 'since'
      ? `From ${formatDayLabel(shiftDay(forkDay, 1))}`
      : `To ${formatDayLabel(shiftDay(forkDay, -1))}`;
  const forkLabel = activation && `${formatDayLabel(activation.day)}, ${utcTime(activation.timestamp)}`;
  const scope =
    firstCovered &&
    `${fork && side === 'since' ? forkLabel : formatDayLabel(firstCovered)} to ${
      fork && side === 'before' ? forkLabel : formatDayLabel(lastDay)
    }`;

  const points = useMemo(() => dailyPoints(outcomes), [outcomes]);
  const labelsByDay = useMemo(() => points.map(p => formatDayLabel(p.day)), [points]);
  // Marks name the consensus fork (Gloas), as the page's copy does, not the combined upgrade (Glamsterdam)
  const forkMarkLines = useMemo(
    () =>
      currentNetwork
        ? createForkMarkLines({
            forks: allForks.map(f => ({ ...f, combinedName: undefined })),
            labels: labelsByDay,
            genesisTime: currentNetwork.genesis_time,
            isDaily: true,
          }).map(mark => ({
            ...mark,
            labelOrientation: 'horizontal' as const,
            // The axis name fills the row above the left half of a phone's plot, so a label there goes above the name
            ...(labelsByDay.indexOf(String(mark.xValue)) < labelsByDay.length / 2 && { distance: ABOVE_AXIS_NAME }),
          }))
        : [],
    [currentNetwork, allForks, labelsByDay]
  );

  // Without empty payloads, orphaned or empty is orphaned
  const outcomeViews = showsGloas
    ? OUTCOME_VIEWS
    : OUTCOME_VIEWS.filter(o => o.value !== 'failed' && o.value !== 'empty');
  const shownOutcome =
    outcomeViews.find(o => o.value === (search.outcome ?? 'failed')) ?? outcomeViews.find(o => o.value === 'orphaned')!;
  const trend = (countsOf: (p: (typeof points)[number]) => OutcomeCounts): (number | null)[] =>
    points.map(p => {
      const counts = countsOf(p);
      const beforeGloas = shownOutcome.value === 'empty' && (!activation || p.day < activation.day);
      return counts.slots > 0 && !beforeGloas ? (shownOutcome.count(counts) / counts.slots) * 100 : null;
    });
  const trendSeries = [
    { name: 'Slot 0', color: themeColors.primary, lineWidth: 2, data: trend(p => p.slot0) },
    { name: 'Slots 2–31', color: themeColors.muted, lineStyle: 'dashed' as const, data: trend(p => p.rest) },
  ];

  const medians0 = useMemo(() => dailyFirstSeenMedians(firstSeen, '0'), [firstSeen]);
  const mediansRest = useMemo(() => dailyFirstSeenMedians(firstSeen, '2-31'), [firstSeen]);
  const medianSeconds = (medians: typeof medians0): (number | null)[] =>
    points.map(p => {
      const m = medians.get(p.day);
      return m && m.blocks >= MIN_SAMPLE ? m.median / 1000 : null;
    });
  const sideFirstSeen = firstSeen.filter(r => includeDay(r.day_start_date ?? ''));
  const firstGloasDay = gloasActive && activation ? firstForkDay(activation) : undefined;
  const late0 = firstSeenSummary(sideFirstSeen, '0', firstGloasDay);
  const lateRest = firstSeenSummary(sideFirstSeen, '2-31', firstGloasDay);

  const agreement = currentNetwork && INFERENCE_AGREEMENT[currentNetwork.name];
  const bySource = useMemo(() => slot0FailuresBySource(sideClientRows), [sideClientRows]);
  const clientFailures = bySource.graffiti + bySource.inferred + bySource.none;
  const sourceShare = (count: number): string => formatRate(count, clientFailures) ?? 'n/a';
  const method: [string, string][] = [
    ['Orphaned', 'Seen, but not on the finalized chain.'],
    // The comparison defines it whenever it counts empty blocks
    ...(gloasActive && !showsGloas
      ? [['Empty', 'The block landed without its payload.'] satisfies [string, string]]
      : []),
    ['Missed', 'No block was seen.'],
    ['Full', 'The block landed, and since Gloas its payload did too.'],
    ['Slots 2–31', 'Slot 1 is left out, because its proposer decides whether a late slot-0 block is orphaned.'],
    [
      'Times',
      "A block is seen when the median beacon node has it. The stages and the daily median count canonical blocks; the arrival curve adds orphaned ones. Medians average each day's, weighted by its count, and leave the fork day out. Payload times pool every builder payload that made it on chain, in 100 ms steps, so self-built and empty blocks aren't in them.",
    ],
    [
      'Block to head',
      "From block_gossip to head event on Xatu's own nodes. n counts each block once per node. Grandine and Silver are left out because their block_gossip event fires at or after import. For Gloas blocks so are Teku, whose head event waits for the payload, and Lighthouse, whose slot-0 head event comes seconds after the block.",
    ],
    [
      'Client*',
      [
        "The block's own graffiti, else the validator's latest client graffiti within 365 days.",
        clientFailures > 0 &&
          `At slot 0, ${sourceShare(bySource.graffiti)} of the ${clientFailures.toLocaleString()} blocks counted name their own client, ${sourceShare(bySource.inferred)} take it from an earlier block and ${sourceShare(bySource.none)} have none.`,
        agreement != null &&
          `On ${networkLabel} the two agree ${(agreement * 100).toFixed(1)}% of the time (canonical slot-0 blocks, Dec 2025 to Dec 2026).`,
      ]
        .filter(Boolean)
        .join(' '),
    ],
  ];

  const byClient = (
    <ClientOutcomesCard
      rows={sideClientRows}
      gloas={showsGloas}
      isLoading={data.clientLoading}
      error={data.clientError}
    />
  );

  if (data.error) {
    return (
      <Container>
        <Header title="Epoch Boundary" />
        <Alert variant="error" title="Could not load slot outcomes" description={data.error.message} />
      </Container>
    );
  }

  return (
    <Container>
      <Header title="Epoch Boundary" description="How slot 0, the first of each epoch, compares with slots 2–31" />

      <div className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-3 sm:gap-x-4">
        <SegmentedControl
          options={WINDOWS}
          value={window}
          onChange={value => choose({ t: value })}
          ariaLabel="Time window"
          className={CONTROL_CLASS}
        />
        {offersSides && (
          <SegmentedControl
            options={SIDES}
            value={search.side ?? 'since'}
            onChange={value => choose({ side: value === 'before' ? value : undefined })}
            ariaLabel="Side of the Gloas fork"
            className={CONTROL_CLASS}
          />
        )}
        {scope && <span className="text-sm/6 text-muted">{scope}</span>}
      </div>

      {data.isLoading ? (
        <EpochBoundarySkeleton />
      ) : outcomes.length === 0 ? (
        <Alert
          variant="info"
          title="No proposals in this range"
          description={`Lab has no slot outcomes for ${networkLabel} over the last ${windowDays} days yet.`}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <SlotComparisonCard
            rows={sideRows}
            beforeRows={beforeRows}
            gloas={showsGloas}
            views={outcomeViews}
            view={shownOutcome}
            onViewChange={value => choose({ outcome: value === 'failed' ? undefined : value })}
            daily={
              <MultiLineChart
                series={trendSeries}
                xAxis={{ type: 'category', labels: labelsByDay }}
                yAxis={{ name: 'Share of proposals', min: 0, formatter: formatShareTick }}
                height={240}
                showLegend
                legendPosition="top"
                connectNulls
                markLines={forkMarkLines}
              />
            }
          />

          <div className="grid items-start gap-4 *:min-w-0 xl:grid-cols-2">
            {showsGloas && (
              <SegmentedControl
                options={TABLES}
                value={table}
                onChange={value => choose({ by: value === 'builder' ? value : undefined })}
                ariaLabel="Slot-0 blocks"
                className={clsx('justify-self-start xl:hidden', CONTROL_CLASS)}
              />
            )}
            <Card title="Orphaned at slot 0, by operator" className={clsx(table !== 'operator' && 'max-xl:hidden')}>
              {data.operatorsLoading ? (
                <LoadingContainer className="h-80" />
              ) : listedOperators.length === 0 ? (
                <p className="text-sm text-muted">No slot-0 block was orphaned in this range.</p>
              ) : (
                <div className="flex flex-col gap-4">
                  <SlotZeroShareTable
                    nameHeader="Operator"
                    outcome="orphaned"
                    rows={listedOperators.map(o => ({
                      id: o.operator,
                      name: (
                        <EntityName
                          id={o.operator}
                          group="operator"
                          labels={labels}
                          className={o.operator === 'unknown' ? 'text-muted' : 'text-foreground'}
                        />
                      ),
                      slot0: { num: o.slot0.orphaned, den: o.slot0.slots },
                      rest: { num: o.rest.orphaned, den: o.rest.slots },
                    }))}
                  />
                  <p className="text-xs text-muted">A staking pool&apos;s row can cover many node operators.</p>
                </div>
              )}
            </Card>
            {showsGloas ? (
              <Card title="Empty at slot 0, by builder" className={clsx(table !== 'builder' && 'max-xl:hidden')}>
                {payloads.error ? (
                  <Alert variant="error" title="Could not load builders" description={payloads.error.message} />
                ) : payloads.isLoading ? (
                  <LoadingContainer className="h-80" />
                ) : senders.length === 0 ? (
                  <p className="text-sm text-muted">
                    {payloads.rows.length === 0
                      ? 'No payload arrivals for these days yet.'
                      : 'No slot-0 block was empty in this range.'}
                  </p>
                ) : (
                  <div className="flex flex-col gap-4">
                    <SlotZeroShareTable
                      nameHeader="Builder"
                      outcome="empty"
                      rows={senders.slice(0, TABLE_ROWS).map(s => ({
                        id: s.sender?.key ?? 'self-built',
                        name: s.sender ? <WrappableName name={operatorName(s.sender)} /> : 'Self-built',
                        slot0: { num: s.slot0.empty, den: s.slot0.blocks },
                        rest: { num: s.rest.empty, den: s.rest.blocks },
                      }))}
                    />
                    {emptyCount > 0 && (
                      <p className="text-xs text-muted">
                        {emptySeen.toLocaleString()} of the {emptyCount.toLocaleString()} missing builder payloads did
                        reach beacon nodes.
                      </p>
                    )}
                  </div>
                )}
              </Card>
            ) : (
              byClient
            )}
          </div>

          <SlotZeroTimingCard
            firstSeen={firstSeen}
            imports={data.imports}
            payloads={payloads.rows}
            include={includeDay}
            scope={wholeDayScope}
            deadlines={
              showsGloas
                ? [
                    { label: 'Votes due', ms: 3000 },
                    { label: 'Payload due', ms: 6000 },
                  ]
                : [{ label: 'Votes due', ms: 4000 }]
            }
            isLoading={data.timingLoading || payloads.isLoading}
            error={data.timingError ?? payloads.error}
          />

          <SlotZeroArrivalCard
            days={days}
            include={includeDay}
            scope={wholeDayScope}
            crossesFork={hasBothSides}
            votesDueMs={showsGloas ? 3000 : 4000}
            forkTime={activation?.timestamp}
            view={search.arrival ?? 'all'}
            onViewChange={value => choose({ arrival: value === 'all' ? undefined : value })}
            daily={
              <>
                <MultiLineChart
                  series={[
                    { name: 'Slot 0', color: themeColors.primary, lineWidth: 2, data: medianSeconds(medians0) },
                    {
                      name: 'Slots 2–31',
                      color: themeColors.muted,
                      lineStyle: 'dashed',
                      data: medianSeconds(mediansRest),
                    },
                  ]}
                  xAxis={{ type: 'category', labels: labelsByDay }}
                  yAxis={{ name: 'Seconds from slot start', min: 0, formatter: v => `${v.toFixed(1)} s` }}
                  height={240}
                  showLegend
                  legendPosition="top"
                  connectNulls
                  markLines={forkMarkLines}
                />
                <p className="mt-4 text-xs text-muted">Days with fewer than {MIN_SAMPLE} slot-0 blocks are left out.</p>
              </>
            }
            late={
              <div>
                <h4 className="text-sm/6 font-semibold text-foreground">Seen after votes were due</h4>
                <dl className="mt-3 flex flex-col gap-2 text-sm sm:gap-4">
                  {[
                    { term: 'Slot 0, orphaned', num: late0.orphanedLate, den: late0.orphaned },
                    { term: 'Slot 0, canonical', num: late0.canonicalLate, den: late0.canonical },
                    { term: 'Slots 2–31, canonical', num: lateRest.canonicalLate, den: lateRest.canonical },
                  ].map(({ term, num, den }) => (
                    <div key={term} className="flex items-baseline justify-between gap-4 sm:block">
                      <dt className="text-xs text-muted">{term}</dt>
                      <dd>
                        <ShareValue num={num} den={den} className="max-sm:flex-row-reverse max-sm:gap-2" />
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            }
          />

          {showsGloas && byClient}

          <InfoBox summary="How this is measured">
            <dl className="grid gap-3">
              {method.map(([term, text]) => (
                <div key={term}>
                  <dt className="font-semibold text-foreground">{term}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </InfoBox>
          <StakalyticsCredit />
        </div>
      )}
    </Container>
  );
}

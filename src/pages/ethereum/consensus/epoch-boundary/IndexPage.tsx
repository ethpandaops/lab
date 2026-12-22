import { type JSX, useCallback, useMemo } from 'react';
import clsx from 'clsx';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Container } from '@/components/Layout/Container';
import { Header } from '@/components/Layout/Header';
import { Card } from '@/components/Layout/Card';
import { Disclosure } from '@/components/Layout/Disclosure';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { Alert } from '@/components/Feedback/Alert';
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
import { labelName } from '@/pages/ethereum/entities/utils/labels';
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
  isWholeDayOnSide,
  onSide,
  shareAxisFormatter,
  operatorOutcomes,
  operatorSlot0ByDay,
  topOperatorByClient,
  topOrphanOperator,
  without,
  type ClientTopOperator,
  type ForkSide,
  type OutcomeCounts,
} from '@/pages/ethereum/consensus/epoch-boundary/utils/epoch-boundary';

const SIDES: { value: ForkSide; label: string }[] = [
  { value: 'since', label: 'Since Gloas' },
  { value: 'before', label: 'Before' },
];

/** Whose slot-0 blocks failed: a phone shows one table at a time */
const TABLES: { value: 'operator' | 'sender'; label: string }[] = [
  { value: 'operator', label: 'Orphaned, by operator' },
  { value: 'sender', label: 'Empty, by payload sender' },
];

const NO_TOP_OPERATORS = new Map<string, ClientTopOperator>();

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
  const { days, fork, outcomes, firstSeen, operatorRows, clientRows, clientOperatorRows } = data;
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
  const top = topOrphanOperator(operators);
  const topBefore = useMemo(
    () =>
      top && beforeRows
        ? operatorOutcomes(onSide(operatorRows, fork, 'before')).find(o => o.operator === top.operator)?.slot0
        : undefined,
    [top, beforeRows, operatorRows, fork]
  );
  const clientTopOperators = useMemo(
    () => (data.clientLoading ? NO_TOP_OPERATORS : topOperatorByClient(onSide(clientOperatorRows, fork, side))),
    [data.clientLoading, clientOperatorRows, fork, side]
  );
  const sideClientRows = useMemo(() => onSide(clientRows, fork, side), [clientRows, fork, side]);
  const listedOperators = operators.filter(o => o.slot0.orphaned > 0).slice(0, TABLE_ROWS);
  const { labels } = useValidatorLabels('operator_organisation', [
    ...new Set([...listedOperators.map(o => o.operator), ...[...clientTopOperators.values()].map(t => t.operator)]),
  ]);
  const topName = top && labelName(labels, top.operator);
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
      ? `From ${formatDayLabel(shiftDay(forkDay, 1))}, the first whole day after the fork`
      : `To ${formatDayLabel(shiftDay(forkDay, -1))}, the last whole day before the fork`;
  const forkLabel = activation && `${formatDayLabel(activation.day)} ${utcTime(activation.timestamp)}`;
  const scope = !firstCovered
    ? ''
    : !fork
      ? `${formatDayLabel(firstCovered)} to ${formatDayLabel(lastDay)}`
      : side === 'since'
        ? `From the fork, ${forkLabel}, to ${formatDayLabel(lastDay)}`
        : `${formatDayLabel(firstCovered)} to the fork, ${forkLabel}`;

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
          })
        : [],
    [currentNetwork, allForks, labelsByDay]
  );
  const topByDay = useMemo(
    () => (top ? operatorSlot0ByDay(operatorRows, top.operator) : undefined),
    [operatorRows, top]
  );

  // Without empty payloads, orphaned or empty is orphaned
  const outcomeViews = gloasActive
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
    ...(topByDay && topName
      ? [
          {
            name: `Slot 0 without ${topName}`,
            color: themeColors.primary,
            lineStyle: 'dashed' as const,
            showEndLabel: false,
            data: trend(p => {
              const part = topByDay.get(p.day);
              return part ? without(p.slot0, part) : p.slot0;
            }),
          },
        ]
      : []),
    { name: 'Slots 2–31', color: themeColors.muted, data: trend(p => p.rest) },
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

  if (data.error) {
    return (
      <Container>
        <Header title="Epoch Boundary" />
        <Alert variant="error" title="Could not load the epoch boundary rollups" description={data.error.message} />
      </Container>
    );
  }

  return (
    <Container>
      <Header
        title="Epoch Boundary"
        description="How often the first slot of an epoch fails, where it loses time, and whose slots they are"
      />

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
          {!gloasActive && (
            <Alert
              variant="info"
              description={`Gloas isn't active on ${networkLabel} yet, so no block can land without its payload and empty blocks read n/a.`}
            />
          )}
          {firstCovered && firstCovered > days[0]! && (
            <p className="text-sm text-muted">
              These rollups start on {formatDayLabel(firstCovered)}, so the window covers fewer than {windowDays} days.
            </p>
          )}

          <SlotComparisonCard
            rows={sideRows}
            scope={scope}
            beforeRows={beforeRows}
            gloas={showsGloas}
            topOperator={
              top && topName
                ? { name: topName, now: top, before: topBefore, restLoading: data.operatorsLoading }
                : undefined
            }
            views={outcomeViews}
            view={shownOutcome}
            onViewChange={value => choose({ outcome: value === 'failed' ? undefined : value })}
            daily={
              <MultiLineChart
                series={trendSeries}
                xAxis={{ type: 'category', labels: labelsByDay }}
                yAxis={{ name: 'Proposals (%)', min: 0, formatter: shareAxisFormatter(trendSeries) }}
                height="100%"
                showLegend
                legendPosition="top"
                endLabels={false}
                connectNulls
                markLines={forkMarkLines}
              />
            }
          />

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
            operator={top && topName ? { id: top.operator, name: topName } : undefined}
            include={includeDay}
            scope={wholeDayScope}
            votesDueMs={showsGloas ? 3000 : 4000}
            forkTime={activation?.timestamp}
            view={search.arrival ?? 'blocks'}
            onViewChange={value => choose({ arrival: value === 'blocks' ? undefined : value })}
            daily={
              <MultiLineChart
                series={[
                  { name: 'Slot 0', color: themeColors.primary, lineWidth: 2, data: medianSeconds(medians0) },
                  { name: 'Slots 2–31', color: themeColors.muted, data: medianSeconds(mediansRest) },
                ]}
                xAxis={{ type: 'category', labels: labelsByDay }}
                yAxis={{ name: 'Seconds from slot start', min: 0, formatter: v => `${v.toFixed(1)} s` }}
                height={240}
                showLegend
                legendPosition="top"
                connectNulls
                markLines={forkMarkLines}
              />
            }
          >
            <div className="mt-4 border-t border-border pt-4">
              <h4 className="text-sm/6 font-semibold text-foreground">
                First seen after votes were due{' '}
                <span className="font-normal text-muted">
                  {showsGloas ? '3 s' : '4 s'} into the slot{wholeDayScope ? `. ${wholeDayScope}.` : ''}
                </span>
              </h4>
              <dl className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3 sm:gap-3">
                {[
                  { term: 'Orphaned slot-0 blocks', num: late0.orphanedLate, den: late0.orphaned },
                  { term: 'Canonical slot-0 blocks', num: late0.canonicalLate, den: late0.canonical },
                  { term: 'Canonical blocks at slots 2–31', num: lateRest.canonicalLate, den: lateRest.canonical },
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
          </SlotZeroArrivalCard>

          <div className={clsx('grid gap-4 *:min-w-0', showsGloas && 'lg:grid-cols-2')}>
            {showsGloas && (
              <SegmentedControl
                options={TABLES}
                value={table}
                onChange={value => choose({ by: value === 'sender' ? value : undefined })}
                ariaLabel="Slot-0 blocks"
                className={clsx('justify-self-start lg:hidden', CONTROL_CLASS)}
              />
            )}
            <Card
              title="Orphaned slot-0 blocks, by operator"
              subtitle="Who proposed them"
              className={clsx(table !== 'operator' && 'max-lg:hidden')}
            >
              {data.operatorsLoading ? (
                <LoadingContainer className="h-80" />
              ) : listedOperators.length === 0 ? (
                <p className="text-sm text-muted">No slot-0 block was orphaned in this range.</p>
              ) : (
                <SlotZeroShareTable
                  nameHeader="Operator"
                  tone="accent"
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
              )}
            </Card>
            {showsGloas && (
              <Card
                title="Empty slot-0 blocks, by payload sender"
                subtitle="Blocks that landed without their payload, by who had to publish it"
                className={clsx(table !== 'sender' && 'max-lg:hidden')}
              >
                {payloads.error ? (
                  <Alert variant="error" title="Could not load payload senders" description={payloads.error.message} />
                ) : payloads.isLoading ? (
                  <LoadingContainer className="h-80" />
                ) : senders.length === 0 ? (
                  <p className="text-sm text-muted">
                    {payloads.rows.length === 0
                      ? 'No payload arrivals for these days yet.'
                      : 'No slot-0 block landed without its payload in this range.'}
                  </p>
                ) : (
                  <div className="flex flex-col gap-4">
                    <SlotZeroShareTable
                      nameHeader="Sender"
                      tone="warning"
                      rows={senders.slice(0, TABLE_ROWS).map(s => ({
                        id: s.sender?.key ?? 'self-built',
                        name: s.sender ? operatorName(s.sender) : 'Self-built, by the proposer',
                        slot0: { num: s.slot0.empty, den: s.slot0.blocks },
                        rest: { num: s.rest.empty, den: s.rest.blocks },
                      }))}
                    />
                    {emptyCount > 0 && (
                      <p className="text-xs text-muted">
                        Beacon nodes saw {emptySeen.toLocaleString()} of the {emptyCount.toLocaleString()} payloads
                        builders&apos; empty slot-0 blocks landed without.
                      </p>
                    )}
                  </div>
                )}
              </Card>
            )}
          </div>

          <ClientOutcomesCard
            rows={sideClientRows}
            topOperators={clientTopOperators}
            operatorLabels={labels}
            networkLabel={networkLabel}
            agreement={currentNetwork ? INFERENCE_AGREEMENT[currentNetwork.name] : undefined}
            isLoading={data.clientLoading}
            error={data.clientError}
          />

          <Disclosure title="How this is measured">
            <dl className="grid gap-3 text-sm text-muted *:max-w-3xl">
              {[
                ['Orphaned', "A block was seen but isn't on the finalized chain."],
                [
                  'Empty',
                  "The block landed, but without its payload: the next block was built without it. It isn't a missed slot. Starts at Gloas.",
                ],
                ['Missed', 'No block was seen.'],
                [
                  'Slots 2–31',
                  'The baseline leaves slot 1 out, because its proposer decides whether a late slot-0 block is orphaned.',
                ],
                [
                  'Median times',
                  "Averages of daily medians, weighted by each day's count. Payload times pool every day's payloads instead, from counts in 100 ms steps. The fork day holds slots from both sides, so times leave it out.",
                ],
                [
                  'Block to head',
                  "From a node's block_gossip event to its head event, on Xatu's own nodes. Grandine and Silver are left out because that event fires at or after import. For Gloas blocks, so are Teku, whose head event waits for the payload, and Lighthouse, whose slot-0 head event comes seconds after the block.",
                ],
              ].map(([term, text]) => (
                <div key={term}>
                  <dt className="font-semibold text-foreground">{term}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </Disclosure>
          <StakalyticsCredit />
        </div>
      )}
    </Container>
  );
}

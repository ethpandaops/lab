import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type JSX } from 'react';
import clsx from 'clsx';

import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { Container } from '@/components/Layout/Container';
import { useThemeColors } from '@/hooks/useThemeColors';
import { StakalyticsCredit } from '@/pages/ethereum/entities/components/StakalyticsCredit';
import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import { THRESHOLDS } from '@/pages/ethereum/pqai/orbit/constants';
import { daysBefore, isAggregate } from '@/pages/ethereum/pqai/orbit/utils/core';
import { formatEth, percent } from '@/pages/ethereum/pqai/orbit/utils/format';
import { ActionsMenu } from '@/pages/ethereum/pqai/simulator/components/ActionsMenu';
import { Answers } from '@/pages/ethereum/pqai/simulator/components/Answers';
import { CoreRings, type RingPart } from '@/pages/ethereum/pqai/simulator/components/CoreRings';
import { ForkTimeline, type Timeline } from '@/pages/ethereum/pqai/simulator/components/ForkTimeline';
import { Hint } from '@/pages/ethereum/pqai/simulator/components/Hint';
import { HoldersTable, type HolderRow } from '@/pages/ethereum/pqai/simulator/components/HoldersTable';
import { HowItWorks } from '@/pages/ethereum/pqai/simulator/components/HowItWorks';
import { MergeSlider } from '@/pages/ethereum/pqai/simulator/components/MainControls';
import { RangeStats, type RangeStat } from '@/pages/ethereum/pqai/simulator/components/RangeStats';
import { ScenarioBar } from '@/pages/ethereum/pqai/simulator/components/ScenarioBar';
import { SnapshotNote } from '@/pages/ethereum/pqai/simulator/components/SnapshotNote';
import { RulesTable } from '@/pages/ethereum/pqai/simulator/components/RulesTable';
import { StripKey } from '@/pages/ethereum/pqai/simulator/components/RunStrip';
import { ScenarioControls } from '@/pages/ethereum/pqai/simulator/components/ScenarioControls';
import { SettingsPanel } from '@/pages/ethereum/pqai/simulator/components/SettingsPanel';
import { SimulatorHeader } from '@/pages/ethereum/pqai/simulator/components/SimulatorHeader';
import { SimulatorSkeleton } from '@/pages/ethereum/pqai/simulator/components/SimulatorSkeleton';
import { ViewSwitch } from '@/pages/ethereum/pqai/simulator/components/ViewSwitch';
import { WordMenu } from '@/pages/ethereum/pqai/simulator/components/WordMenu';
import { coreLines, holderRuns, MORE, partsOrder, REST, todayLine } from '@/pages/ethereum/pqai/simulator/utils/lines';
import {
  DEFAULT_SCENARIO,
  epochsBetweenTurns,
  mergedText,
  daysToRegister,
  MAX_BALANCES,
  mergerCount,
  passingText,
  registerDays,
  scenarioName,
  runsGiving,
  usualCounts,
  viewInfo,
  VIEWS,
  withView,
  type Scenario,
} from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { LARGEST, type SimulationResult, type Spread } from '@/pages/ethereum/pqai/simulator/utils/simulation';
import { formatCompact } from '@/pages/ethereum/validators/utils/overview';
import { formatDayLabel } from '@/utils/time';

import type { SimulatorViewProps } from './SimulatorView.types';

/** Who counts as a holder in each view */
const WHO: Record<Scenario['by'], string> = {
  owner: "Whoever's ETH it is: a fund, an exchange, a treasury or a staking pool.",
  organisation:
    "Who the ETH is staked with. A staking company counts its clients' ETH as its own here, and decides who merges in this view.",
  operator_organisation: 'Who runs the validators and holds the keys that sign their votes.',
};
/** The most a validator can hold before the fork */
const TODAYS_CAP = MAX_BALANCES[0];
/** Smallest share of the core named under the rings, where there is no room beside them */
const NAMED = 0.018;

/** Who holds the core, as rings around the answer, with the scenario that shapes it and what else it changes */
export function SimulatorView({
  scenario,
  onScenario,
  shown,
  running,
  failed,
  onRetry,
  pinned,
  onPin,
  onUnpin,
  link,
  day,
  today,
  holders,
  largest,
  charted,
  colors,
  restColor,
  names,
  forks,
  through,
  withQueues,
  span,
  older,
}: SimulatorViewProps): JSX.Element {
  const result = shown?.result ?? null;
  /** What the results on screen answer, which trails the controls while a run is in progress */
  const answered = shown?.scenario ?? scenario;
  const [sheet, setSheet] = useState<'advanced' | 'how' | null>(null);
  const [focus, setFocus] = useState(0);
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const holder = hovered ?? selected;
  const howId = useId();
  const chartRef = useRef<HTMLDivElement>(null);
  const theme = useThemeColors();

  const needed = useMemo(() => result?.runs.map(r => r.needed) ?? [], [result]);
  const usual = useMemo(() => usualCounts(needed), [needed]);
  const order = useMemo(() => (result ? partsOrder(result, charted) : []), [result, charted]);
  const parts = useMemo((): RingPart[] => {
    const named = order.map(id => ({
      id,
      name: id === REST || id === MORE ? 'Everyone else' : names.name(id).replace(/ \(.*\)$/, ''),
      color: id === UNATTRIBUTED ? theme.muted : (colors[charted.indexOf(id)] ?? restColor),
      share: result?.holders.find(h => h.entity === id)?.share.median ?? 0,
    }));
    const left = Math.max(0, 1 - named.reduce((sum, p) => sum + p.share, 0));
    return named.map(p => (p.id === REST ? { ...p, share: left } : p));
  }, [order, result, charted, colors, restColor, names, theme.muted]);
  const lines = useMemo(() => (result ? coreLines(result, order, focus) : []), [result, order, focus]);
  const pinnedLines = useMemo(() => pinned && coreLines(pinned.result, order, focus), [pinned, order, focus]);
  const now = useMemo(() => today && todayLine(today, order, focus), [today, order, focus]);

  /** What the numbers below the rings show. They catch up once the rings have moved, so a slider stays smooth */
  const details = useDeferredValue(result);
  const [firstRun] = details?.runs ?? [];
  const certain =
    details?.runs.every(r => r.coreEth === firstRun?.coreEth && r.validators === firstRun.validators) ?? false;
  const rows = useMemo((): HolderRow[] => {
    if (!details || !today) return [];
    return details.holders
      .slice(0, details.shares.length / details.runs.length)
      .filter(h => h.entity === UNATTRIBUTED || !isAggregate(h.entity))
      .map(h => ({
        id: h.entity,
        color: colors[charted.indexOf(h.entity)] ?? (h.entity === UNATTRIBUTED ? theme.muted : restColor),
        runs: holderRuns(details, h.entity),
        share: h.share,
        today: (today.entities.find(e => e.entity === h.entity)?.coreEth ?? 0) / today.coreEth,
        pinned: pinned ? (pinned.result.holders.find(p => p.entity === h.entity)?.share.median ?? 0) : null,
        passing: h.passing.map(p => Math.round(p * details.runs.length)),
        validators: h.validators,
        validatorsToday: holders.get(h.entity)?.validators ?? null,
      }));
  }, [details, today, holders, pinned, charted, colors, restColor, theme.muted]);
  const max = useMemo(
    () => rows.reduce((most, r) => Math.max(most, r.today, r.pinned ?? 0, ...r.runs), 0.1) * 1.02,
    [rows]
  );

  const stats = useMemo((): RangeStat[] => {
    if (!details || !today) return [];
    const third = (s: Spread): Spread => ({ median: s.median / 3, low: s.low / 3, high: s.high / 3 });
    const p = pinned?.result;
    return [
      {
        name: 'Slashed to revert finality',
        now: 'Core today',
        values: details.runs.map(r => r.coreEth / 3),
        spread: third(details.coreEth),
        today: today.coreEth / 3,
        pinned: p ? p.coreEth.median / 3 : null,
        format: formatEth,
        unit: ' ETH',
      },
      {
        name: 'Share of all stake in the core',
        now: 'Core today',
        values: details.runs.map(r => r.coreShare),
        spread: details.coreShare,
        today: today.coreEth / today.networkEth,
        pinned: p?.coreShare.median ?? null,
        format: v => percent(v, 0),
      },
      {
        name: 'Validators at the fork',
        now: 'Today',
        values: details.runs.map(r => r.validators),
        spread: details.validators,
        today: today.validators,
        pinned: p?.validators.median ?? null,
        format: v => formatCompact(v, 0),
      },
      {
        name: 'Smallest validator in the core',
        now: 'Core today',
        values: details.runs.map(r => r.smallestSeatEth),
        spread: details.smallestSeatEth,
        today: today.minEth,
        pinned: p?.smallestSeatEth.median ?? null,
        format: v => `${Math.round(v).toLocaleString('en-US')} ETH`,
        unit: ' ETH',
      },
    ];
  }, [details, today, pinned]);

  const statsRow = useMemo(() => <RangeStats stats={stats} certain={certain} />, [stats, certain]);
  const table = useMemo(
    () => (
      <HoldersTable
        rows={rows}
        names={names}
        title={viewInfo(answered.by).label}
        hasPinned={pinned !== null}
        certain={certain}
        max={max}
      />
    ),
    [rows, names, answered.by, pinned, certain, max]
  );

  const change = (patch: Partial<Scenario>): void => {
    setSelected(null);
    setActive(null);
    onScenario(patch);
  };
  const advanced = sheet === 'advanced';
  useEffect(() => {
    if (!advanced || !window.matchMedia('(width < 64rem)').matches) return;
    const from = window.scrollY;
    chartRef.current?.scrollIntoView({ block: 'start' });
    return () => window.scrollTo({ top: from });
  }, [advanced]);

  const settled = shown && result && today && now && day;
  const empty = result?.validators.median === 0;
  const view = viewInfo(answered.by);
  const unknownHint = `${names.name(UNATTRIBUTED)}: ${
    answered.by === 'owner'
      ? "Mostly clients of staking companies, which don't name them."
      : answered.by === 'organisation'
        ? 'Nobody has said whose validators these are.'
        : 'Nobody has said who runs these validators.'
  } It counts in the total but never as one ${view.one}, so the ⅔ count can look safer than it is.`;
  const threshold = THRESHOLDS[focus] ?? THRESHOLDS[0];
  const passing = passingText(threshold, answered.by);
  const activeRun = active === null ? undefined : result?.runs[lines[active]?.run ?? -1];
  const central = activeRun ? (activeRun.needed[focus] ?? null) : (usual[focus] ?? null);
  const total = needed.length.toLocaleString('en-US');
  const often = activeRun
    ? `run ${((active ?? 0) + 1).toLocaleString('en-US')} of ${total}`
    : `in ${runsGiving(needed, focus, central)} runs`;
  const held = parts.find(p => p.id === holder);
  const heldRow = rows.find(row => row.id === holder);
  const pickOut = (id: string): void => setSelected(id === selected ? null : id);
  const orbitWaitEpochs = result ? epochsBetweenTurns(scenario, result.validators.median) : null;
  const timelineOf = ({ timeline, runs, validators }: SimulationResult): Timeline => ({
    days: timeline.map(t => ({ day: daysBefore(day ?? '', -t.day), validators: t.validators })),
    after: runs.map(r => r.validators),
    median: validators.median,
  });
  const pinnedNeeded = pinned?.result.runs.map(r => r.needed) ?? [];
  const reset = (): void => change(withView(DEFAULT_SCENARIO, scenario.by));
  const panel = {
    scenario,
    largest,
    orbitWaitEpochs,
    onChange: change,
    active,
    runs: needed.length,
    onActive: setActive,
    onClose: () => setSheet(null),
  };
  const controls = {
    scenario,
    largest,
    snapshotDay: day ?? '',
    orbitWaitEpochs,
    running,
    disabled: !settled,
    onChange: change,
    active,
    runs: needed.length,
    onActive: setActive,
  };

  return (
    <Container className="max-md:pt-1">
      <div className="@container/page">
        <SimulatorHeader note={<SnapshotNote day={day ?? ''} running={running} />}>
          <ActionsMenu
            pinned={pinned !== null}
            onPin={pinned ? onUnpin : onPin}
            link={link}
            onHow={() => setSheet(sheet === 'how' ? null : 'how')}
            disabled={!settled}
          />
        </SimulatorHeader>

        {!withQueues && (
          <Alert
            variant="warning"
            className="mb-4"
            title="Validator queues aren't available"
            description="Results leave out the deposits, exits and consolidations waiting in them."
          />
        )}
        {day && through && through < day && (
          <Alert
            variant="warning"
            className="mb-4"
            title={`The runs only go by what stakers did up to ${formatDayLabel(through)}. Later days aren't recorded yet.`}
          />
        )}
        {older && (
          <Alert
            variant="info"
            className="mb-4"
            title="The model has changed since this link was made, so its numbers have too."
          />
        )}
        {daysToRegister(scenario.fork) === 0 && (
          <Alert
            variant="warning"
            className="mb-4"
            title={`This fork comes before registering new keys is due to open, around mid-January.${scenario.register === 'all' ? ' These numbers assume everyone registers.' : ''}`}
          />
        )}
        {failed && (
          <Alert
            variant="error"
            className="mb-4"
            title="Could not run the simulation"
            actions={[{ label: 'Try again', onClick: onRetry }]}
          />
        )}

        <h2 className="sr-only">Who holds the core</h2>
        <div className="@7xl/page:grid @7xl/page:grid-cols-simulator @7xl/page:items-start @7xl/page:gap-6">
          <aside className="hidden @7xl/page:sticky @7xl/page:top-18 @7xl/page:block @7xl/page:max-h-dvh-less-24 @7xl/page:overflow-y-auto">
            <ScenarioControls {...controls} withMergers />
          </aside>

          <div className="@container flex min-w-0 flex-col gap-4 lg:gap-3 @7xl/page:gap-6">
            <div className="hidden lg:contents @7xl/page:hidden">
              <ScenarioBar
                scenario={scenario}
                snapshotDay={day ?? ''}
                disabled={!settled}
                onChange={change}
                onReset={reset}
                open={advanced}
                onOpen={open => setSheet(open ? 'advanced' : null)}
              >
                {advanced && settled && <SettingsPanel {...panel} docked />}
              </ScenarioBar>
            </div>

            <div
              className={clsx(
                'rounded-sm bg-surface outline -outline-offset-1 outline-border',
                !empty && 'lg:grid lg:grid-cols-rings @7xl/page:block'
              )}
            >
              <div>
                <ViewSwitch value={scenario.by} onChange={by => change(withView(scenario, by))} />
                <div className="px-3 pt-2 pb-4 sm:p-5 lg:p-3 @7xl/page:p-5">
                  <div className="@container flex flex-col gap-2">
                    <div
                      ref={chartRef}
                      className={clsx(
                        'mx-auto w-full scroll-mt-18',
                        advanced ? 'max-lg:max-w-svh-less-101' : 'max-sm:max-w-svh-less-73 lg:max-w-none'
                      )}
                    >
                      {!settled ? (
                        <SimulatorSkeleton />
                      ) : empty ? (
                        <p className="mx-auto flex min-h-80 max-w-lg items-center justify-center text-center text-xl/7 font-semibold text-balance text-foreground">
                          {registerDays(answered) === 0
                            ? 'No validator has a new key by the fork.'
                            : 'At this pace, every validator exits before the fork.'}
                        </p>
                      ) : (
                        <CoreRings
                          parts={parts}
                          lines={lines}
                          today={now}
                          pinned={pinnedLines}
                          focus={focus}
                          holder={holder}
                          onHover={setHovered}
                          onSelect={pickOut}
                          active={active}
                          onActive={setActive}
                          label={`${central === null ? 'No group of known' : central} ${central === 1 ? view.one : view.many} ${passing.verb[central === 1 ? 0 : 1]} ${passing.word}${answered.by === 'operator_organisation' ? '' : ' of the core'}, ${often}`}
                        >
                          {held && active === null ? (
                            <>
                              <span className="max-w-36 text-sm/5 font-medium text-balance text-foreground">
                                {held.name}
                              </span>
                              <span className="text-5xl font-semibold tracking-tight text-foreground tabular-nums sm:text-6xl lg:text-5xl @7xl/page:text-6xl">
                                {percent(held.share, 0)}
                              </span>
                              {heldRow && (
                                <span className="text-xs/4 text-muted tabular-nums">
                                  {!certain && (
                                    <>
                                      {percent(heldRow.share.low, 0).replace('%', '')} to{' '}
                                      {percent(heldRow.share.high, 0)} in 90% of runs
                                      <br />
                                    </>
                                  )}
                                  Core today {percent(heldRow.today, 0)}
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              <span
                                className={clsx(
                                  'font-semibold tracking-tight text-foreground tabular-nums sm:text-8xl lg:text-6xl @7xl/page:text-8xl',
                                  advanced ? 'text-3xl' : 'text-5xl'
                                )}
                              >
                                {central ?? 'None'}
                              </span>
                              <span
                                className={clsx(
                                  'text-foreground sm:text-base/7',
                                  advanced ? 'text-2xs/5' : 'text-sm/6'
                                )}
                              >
                                {central === null && 'of the known '}
                                <WordMenu
                                  label="Count by"
                                  value={scenario.by}
                                  word={central === 1 ? view.one : view.many}
                                  options={VIEWS.map(v => ({ id: v.id, label: v.label, detail: v.does }))}
                                  onChange={by => change(withView(scenario, by))}
                                />{' '}
                                {passing.verb[central === 1 ? 0 : 1]} <br />
                                <WordMenu
                                  label="How much of the core"
                                  value={threshold.id}
                                  word={passing.word}
                                  options={THRESHOLDS.map(t => ({
                                    id: t.id,
                                    label: passingText(t, answered.by).title,
                                    detail:
                                      answered.by === 'operator_organisation'
                                        ? `Takes ${t.label} of the core`
                                        : `Enough votes to ${t.power.toLowerCase()}`,
                                  }))}
                                  onChange={id => setFocus(THRESHOLDS.findIndex(t => t.id === id))}
                                />
                              </span>
                              <span className="mt-0.5 text-2xs text-muted tabular-nums sm:mt-1 sm:text-xs">
                                {often}
                              </span>
                            </>
                          )}
                        </CoreRings>
                      )}
                    </div>
                    {settled && !empty && (
                      <p className="text-center text-2xs text-muted sm:text-xs">
                        Inner ring, core today. {pinned && 'Next, pinned. '}Outer band, one ring per run.
                      </p>
                    )}
                    <fieldset disabled={!settled} className="min-w-0 px-1 pt-1 lg:hidden">
                      <MergeSlider scenario={scenario} onChange={change} />
                    </fieldset>
                    {settled && !empty && (
                      <ul className="flex flex-wrap gap-x-1 text-sm sm:justify-center @2xl:hidden">
                        {parts
                          .filter(p => p.share >= NAMED)
                          .map(p => (
                            <li key={p.id} className="flex items-center">
                              <button
                                type="button"
                                aria-pressed={selected === p.id}
                                onClick={() => pickOut(p.id)}
                                className={clsx(
                                  'flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xs px-1.5 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary',
                                  selected === p.id && 'bg-muted-20'
                                )}
                              >
                                <span className="size-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                                <span className="text-foreground">{p.name}</span>
                                <span className="text-muted tabular-nums">{percent(p.share, 0)}</span>
                              </button>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
              {settled && !empty && (
                <div className="@container border-t border-border p-4 sm:p-5 lg:border-t-0 lg:border-l lg:p-4 @7xl/page:border-t @7xl/page:border-l-0 @7xl/page:p-5">
                  <Answers
                    view={answered.by}
                    needed={needed}
                    today={today.needed}
                    pinned={pinned && pinnedNeeded}
                    certain={certain}
                    focus={focus}
                    onFocus={setFocus}
                  />
                </div>
              )}
              {pinned && (
                <p className="border-t border-border px-4 py-3 text-xs text-muted sm:px-5 lg:col-span-2 lg:px-4 @7xl/page:px-5">
                  Pinned: {scenarioName(pinned.scenario, answered)}
                </p>
              )}
            </div>

            <div className="lg:hidden">
              <ScenarioControls {...controls} withMergers={false} onAdvanced={() => setSheet('advanced')} />
            </div>

            {settled && !empty && (
              <div className="flex flex-col gap-2">
                <p className="text-sm text-muted">
                  Assumes: {scenarioName(answered, null).toLowerCase()}, up to {answered.cap.toLocaleString('en-US')}{' '}
                  ETH a validator{answered.cap > TODAYS_CAP && ' (not final)'}.
                  {span && (
                    <>
                      {' '}
                      Nobody to everyone merging:{' '}
                      <span className="font-medium whitespace-nowrap text-foreground tabular-nums">
                        {formatEth(span.nobody / 3).replace(' ETH', '')} to {formatEth(span.everyone / 3)}
                      </span>{' '}
                      to revert finality.
                    </>
                  )}
                </p>
                {statsRow}
              </div>
            )}
            {settled && (
              <div className={clsx('grid gap-4 lg:gap-3 @7xl/page:gap-6', !empty && '@2xl:grid-cols-2')}>
                <Card title="Validators, today to the fork">
                  <ForkTimeline
                    timeline={timelineOf(result)}
                    pinned={pinned && timelineOf(pinned.result)}
                    forks={forks}
                  />
                </Card>
                {!empty && (
                  <Card
                    title={
                      <span className="flex items-center gap-1.5">
                        If every validator voted
                        <Hint about="every validator voting">
                          Every validator votes under today's rules. From the fork, only the core's votes count toward
                          finality.
                        </Hint>
                      </span>
                    }
                  >
                    <RulesTable
                      view={answered.by}
                      today={{ needed: today.neededOfAll, revertEth: today.networkEth / 3 }}
                      fork={{ needed: result.everyone.needed, revertEth: result.everyone.eth / 3 }}
                    />
                  </Card>
                )}
              </div>
            )}
            {settled && !empty && (
              <Card
                title={
                  <span className="flex items-center gap-1.5">
                    {`${view.many[0]?.toUpperCase()}${view.many.slice(1)} side by side`}
                    <Hint about={view.many}>{`${WHO[answered.by]} ${unknownHint}`}</Hint>
                  </span>
                }
                actions={
                  <span className="flex h-8 items-center max-sm:hidden">
                    <StripKey pinned={pinned !== null} />
                  </span>
                }
              >
                {table}
              </Card>
            )}
          </div>
        </div>
      </div>
      <div className="mt-8">
        <StakalyticsCredit changed />
      </div>

      {advanced && settled && <SettingsPanel {...panel} />}
      {sheet === 'how' && settled && (
        <HowItWorks
          id={howId}
          validators={{ today: today.validators, fork: result.timeline.at(-1)?.validators ?? today.validators }}
          forkDay={answered.fork}
          largest={`${mergerCount(answered)} of the ${LARGEST} largest${mergedText(answered)}`}
          rest={`${answered.rest}% of the rest`}
          coreSize={answered.core}
          runs={needed.length}
          unknown={answered.by === 'owner' ? 'ETH with no known owner' : 'Unattributed ETH'}
          one={view.one}
          onClose={() => setSheet(null)}
        />
      )}
    </Container>
  );
}

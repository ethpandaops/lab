import { useMemo, useRef, useState, type JSX } from 'react';
import { BookmarkIcon, LinkIcon, XMarkIcon } from '@heroicons/react/20/solid';

import { Button } from '@/components/Elements/Button';
import { Alert } from '@/components/Feedback/Alert';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { CopyToClipboard } from '@/components/Elements/CopyToClipboard';
import { Card } from '@/components/Layout/Card';
import { Container } from '@/components/Layout/Container';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { formatEth, percent } from '@/pages/ethereum/pqai/orbit/utils/format';
import { formatCompact, formatDayLabel } from '@/pages/ethereum/validators/utils/overview';
import { useThemeColors } from '@/hooks/useThemeColors';

import { isAggregate } from '@/pages/ethereum/pqai/orbit/utils/core';
import { StakalyticsCredit } from '@/pages/ethereum/entities/components/StakalyticsCredit';
import { CoreRuns } from '@/pages/ethereum/pqai/simulator/components/CoreRuns';
import { HoldersTable, type HolderRow } from '@/pages/ethereum/pqai/simulator/components/HoldersTable';
import { HowItWorks } from '@/pages/ethereum/pqai/simulator/components/HowItWorks';
import { Outcomes, type Pick } from '@/pages/ethereum/pqai/simulator/components/Outcomes';
import { RangeStats, type RangeStat } from '@/pages/ethereum/pqai/simulator/components/RangeStats';
import { ScenarioControls } from '@/pages/ethereum/pqai/simulator/components/ScenarioControls';
import { SimulatorHeader } from '@/pages/ethereum/pqai/simulator/components/SimulatorHeader';
import { SimulatorSkeleton } from '@/pages/ethereum/pqai/simulator/components/SimulatorSkeleton';
import { SummaryBar } from '@/pages/ethereum/pqai/simulator/components/SummaryBar';
import { coreLines, holderRuns, orderOf } from '@/pages/ethereum/pqai/simulator/utils/lines';
import {
  answer,
  condition,
  isCertain,
  runsLabel,
  scenarioName,
  tally,
} from '@/pages/ethereum/pqai/simulator/utils/scenario';
import { RUNS, type Spread } from '@/pages/ethereum/pqai/simulator/utils/simulation';

import type { SimulatorViewProps } from './SimulatorView.types';

/** Holders the legend names */
const NAMED = 8;

/** The most common holder counts for ⅓, ½ and ⅔ */
const usualCounts = (needed: Array<Array<number | null>>): Array<number | null> =>
  [0, 1, 2].map(t => tally(needed.map(n => n[t] ?? null))[0]?.holders ?? null);

/**
 * The scenario's controls beside what it does to the core: who holds it in each run, how many holders it takes to stop
 * finality, pick the head or finalize alone, what reverting finality costs, and each holder's share against today.
 */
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
  largest,
  charted,
  colors,
  restColor,
  names,
  withQueues,
}: SimulatorViewProps): JSX.Element {
  const result = shown?.result ?? null;
  /** What the results on screen answer, which trails the controls while a run is in progress */
  const answered = shown?.scenario ?? scenario;
  const [method, setMethod] = useState(false);
  const [pick, setPick] = useState<Pick | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const theme = useThemeColors();

  const lines = useMemo(() => (result ? coreLines(result, charted) : []), [result, charted]);
  const pinnedLines = useMemo(() => (pinned ? coreLines(pinned.result, charted) : null), [pinned, charted]);
  const chartedNames = useMemo(() => charted.map(names.name), [charted, names]);
  const todayLine = useMemo(() => {
    const shares = Float32Array.from(charted, id => {
      const own = today?.entities.find(e => e.entity === id);
      return own && today ? own.coreEth / today.coreEth : 0;
    });
    return { shares, order: orderOf(shares) };
  }, [charted, today]);

  const needed = useMemo(() => result?.runs.map(r => r.needed) ?? [], [result]);
  const picked = useMemo(() => {
    if (!pick) return null;
    const runs = new Set(needed.flatMap((n, run) => ((n[pick.threshold] ?? null) === pick.holders ? [run] : [])));
    return runs.size > 0 ? runs : null;
  }, [needed, pick]);

  const rows = useMemo((): HolderRow[] => {
    if (!result || !today) return [];
    return result.holders
      .slice(0, result.shares.length / result.runs.length)
      .filter(h => !isAggregate(h.entity))
      .map(h => ({
        id: h.entity,
        color: colors[charted.indexOf(h.entity)] ?? restColor,
        runs: holderRuns(result, h.entity),
        share: h.share,
        today: (today.entities.find(e => e.entity === h.entity)?.coreEth ?? 0) / today.coreEth,
        pinned: pinned ? (pinned.result.holders.find(p => p.entity === h.entity)?.share.median ?? 0) : null,
        passing: h.passing.map(p => Math.round(p * result.runs.length)),
      }));
  }, [result, today, pinned, charted, colors, restColor]);
  const max = Math.max(0.1, ...rows.flatMap(r => [r.today, r.pinned ?? 0, ...Array.from(r.runs)])) * 1.02;

  const stats = useMemo((): RangeStat[] => {
    if (!result || !today) return [];
    const third = (s: Spread): Spread => ({
      median: s.median / 3,
      low: s.low / 3,
      high: s.high / 3,
    });
    const p = pinned?.result;
    return [
      {
        name: 'Slashed to revert finality',
        values: result.runs.map(r => r.coreEth / 3),
        spread: third(result.coreEth),
        today: today.coreEth / 3,
        pinned: p ? p.coreEth.median / 3 : null,
        format: formatEth,
        unit: ' ETH',
      },
      {
        name: 'Share of all stake in the core',
        values: result.runs.map(r => r.coreShare),
        spread: result.coreShare,
        today: today.coreEth / today.networkEth,
        pinned: p?.coreShare.median ?? null,
        format: v => percent(v, 0),
      },
      {
        name: 'Validators at the fork',
        values: result.runs.map(r => r.validators),
        spread: result.validators,
        today: today.validators,
        pinned: p?.validators.median ?? null,
        format: v => formatCompact(v, 0),
      },
      {
        name: 'Smallest validator in the core',
        values: result.runs.map(r => r.smallestSeatEth),
        spread: result.smallestSeatEth,
        today: today.minEth,
        pinned: p?.smallestSeatEth.median ?? null,
        format: v => `${Math.round(v).toLocaleString('en-US')} ETH`,
        unit: ' ETH',
      },
    ];
  }, [result, today, pinned]);

  const settled = result && today && day;
  const certain = isCertain(answered);
  const firstNeeded = needed.map(n => n[0] ?? null);
  const todayFirst = today?.needed[0] ?? null;
  const usual = usualCounts(needed);
  const middle = charted.map(id => result?.holders.find(h => h.entity === id)?.share.median ?? 0);
  const legend = rows
    .slice(0, NAMED)
    .map(r => charted.indexOf(r.id))
    .filter(k => k >= 0);

  return (
    <Container className="pb-24 lg:pb-8">
      <SimulatorHeader>
        <Button variant="secondary" size="sm" onClick={() => setMethod(true)}>
          How this works
        </Button>
        <CopyToClipboard content={async () => link()} successMessage="Link copied">
          {({ onClick }) => (
            <Button variant="secondary" size="sm" leadingIcon={<LinkIcon />} onClick={onClick} disabled={!settled}>
              Copy link
            </Button>
          )}
        </CopyToClipboard>
      </SimulatorHeader>

      {!withQueues && (
        <Alert
          variant="warning"
          className="mb-6"
          title="Validator queues aren't available"
          description="Results leave out deposits, exits and consolidations already waiting."
        />
      )}
      {failed && (
        <Alert
          variant="error"
          className="mb-6"
          title="Could not run the simulation"
          actions={[{ label: 'Try again', onClick: onRetry }]}
        />
      )}

      <div className="grid items-start gap-6 lg:grid-cols-simulator">
        <div className="min-w-0 lg:col-start-2">
          {settled ? (
            <h2 className="max-w-4xl text-xl/7 font-semibold tracking-tight text-balance text-foreground sm:text-2xl/8">
              {condition(answered)}, {answer(firstNeeded, certain)}.{' '}
              <span className="text-muted">Today it takes {todayFirst ?? 'more than every known holder'}.</span>
            </h2>
          ) : (
            <div className="flex flex-col gap-2">
              <h2 className="sr-only">Loading the validators</h2>
              <LoadingContainer className="h-7 w-full max-w-2xl" />
              <LoadingContainer className="h-7 w-60" />
            </div>
          )}
        </div>

        <div className="lg:sticky lg:top-18 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-h-dvh-less-24 lg:overflow-y-auto">
          <ScenarioControls
            scenario={scenario}
            largest={largest}
            snapshotDay={day ?? ''}
            disabled={!settled}
            onChange={patch => {
              setPick(null);
              onScenario(patch);
            }}
          />
        </div>

        <div ref={resultsRef} className="flex min-w-0 scroll-mt-20 flex-col gap-6 lg:col-start-2">
          {!settled ? (
            <SimulatorSkeleton />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedControl
                  ariaLabel="Count holders by"
                  value={scenario.by}
                  options={[
                    { value: 'organisation', label: 'By organisation' },
                    { value: 'operator_organisation', label: 'By operator' },
                  ]}
                  onChange={by => {
                    setPick(null);
                    onScenario({ by });
                  }}
                />
                <span role="status" className="text-xs text-muted">
                  {running ? 'Updating' : `Validators on ${formatDayLabel(day)}`}
                </span>
              </div>

              <Card
                title="Who holds the core"
                subtitle={
                  certain
                    ? `Nothing is left to chance here, so all ${RUNS} runs are the same`
                    : 'Each line is one run, split by holder from largest to smallest'
                }
                actions={
                  pinned ? (
                    <Button variant="blank" size="xs" leadingIcon={<XMarkIcon />} onClick={onUnpin}>
                      Unpin
                    </Button>
                  ) : (
                    <Button variant="blank" size="xs" leadingIcon={<BookmarkIcon />} onClick={onPin}>
                      Pin to compare
                    </Button>
                  )
                }
              >
                <CoreRuns
                  todayLabel={`Today, ${formatDayLabel(today.day)}`}
                  today={todayLine}
                  todayNeeded={today.needed}
                  label={`${pinned ? scenarioName(answered, pinned.scenario) : runsLabel(answered)}${picked ? `, ${picked.size} picked out` : ''}`}
                  lines={lines}
                  facts={result.runs}
                  needed={usual}
                  middle={middle}
                  pinned={
                    pinned && pinnedLines
                      ? {
                          label: `Pinned: ${scenarioName(pinned.scenario, answered)}`,
                          lines: pinnedLines,
                          needed: usualCounts(pinned.result.runs.map(r => r.needed)),
                        }
                      : null
                  }
                  names={chartedNames}
                  legend={legend}
                  colors={colors}
                  restColor={restColor}
                  activeColor={theme.foreground}
                  picked={picked}
                />
              </Card>

              <Outcomes
                needed={needed}
                today={today.needed}
                pinned={pinned?.result.runs.map(r => r.needed) ?? null}
                pick={pick}
                certain={certain}
                onPick={setPick}
              />

              <RangeStats stats={stats} certain={certain} />

              <Card
                title="Holders side by side"
                subtitle="Each tick is one run, the bar is the middle value and the ring is today"
              >
                <HoldersTable rows={rows} names={names} hasPinned={pinned !== null} certain={certain} max={max} />
              </Card>
            </>
          )}
        </div>
      </div>

      <div className="mt-8">
        <StakalyticsCredit changed />
      </div>

      {settled && <SummaryBar needed={needed} resultsRef={resultsRef} />}
      <HowItWorks
        open={method}
        onClose={() => setMethod(false)}
        day={day ? formatDayLabel(day) : 'the latest day'}
        coreSize={scenario.core}
      />
    </Container>
  );
}

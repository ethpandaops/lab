import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { useLocation, useNavigate, useRouter } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { ENTITY_HUES } from '@/pages/ethereum/pqai/orbit/constants';
import { getDataVizColors } from '@/utils';
import { apiErrorMessage } from '@/utils/api-error';
import { formatDayLabel } from '@/utils/time';

import { SimulatorHeader } from './components/SimulatorHeader';
import { SimulatorView } from './components/SimulatorView';
import { useSimulation } from './hooks/useSimulation';
import { useSimulatorData } from './hooks/useSimulatorData';
import { useStakerNames } from './hooks/useStakerNames';
import { chartedHolders } from './utils/colors';
import { DEFAULT_SCENARIO, mergeExtremes, type Scenario } from './utils/scenario';
import { changedSearch, fromSearch, fullSearch, simulatorSearchSchema, type SimulatorSearch } from './utils/search';
import { coreToday, holdersToday, largestDeciders, type TodayCore } from './utils/today';

/** How long a control rests before the address bar follows it */
const SETTLE_MS = 300;
const PATH = '/ethereum/pqai/simulator';

/** A hash as the router and the address bar both read it, whichever of them escaped it */
function plain(hash: string): string {
  try {
    return decodeURIComponent(hash);
  } catch {
    return hash;
  }
}

/**
 * Who would hold the Orbit core on the day of the fork, over many runs that differ in who merges their validators,
 * against the core today. The scenario lives here and follows into the URL once a control comes to rest, after its # so
 * that what a reader tries stays in the browser. Links with it before the # still open.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const router = useRouter();
  const { hash, searchStr } = useLocation();
  const search = useMemo(
    () => simulatorSearchSchema.parse(router.options.parseSearch(hash ? `?${hash}` : searchStr)),
    [router, hash, searchStr]
  );
  const toHash = (settings: SimulatorSearch): string => router.options.stringifySearch(settings).slice(1);
  const [scenarioSet, setScenarioSet] = useState(() => fromSearch(search));
  const { scenario, pinned, older } = scenarioSet;
  /** What the address bar last held that is on screen, so another link opened on the page takes over */
  const [written, setWritten] = useState(hash);
  if (plain(hash) !== plain(written)) {
    setWritten(hash);
    setScenarioSet(fromSearch(search));
  }
  const settlingRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settlingRef.current), []);

  const data = useSimulatorData(search.day ?? null);
  const scenarios = useMemo(
    () => [
      ...mergeExtremes(scenario),
      scenario,
      ...(pinned ? [{ ...pinned, by: scenario.by, decider: scenario.decider }] : []),
    ],
    [scenario, pinned]
  );
  const simulation = useSimulation(data.input, data.day, data.glamsterdam.day, scenarios);
  const [nobody, everyone, shown = null, shownPin = null] = simulation.answers ?? [];

  const answered = shown?.scenario ?? scenario;
  const { by, core } = answered;
  const splitLido = answered.lido === 'split';
  const names = useStakerNames(by, splitLido);
  const { DATA_COLORS } = getDataVizColors();
  const palette = useMemo(() => ENTITY_HUES.map(hue => DATA_COLORS[hue]), [DATA_COLORS]);

  const { input, today: rows } = data;
  const today = useMemo(() => rows && coreToday(rows, core, by, splitLido), [rows, core, by, splitLido]);
  const holders = useMemo(() => holdersToday(rows?.stake ?? [], by, splitLido), [rows, by, splitLido]);
  const charted = useMemo(() => {
    if (!rows || !input) return { ids: [], colors: [] };
    const usual = (view: Scenario['by']): TodayCore | null => coreToday(rows, DEFAULT_SCENARIO.core, view, splitLido);
    const [own, organisations] = [usual(by), usual('organisation')];
    if (!own || !organisations) return { ids: [], colors: [] };
    const like = chartedHolders(organisations, input, 'organisation', splitLido, palette);
    return by === 'organisation' ? like : chartedHolders(own, input, by, splitLido, palette, like);
  }, [rows, input, by, splitLido, palette]);
  const largest = useMemo(
    () =>
      input
        ? largestDeciders(input, scenario.decider, scenario.lido === 'split').map(id => ({
            id,
            name: names.organisation(id),
          }))
        : [],
    [input, scenario.decider, scenario.lido, names]
  );

  const { glamsterdam } = data;
  const forks = useMemo(
    () => [
      { ...glamsterdam, name: 'Glamsterdam' },
      { day: answered.fork, name: 'Izar', expected: false },
    ],
    [glamsterdam, answered.fork]
  );

  /** `next` with only stakers it lists chosen by name, since owners and organisations list others */
  const listed = (next: Scenario): Scenario => {
    if (!input || (next.decider === scenario.decider && next.lido === scenario.lido)) return next;
    const ids = largestDeciders(input, next.decider, next.lido === 'split');
    return {
      ...next,
      who: next.who?.filter(id => ids.includes(id)) ?? null,
      shares: Object.fromEntries(Object.entries(next.shares).filter(([id]) => ids.includes(id))),
    };
  };
  const change = (next: Scenario, nextPinned: Scenario | null): void => {
    setScenarioSet({ scenario: next, pinned: nextPinned, older: false });
    clearTimeout(settlingRef.current);
    settlingRef.current = setTimeout(() => {
      const settings = toHash(changedSearch(next, nextPinned, search.day));
      setWritten(settings);
      navigate({
        to: PATH,
        search: {},
        hash: settings,
        replace: true,
        resetScroll: false,
      });
    }, SETTLE_MS);
  };
  const link = (): string => {
    const { href } = router.buildLocation({
      to: PATH,
      search: {},
      hash: toHash(fullSearch(scenario, data.day ?? '', pinned)),
    });
    return new URL(href, window.location.origin).href;
  };

  const missing = !data.isLoading && (data.day === null || rows === null);
  const problem =
    !data.isLoading && !data.supported
      ? 'network'
      : data.error || missing
        ? 'data'
        : !data.isLoading && data.through === null
          ? 'history'
          : !data.isLoading && data.mergesLate
            ? 'merges'
            : null;
  if (problem) {
    return (
      <Container>
        <SimulatorHeader />
        {problem === 'network' ? (
          <Alert variant="info" title="The simulator runs on Mainnet only" />
        ) : problem === 'merges' ? (
          <Alert
            variant="warning"
            title={
              data.mergedThrough
                ? `What stakers merged is recorded up to ${formatDayLabel(data.mergedThrough)}`
                : "What stakers merged isn't recorded yet"
            }
            description={`Results for ${formatDayLabel(data.day ?? '')} show once it's complete.`}
            actions={[{ label: 'Try again', onClick: data.refetch }]}
          />
        ) : (
          <Alert
            variant="error"
            title={problem === 'history' ? 'What stakers did in the past is missing' : 'Could not load the data'}
            description={
              problem === 'history' ? 'Without it there is nothing to forecast from.' : apiErrorMessage(data.error)
            }
            actions={[{ label: 'Try again', onClick: data.refetch }]}
          />
        )}
      </Container>
    );
  }

  return (
    <SimulatorView
      scenario={scenario}
      onScenario={patch => change(listed({ ...scenario, ...patch }), pinned)}
      shown={shown}
      running={simulation.running}
      failed={simulation.error !== null}
      onRetry={simulation.retry}
      pinned={shownPin}
      onPin={() => change(scenario, scenario)}
      onUnpin={() => change(scenario, null)}
      link={link}
      day={data.day}
      today={today}
      holders={holders}
      forks={forks}
      largest={largest}
      charted={charted.ids}
      colors={charted.colors}
      restColor={DATA_COLORS.slate}
      names={names}
      withQueues={data.isLoading || data.withQueues}
      through={data.through}
      span={
        nobody && everyone ? { nobody: nobody.result.coreEth.median, everyone: everyone.result.coreEth.median } : null
      }
      older={older}
    />
  );
}

import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { ENTITY_HUES } from '@/pages/ethereum/pqai/orbit/constants';
import { getDataVizColors } from '@/utils';
import { apiErrorMessage } from '@/utils/api-error';

import { SimulatorHeader } from './components/SimulatorHeader';
import { SimulatorView } from './components/SimulatorView';
import { useSimulation } from './hooks/useSimulation';
import { useSimulatorData } from './hooks/useSimulatorData';
import { useStakerNames } from './hooks/useStakerNames';
import { chartedHolders } from './utils/colors';
import { DEFAULT_SCENARIO, type Scenario } from './utils/scenario';
import { changedSearch, fromSearch, fullSearch } from './utils/search';
import { coreToday, holdersToday, largestDeciders, type TodayCore } from './utils/today';

/** How long a control rests before the address bar follows it */
const SETTLE_MS = 300;
const PATH = '/ethereum/pqai/simulator';

/**
 * Who would hold the Orbit core on the day of the fork, over many runs that differ in who merges their validators,
 * against the core today. The scenario lives here and follows into the URL once a control comes to rest.
 */
export function IndexPage(): JSX.Element {
  const navigate = useNavigate();
  const router = useRouter();
  const search = useSearch({ from: PATH });
  const [scenarioSet, setScenarioSet] = useState(() => fromSearch(search));
  const { scenario, pinned } = scenarioSet;
  const settlingRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settlingRef.current), []);

  const data = useSimulatorData(search.day ?? null);
  const scenarios = useMemo(
    () => (pinned ? [scenario, { ...pinned, by: scenario.by, decider: scenario.decider }] : [scenario]),
    [scenario, pinned]
  );
  const simulation = useSimulation(data.input, data.day, data.glamsterdam.day, scenarios);
  const [shown = null, shownPin = null] = simulation.answers ?? [];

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
    setScenarioSet({ scenario: next, pinned: nextPinned });
    clearTimeout(settlingRef.current);
    settlingRef.current = setTimeout(() => {
      navigate({
        to: PATH,
        search: changedSearch(next, nextPinned, search.day),
        replace: true,
        resetScroll: false,
      });
    }, SETTLE_MS);
  };
  const link = (): string => {
    const { href } = router.buildLocation({
      to: PATH,
      search: fullSearch(scenario, data.day ?? '', pinned),
    });
    return new URL(href, window.location.origin).href;
  };

  const missing = !data.isLoading && (data.day === null || rows === null);
  const problem = !data.isLoading && !data.supported ? 'network' : data.error || missing ? 'data' : null;
  if (problem) {
    return (
      <Container>
        <SimulatorHeader />
        {problem === 'network' ? (
          <Alert variant="info" title="The simulator runs on Mainnet only" />
        ) : (
          <Alert
            variant="error"
            title="Could not load the validators"
            description={apiErrorMessage(data.error)}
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
    />
  );
}

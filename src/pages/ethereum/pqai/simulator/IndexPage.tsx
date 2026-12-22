import { useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router';

import { Alert } from '@/components/Feedback/Alert';
import { Container } from '@/components/Layout/Container';
import { DEFAULT_COUNT_ROLE, ENTITY_HUES } from '@/pages/ethereum/pqai/orbit/constants';
import { useHolderNames } from '@/pages/ethereum/pqai/orbit/hooks/useHolderNames';
import { coreDays, crossings } from '@/pages/ethereum/pqai/orbit/utils/core';
import { getDataVizColors } from '@/utils';
import { apiErrorMessage } from '@/utils/api-error';

import { SimulatorHeader } from './components/SimulatorHeader';
import { SimulatorView, type TodayCore } from './components/SimulatorView';
import { useSimulation } from './hooks/useSimulation';
import { useSimulatorData } from './hooks/useSimulatorData';
import { chartedHolders } from './utils/colors';
import { DEFAULT_SCENARIO, viewOf, type Scenario } from './utils/scenario';
import { changedSearch, fromSearch, fullSearch } from './utils/search';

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
  const [scenario, setScenario] = useState(() => fromSearch(search, search.by ?? DEFAULT_COUNT_ROLE));
  const [pinned, setPinned] = useState(() => (search.vs ? fromSearch(search.vs, scenario.by) : null));
  const settlingRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settlingRef.current), []);

  const data = useSimulatorData(search.day ?? null);
  const scenarios = useMemo(
    () => (pinned ? [scenario, { ...pinned, by: scenario.by }] : [scenario]),
    [scenario, pinned]
  );
  const simulation = useSimulation(data.input, data.day, scenarios);
  const [shown = null, shownPin = null] = simulation.answers ?? [];

  const answered = shown?.scenario ?? scenario;
  const view = useMemo(() => viewOf({ ...DEFAULT_SCENARIO, by: answered.by }), [answered.by]);
  const names = useHolderNames(view);
  const { DATA_COLORS } = getDataVizColors();
  const palette = useMemo(() => ENTITY_HUES.map(hue => DATA_COLORS[hue]), [DATA_COLORS]);

  const cores = useMemo(() => {
    const at = (size: number): TodayCore | null => {
      const day = coreDays(
        data.cores.filter(row => row.top_n === size),
        view
      ).at(-1);
      if (!day) return null;
      const needed = crossings(day.entities, day.coreEth).map(c => c.entities?.length ?? null);
      return { ...day, validators: data.validators, needed };
    };
    return { today: at(answered.core), usual: at(DEFAULT_SCENARIO.core) };
  }, [data.cores, data.validators, view, answered.core]);
  const charted = useMemo(
    () =>
      data.input && cores.usual ? chartedHolders(cores.usual, data.input, view, palette) : { ids: [], colors: [] },
    [data.input, cores.usual, view, palette]
  );
  const largestIds = shown?.result.largest;
  const largest = useMemo(
    () => (largestIds ?? []).map(id => ({ id, name: names.organisation(id) })),
    [largestIds, names]
  );

  const change = (next: Scenario, nextPinned: Scenario | null): void => {
    setScenario(next);
    setPinned(nextPinned);
    clearTimeout(settlingRef.current);
    settlingRef.current = setTimeout(() => {
      navigate({
        to: PATH,
        search: { ...changedSearch(next), day: search.day, vs: nextPinned ? changedSearch(nextPinned) : undefined },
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

  const missing = !data.isLoading && (data.day === null || data.cores.length === 0);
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
      onScenario={patch => change({ ...scenario, ...patch }, pinned)}
      shown={shown}
      running={simulation.running}
      failed={simulation.error !== null}
      onRetry={simulation.retry}
      pinned={shownPin}
      onPin={() => change(scenario, scenario)}
      onUnpin={() => change(scenario, null)}
      link={link}
      day={data.day}
      today={cores.today}
      largest={largest}
      charted={charted.ids}
      colors={charted.colors}
      restColor={DATA_COLORS.slate}
      names={names}
      withQueues={data.isLoading || data.withQueues}
    />
  );
}

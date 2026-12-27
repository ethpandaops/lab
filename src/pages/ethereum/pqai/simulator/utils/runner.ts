import { paramsOf, type Scenario } from './scenario';
import type { SimulationResult } from './simulation';
import type { SimulationRequest, SimulatorAnswer, SimulatorMessage } from './simulation.worker';
import type { UnsizedInput } from './tables';

export interface Runner {
  /** Answers all of `scenarios` together. Only the newest ask waits while the first runs of another are under way */
  ask: (scenarios: Scenario[]) => void;
  stop: () => void;
}

/** Scenarios being answered, each with the key its result is known by */
interface Ask {
  id: number;
  scenarios: Scenario[];
  keys: string[];
}

/**
 * Runs scenarios on `input`, the validators on `day`, with Glamsterdam on `glamsterdam`, in a worker, so the page keeps
 * responding however long a run takes. Each ask is answered from its first runs and again once all are done, unless a
 * newer one takes over, so results follow a slider while it moves and settle when it stops. Results of the last full
 * answer are kept, so pinning a scenario or dropping a pinned one runs nothing.
 */
export function startRunner(
  input: UnsizedInput,
  day: string,
  glamsterdam: string,
  onAnswer: (scenarios: Scenario[], results: SimulationResult[], done: boolean) => void,
  onError: (error: unknown) => void
): Runner {
  const worker = new Worker(new URL('./simulation.worker.ts', import.meta.url), { type: 'module' });
  const send = (message: SimulatorMessage): void => worker.postMessage(message);
  let waiting: Scenario[] | null = null;
  let current: Ask | null = null;
  /** Whether the first runs of `current` are still to come */
  let starting = false;
  let known = new Map<string, SimulationResult>();
  let asked: string[] = [];
  let id = 0;
  send({ input });

  const answer = ({ scenarios, keys }: Ask, fresh: Map<string, SimulationResult>, done: boolean): void => {
    const results = keys.flatMap(key => known.get(key) ?? fresh.get(key) ?? []);
    if (done) known = new Map(keys.flatMap((key, i) => (results[i] ? [[key, results[i]]] : [])));
    onAnswer(scenarios, results, done);
  };
  const next = (): void => {
    if (!waiting) return;
    const requests = waiting.map(
      (scenario): SimulationRequest => ({
        params: paramsOf(scenario, day, glamsterdam),
        by: scenario.by,
        runs: scenario.runs,
      })
    );
    const keys = requests.map(request => JSON.stringify(request));
    const missing = new Map(keys.flatMap((key, i) => (known.has(key) || !requests[i] ? [] : [[key, requests[i]]])));
    current = { id: ++id, scenarios: waiting, keys };
    waiting = null;
    asked = [...missing.keys()];
    starting = missing.size > 0;
    if (starting) send({ id, requests: [...missing.values()] });
    else answer(current, new Map(), true);
  };

  worker.onmessage = ({ data }: MessageEvent<SimulatorAnswer>): void => {
    if (!current || data.id !== current.id) return;
    starting = false;
    answer(current, new Map(asked.flatMap((key, i) => (data.results[i] ? [[key, data.results[i]]] : []))), data.done);
    next();
  };
  worker.onerror = (event): void => {
    starting = false;
    current = null;
    onError(new Error(event.message || 'The simulation stopped'));
  };

  return {
    ask: scenarios => {
      waiting = scenarios;
      if (!starting) next();
    },
    stop: () => {
      current = null;
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    },
  };
}

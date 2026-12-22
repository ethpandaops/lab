import { paramsOf, viewOf, type Scenario } from './scenario';
import type { SimulationInput, SimulationResult } from './simulation';
import type { SimulatorMessage } from './simulation.worker';

export interface Runner {
  /** Answers all of `scenarios` together, once it is done with what it is running. Only the newest ask waits */
  ask: (scenarios: Scenario[]) => void;
  stop: () => void;
}

/**
 * Runs scenarios on `input`, the validators on `day`, in a worker, so the page keeps responding however long a run
 * takes. It runs one at a time and skips to the newest, so results follow a slider while it moves. Results of the last
 * answer are kept, so pinning a scenario or dropping a pinned one runs nothing.
 */
export function startRunner(
  input: SimulationInput,
  day: string,
  onAnswer: (scenarios: Scenario[], results: SimulationResult[]) => void,
  onError: (error: unknown) => void
): Runner {
  const worker = new Worker(new URL('./simulation.worker.ts', import.meta.url), { type: 'module' });
  const send = (message: SimulatorMessage): void => worker.postMessage(message);
  let waiting: Scenario[] | null = null;
  let running = false;
  let stopped = false;
  let known = new Map<string, SimulationResult>();
  send({ input });

  const simulate = (scenario: Scenario): Promise<SimulationResult> =>
    new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<SimulationResult>) => resolve(data);
      worker.onerror = event => reject(new Error(event.message || 'The simulation stopped'));
      send({ params: paramsOf(scenario, day), view: viewOf(scenario) });
    });

  const work = async (): Promise<void> => {
    running = true;
    try {
      while (waiting && !stopped) {
        const scenarios: Scenario[] = waiting;
        waiting = null;
        const answered = new Map<string, SimulationResult>();
        const results: SimulationResult[] = [];
        for (const scenario of scenarios) {
          const key = JSON.stringify(scenario);
          const result = known.get(key) ?? answered.get(key) ?? (await simulate(scenario));
          answered.set(key, result);
          results.push(result);
        }
        known = answered;
        if (!stopped) onAnswer(scenarios, results);
      }
    } catch (error) {
      if (!stopped) onError(error);
    } finally {
      running = false;
    }
  };

  return {
    ask: scenarios => {
      waiting = scenarios;
      if (!running) void work();
    },
    stop: () => {
      stopped = true;
      worker.terminate();
    },
  };
}

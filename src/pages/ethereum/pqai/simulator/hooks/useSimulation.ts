import { useEffect, useRef, useState } from 'react';

import type { Answer } from '@/pages/ethereum/pqai/simulator/components/SimulatorView';
import { startRunner, type Runner } from '@/pages/ethereum/pqai/simulator/utils/runner';
import type { Scenario } from '@/pages/ethereum/pqai/simulator/utils/scenario';
import type { SimulationInput } from '@/pages/ethereum/pqai/simulator/utils/simulation';

export interface Simulation {
  /** Answers to the latest scenarios run, from their first runs until all are done. Null until the first */
  answers: Answer[] | null;
  /** Whether the current scenarios have runs left to do */
  running: boolean;
  error: unknown;
  retry: () => void;
}

/** The outcome of the last run and what it was for */
type Outcome = { input: SimulationInput } & (
  | { answers: Answer[]; asked: Scenario[]; done: boolean }
  | { error: unknown }
);

/**
 * Answers to `scenarios` on `input`, the validators on `day`, with Glamsterdam on `glamsterdam`, worked out off the main
 * thread
 */
export function useSimulation(
  input: SimulationInput | null,
  day: string | null,
  glamsterdam: string,
  scenarios: Scenario[]
): Simulation {
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [attempt, setAttempt] = useState(0);
  const runnerRef = useRef<Runner | null>(null);

  useEffect(() => {
    if (!input || !day) return;
    const started = startRunner(
      input,
      day,
      glamsterdam,
      (asked, results, done) =>
        setOutcome({
          input,
          asked,
          done,
          answers: asked.flatMap((scenario, i) => (results[i] ? [{ scenario, result: results[i] }] : [])),
        }),
      error => setOutcome({ input, error })
    );
    runnerRef.current = started;
    return () => started.stop();
  }, [input, day, glamsterdam, attempt]);

  useEffect(() => {
    if (input) runnerRef.current?.ask(scenarios);
  }, [input, day, glamsterdam, attempt, scenarios]);

  const current = outcome?.input === input ? outcome : null;
  const failed = current !== null && 'error' in current;
  return {
    answers: current && 'answers' in current ? current.answers : null,
    running: !!input && !failed && !(current && 'asked' in current && current.asked === scenarios && current.done),
    error: failed ? current.error : null,
    retry: () => {
      setOutcome(null);
      setAttempt(n => n + 1);
    },
  };
}

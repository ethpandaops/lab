import type { CountBy } from './owners';
import {
  FIRST_RUNS,
  simulation,
  type RunningSimulation,
  type SimulationInput,
  type SimulationParams,
  type SimulationResult,
} from './simulation';
import { sized, type UnsizedInput } from './tables';

/** A scenario to run */
export interface SimulationRequest {
  params: SimulationParams;
  by: CountBy;
  runs: number;
}

/** The validators, sent once, and then the scenarios to run on them. New ones replace any still running */
export type SimulatorMessage = { input: UnsizedInput } | { id: number; requests: SimulationRequest[] };

/** Results for the scenarios asked for: from the first runs of each, and again from all of them */
export interface SimulatorAnswer {
  id: number;
  results: SimulationResult[];
  done: boolean;
}

/** How long runs go on for before the worker looks for a newer message */
const SLICE_MS = 12;

let input: SimulationInput | null = null;
let newest = 0;

const nextMessage = (): Promise<void> => new Promise(resolve => setTimeout(resolve));

function answer(id: number, running: RunningSimulation[], done: boolean): void {
  const results = running.map(r => r.result());
  const message: SimulatorAnswer = { id, results, done };
  self.postMessage(message, { transfer: results.map(r => r.shares.buffer) });
}

async function run(id: number, from: SimulationInput, requests: SimulationRequest[]): Promise<void> {
  const running = requests.map(({ params, by, runs }) => simulation(from, params, by, runs));
  for (const r of running) while (!r.done && r.finished < FIRST_RUNS) r.advance();
  const isDone = (): boolean => running.every(r => r.done);
  answer(id, running, isDone());
  if (isDone()) return;
  while (!isDone()) {
    await nextMessage();
    if (id !== newest) return;
    const start = performance.now();
    while (!isDone() && performance.now() - start < SLICE_MS) running.find(r => !r.done)?.advance();
  }
  answer(id, running, true);
}

self.onmessage = ({ data }: MessageEvent<SimulatorMessage>): void => {
  if ('input' in data) {
    input = sized(data.input);
    return;
  }
  if (!input) throw new Error('No validators to simulate');
  newest = data.id;
  // An error in a promise never reaches the page, so throw it where it does
  run(data.id, input, data.requests).catch((error: unknown) =>
    setTimeout(() => {
      throw error;
    })
  );
};

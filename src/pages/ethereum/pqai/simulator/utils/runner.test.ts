import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { waitFor } from '@/test-utils';

import { startRunner } from './runner';
import { DEFAULT_SCENARIO, type Scenario } from './scenario';
import type { SimulationInput } from './simulation';

const input: SimulationInput = { groups: [], paces: [], depositedPerDay: 0, exitedPerDay: 0 };
const merging = (top: number): Scenario => ({ ...DEFAULT_SCENARIO, top });

/** Stands in for the browser's worker, which jsdom has none of */
class FakeWorker {
  static started: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  readonly sent: Array<{ params?: { mergers: number } }> = [];
  readonly terminate = vi.fn();
  constructor() {
    FakeWorker.started.push(this);
  }
  postMessage(message: { params?: { mergers: number } }): void {
    this.sent.push(message);
  }
  /** Scenarios it was asked to run, by how many merge */
  get asked(): number[] {
    return this.sent.flatMap(m => (m.params ? [m.params.mergers] : []));
  }
  answer(): void {
    this.onmessage?.({ data: `result ${this.asked.at(-1)}` });
  }
}

describe('startRunner', () => {
  const onAnswer = vi.fn();
  const onError = vi.fn();
  const start = (): { runner: ReturnType<typeof startRunner>; worker: FakeWorker } => {
    const runner = startRunner(input, '2026-12-21', onAnswer, onError);
    const worker = FakeWorker.started[0];
    if (!worker) throw new Error('No worker started');
    return { runner, worker };
  };

  beforeEach(() => {
    vi.stubGlobal('Worker', FakeWorker);
  });
  afterEach(() => {
    FakeWorker.started = [];
    onAnswer.mockReset();
    onError.mockReset();
  });

  it('runs one scenario at a time and skips to the newest while a control moves', async () => {
    const { runner, worker } = start();
    for (const top of [1, 2, 3, 4]) runner.ask([merging(top)]);
    expect(worker.asked).toEqual([1]);
    worker.answer();
    await waitFor(() => expect(worker.asked).toEqual([1, 4]));
    expect(onAnswer).toHaveBeenLastCalledWith([merging(1)], ['result 1']);
    worker.answer();
    await waitFor(() => expect(onAnswer).toHaveBeenLastCalledWith([merging(4)], ['result 4']));
    expect(FakeWorker.started).toHaveLength(1);
  });

  it('answers a pinned scenario with the current one, and runs neither again', async () => {
    const { runner, worker } = start();
    runner.ask([merging(5)]);
    worker.answer();
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));

    runner.ask([merging(5), merging(5)]);
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
    runner.ask([merging(6), merging(5)]);
    await waitFor(() => expect(worker.asked).toEqual([5, 6]));
    worker.answer();
    await waitFor(() => expect(onAnswer).toHaveBeenLastCalledWith([merging(6), merging(5)], ['result 6', 'result 5']));
  });

  it('reports a worker that fails, and nothing once stopped', async () => {
    const { runner, worker } = start();
    runner.ask([merging(1)]);
    worker.onerror?.({ message: 'out of memory' });
    await waitFor(() => expect(onError).toHaveBeenCalledWith(new Error('out of memory')));

    runner.ask([merging(2)]);
    runner.stop();
    worker.answer();
    await Promise.resolve();
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(onAnswer).not.toHaveBeenCalled();
  });
});

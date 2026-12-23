import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startRunner } from './runner';
import { DEFAULT_SCENARIO, type Scenario } from './scenario';
import type { SimulationInput } from './simulation';

const input = { groups: [] } as unknown as SimulationInput;
const merging = (top: number): Scenario => ({ ...DEFAULT_SCENARIO, top });

type Message = { id?: number; requests?: Array<{ params: { mergers: { count: number } } }> };

/** Stands in for the browser's worker, which jsdom has none of */
class FakeWorker {
  static started: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  readonly sent: Message[] = [];
  readonly terminate = vi.fn();
  constructor() {
    FakeWorker.started.push(this);
  }
  postMessage(message: Message): void {
    this.sent.push(message);
  }
  /** Scenarios each message asked for, by how many merge */
  get asked(): number[][] {
    return this.sent.flatMap(m => (m.requests ? [m.requests.map(r => r.params.mergers.count)] : []));
  }
  /** Answers a message, the newest one unless said, from its first runs or from all of them */
  answer(from: 'first' | 'all', at = this.sent.length - 1): void {
    const { id, requests } = this.sent[at] ?? {};
    const results = requests?.map(r => `${from} ${r.params.mergers.count}`);
    this.onmessage?.({ data: { id, results, done: from === 'all' } });
  }
}

describe('startRunner', () => {
  const onAnswer = vi.fn();
  const onError = vi.fn();
  const start = (): { runner: ReturnType<typeof startRunner>; worker: FakeWorker } => {
    const runner = startRunner(input, '2026-12-21', '2027-01-26', onAnswer, onError);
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

  it('answers from the first runs, then from all of them', () => {
    const { runner, worker } = start();
    runner.ask([merging(1)]);
    worker.answer('first');
    expect(onAnswer).toHaveBeenLastCalledWith([merging(1)], ['first 1'], false);
    worker.answer('all');
    expect(onAnswer).toHaveBeenLastCalledWith([merging(1)], ['all 1'], true);
  });

  it('waits only for first runs while a control moves, and skips to the newest', () => {
    const { runner, worker } = start();
    for (const top of [1, 2, 3, 4]) runner.ask([merging(top)]);
    expect(worker.asked).toEqual([[1]]);
    worker.answer('first');
    expect(onAnswer).toHaveBeenLastCalledWith([merging(1)], ['first 1'], false);
    expect(worker.asked).toEqual([[1], [4]]);
    worker.answer('first');
    runner.ask([merging(5)]);
    expect(worker.asked).toEqual([[1], [4], [5]]);

    // The full answer to 4 was on its way when 5 took over
    worker.answer('all', 2);
    expect(onAnswer).toHaveBeenLastCalledWith([merging(4)], ['first 4'], false);
    worker.answer('all');
    expect(onAnswer).toHaveBeenLastCalledWith([merging(5)], ['all 5'], true);
    expect(FakeWorker.started).toHaveLength(1);
  });

  it('keeps a pinned scenario whole while the current one changes, and runs neither again', () => {
    const { runner, worker } = start();
    runner.ask([merging(5)]);
    worker.answer('all');
    runner.ask([merging(5), merging(5)]);
    expect(onAnswer).toHaveBeenLastCalledWith([merging(5), merging(5)], ['all 5', 'all 5'], true);
    for (const top of [6, 7]) {
      runner.ask([merging(top), merging(5)]);
      worker.answer('first');
      expect(onAnswer).toHaveBeenLastCalledWith([merging(top), merging(5)], [`first ${top}`, 'all 5'], false);
    }
    expect(worker.asked).toEqual([[5], [6], [7]]);
  });

  it('runs nothing again when only the orbit seats change, which no result depends on', () => {
    const { runner, worker } = start();
    runner.ask([merging(5)]);
    worker.answer('all');
    runner.ask([{ ...merging(5), orbit: 2048 }]);
    expect(onAnswer).toHaveBeenCalledTimes(2);
    expect(worker.asked).toEqual([[5]]);
  });

  it('reports a worker that fails, and nothing once stopped', () => {
    const { runner, worker } = start();
    runner.ask([merging(1)]);
    worker.onerror?.({ message: 'out of memory' });
    expect(onError).toHaveBeenCalledWith(new Error('out of memory'));

    runner.ask([merging(2)]);
    runner.stop();
    worker.answer('all');
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(onAnswer).not.toHaveBeenCalled();
  });
});

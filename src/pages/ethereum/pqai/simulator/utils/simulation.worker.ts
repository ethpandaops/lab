import type { HolderView } from '@/pages/ethereum/pqai/orbit/constants';

import { simulate, type SimulationInput, type SimulationParams } from './simulation';

/** The validators, sent once, and then each scenario to run on them */
export type SimulatorMessage = { input: SimulationInput } | { params: SimulationParams; view: HolderView };

let input: SimulationInput | null = null;

self.onmessage = ({ data }: MessageEvent<SimulatorMessage>): void => {
  if ('input' in data) {
    input = data.input;
    return;
  }
  if (!input) throw new Error('No validators to simulate');
  const result = simulate(input, data.params, data.view);
  self.postMessage(result, { transfer: [result.shares.buffer] });
};

import { describe, expect, it } from 'vitest';
import type { Network } from '@/hooks/useConfig';
import { formatLiveFor, getNetworkChanges } from './fork-timeline';

const DAY = 86400;
const EPOCH = 384;
const network: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824023,
  genesis_delay: 604800,
  forks: { consensus: { electra: { epoch: 364032 }, fulu: { epoch: 411392 }, gloas: { epoch: 600000 } } },
  blob_schedule: [
    { epoch: 419072, max_blobs_per_block: 21 },
    { epoch: 411392, max_blobs_per_block: 12 },
    { epoch: 412672, max_blobs_per_block: 15 },
  ],
};
const label = (change: ReturnType<typeof getNetworkChanges>[number]): string | null =>
  change.kind === 'fork' ? change.fork.name : change.kind === 'blobs' ? change.slug : change.release.slug;

describe('getNetworkChanges', () => {
  it('puts forks, blob limits and required releases in order of activation', () => {
    expect(getNetworkChanges(network, 420000).map(change => [change.epoch, label(change)])).toEqual([
      [0, 'phase0'],
      [364032, 'electra'],
      [411392, 'fulu'],
      [411392, null],
      [412672, 'bpo1'],
      [419072, 'bpo2'],
      [501248, 'eip-8560'],
      [600000, 'gloas'],
    ]);
  });

  it('counts a change as live from its epoch until the next of its kind, and for that long', () => {
    const at = (epoch: number): Array<[string | null, number]> =>
      getNetworkChanges(network, epoch)
        .filter(change => change.isLive)
        .map(change => [label(change), change.liveFor / EPOCH]);
    expect(at(412671)).toEqual([
      ['fulu', 1279],
      [null, 1279],
    ]);
    expect(at(412672)).toEqual([
      ['fulu', 1280],
      ['bpo1', 0],
    ]);
    expect(at(600000)).toEqual([
      ['bpo2', 180928],
      ['eip-8560', 98752],
      ['gloas', 0],
    ]);
  });

  it('gives an upcoming change no time live', () => {
    const upcoming = getNetworkChanges(network, 501247).filter(change => change.isUpcoming);
    expect(upcoming.map(change => [label(change), change.liveFor, change.at])).toEqual([
      ['eip-8560', 0, 1799303255],
      ['gloas', 0, 1837224023],
    ]);
  });
});

it('formats how long a change was live', () => {
  expect(formatLiveFor(50 * EPOCH)).toBe('5 hours');
  expect(formatLiveFor(DAY)).toBe('1 day');
  expect(formatLiveFor(59.9 * DAY)).toBe('59 days');
  expect(formatLiveFor(210.4 * DAY)).toBe('7 months');
  expect(formatLiveFor(731 * DAY)).toBe('2 years');
  expect(formatLiveFor(765 * DAY)).toBe('2 years 1 month');
});

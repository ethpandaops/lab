import { describe, expect, it } from 'vitest';
import type { Network } from '@/hooks/useConfig';
import { formatLiveFor, getNetworkChanges, getRoad, type NetworkChange } from './fork-timeline';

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
const atEpoch = (epoch: number): number => network.genesis_time + epoch * EPOCH;
const at = (time: string): number => Date.parse(time) / 1000;

describe('getNetworkChanges', () => {
  it('puts forks, blob limits and required releases in order of activation', () => {
    expect(getNetworkChanges(network, atEpoch(420000)).map(({ epoch, id }) => [epoch, id])).toEqual([
      [0, 'phase0'],
      [364032, 'electra'],
      [411392, 'fulu'],
      [411392, 'blobs-411392'],
      [412672, 'bpo1'],
      [419072, 'bpo2'],
      [501248, 'eip-8560'],
      [600000, 'gloas'],
    ]);
  });

  it('counts a change as live from its epoch until the next of its kind, and for that long', () => {
    const liveAt = (epoch: number): Array<[string, number]> =>
      getNetworkChanges(network, atEpoch(epoch))
        .filter(({ standing }) => standing === 'live')
        .map(({ id, liveFor }) => [id, liveFor / EPOCH]);
    expect(liveAt(412671)).toEqual([
      ['fulu', 1279],
      ['blobs-411392', 1279],
    ]);
    expect(liveAt(412672)).toEqual([
      ['fulu', 1280],
      ['bpo1', 0],
    ]);
    expect(liveAt(600000)).toEqual([
      ['bpo2', 180928],
      ['eip-8560', 98752],
      ['gloas', 0],
    ]);
  });

  it('gives an upcoming change no time live', () => {
    const upcoming = getNetworkChanges(network, atEpoch(501248) - 1).filter(({ standing }) => standing === 'scheduled');
    expect(upcoming.map(change => [change.id, change.liveFor, change.at])).toEqual([
      ['eip-8560', 0, 1799303255],
      ['gloas', 0, 1837224023],
    ]);
  });

  it("knows a devnet's Heze and Izar, and doesn't say they hold what is planned for Mainnet", () => {
    const devnet: Network = {
      ...network,
      name: 'hegota-devnet-1',
      blob_schedule: [],
      forks: { consensus: { gloas: { epoch: 0 }, heze: { epoch: 20 }, izar: { epoch: 2 ** 64 } } },
    };
    const changes = getNetworkChanges(devnet, atEpoch(30));
    expect(changes.map(({ id, standing, liveFor }) => [id, standing, liveFor / EPOCH])).toEqual([
      ['phase0', 'past', 0],
      ['gloas', 'past', 20],
      ['heze', 'live', 10],
    ]);
    const [upcoming] = getNetworkChanges(devnet, atEpoch(10)).slice(-1);
    for (const change of [changes.at(-1), upcoming]) {
      expect(change).toMatchObject({ id: 'heze' });
      expect([change?.description, change?.summary]).toEqual([undefined, undefined]);
    }
  });
});

describe('getRoad', () => {
  const mainnet: Network = {
    ...network,
    forks: { consensus: { electra: { epoch: 364032 }, fulu: { epoch: 411392 } } },
    planned_forks: [
      { name: 'gloas', timestamp: at('2027-01-26T14:40:23Z'), confirmed: true },
      { name: 'heze', timestamp: at('2027-01-27T00:00:00Z'), confirmed: false },
      { name: 'izar', timestamp: at('2027-02-01T00:00:00Z'), confirmed: false },
    ],
  };
  /** Each stop with where it stands and the EIP pages under it */
  const road = (on: Network, time: string): Array<[string, string, string[]]> => {
    const changes = getNetworkChanges(on, at(time));
    return getRoad(on, changes).map(({ change, eips }) => [
      change.id,
      change.standing,
      eips.map(page => (page.kind === 'release' ? page.change.id : page.kind)),
    ]);
  };

  it('moves a required release under the live fork the second it starts', () => {
    expect(road(mainnet, '2027-01-07T06:27:34Z')).toEqual([
      ['fulu', 'live', []],
      ['eip-8560', 'scheduled', []],
      ['gloas', 'scheduled', []],
      ['heze', 'target', ['bls-validators']],
      ['izar', 'target', []],
    ]);
    expect(road(mainnet, '2027-01-07T06:27:35Z')).toEqual([
      ['fulu', 'live', ['eip-8560']],
      ['gloas', 'scheduled', []],
      ['heze', 'target', ['bls-validators']],
      ['izar', 'target', []],
    ]);
  });

  it('keeps a fork whose target day passed in its place, without a date, and its EIP with it', () => {
    expect(road(mainnet, '2027-01-28T00:00:00Z')).toEqual([
      ['gloas', 'live', ['eip-8560']],
      ['heze', 'undated', ['bls-validators']],
      ['izar', 'target', []],
    ]);
  });

  it('ends the pause at Izar, and keeps the 0x00 page under the live fork', () => {
    const scheduled = { ...mainnet, forks: { consensus: { heze: { epoch: 506000 }, izar: { epoch: 507000 } } } };
    expect(road(scheduled, '2027-06-01T00:00:00Z')).toEqual([['izar', 'live', ['bls-validators']]]);
    const pause = getNetworkChanges(scheduled, at('2027-06-01T00:00:00Z')).find(({ id }) => id === 'eip-8560');
    expect([pause?.standing, (pause?.liveFor ?? 0) / EPOCH]).toEqual(['past', 5752]);
  });

  it('shows the right day of a fork confirmed without a time, and no epoch it was never given', () => {
    const rough: Network = {
      ...mainnet,
      planned_forks: [{ name: 'heze', timestamp: at('2027-02-10T00:00:00Z'), confirmed: true }],
    };
    const heze = (time: string): NetworkChange | undefined =>
      getNetworkChanges(rough, at(time)).find(({ id }) => id === 'heze');
    const before = heze('2027-02-09T23:59:00Z');
    expect(new Date((before?.at ?? 0) * 1000).toISOString().slice(0, 10)).toBe('2027-02-10');
    expect([before?.standing, before?.epoch]).toEqual(['scheduled', undefined]);
    expect(heze('2027-02-10T00:07:00Z')).toMatchObject({ standing: 'live', epoch: undefined });
  });

  it('makes a blob limit that comes on its own a stop that says what it allows', () => {
    const limits = { ...mainnet, blob_schedule: [{ epoch: 502000, max_blobs_per_block: 32 }] };
    const stops = getRoad(limits, getNetworkChanges(limits, at('2027-01-08T00:00:00Z')));
    expect(stops[1]?.change).toMatchObject({ id: 'bpo1', summary: 'Up to 32 blobs per block.' });
  });

  it('shows a testnet only what is planned for it', () => {
    const hoodi: Network = {
      ...network,
      name: 'hoodi',
      genesis_time: 1742213400,
      forks: { consensus: { electra: { epoch: 2048 }, fulu: { epoch: 50688 }, gloas: { epoch: 143616 } } },
      blob_schedule: [],
    };
    expect(road(hoodi, '2027-01-01T00:00:00Z')).toEqual([
      ['gloas', 'live', []],
      ['eip-8560', 'scheduled', []],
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

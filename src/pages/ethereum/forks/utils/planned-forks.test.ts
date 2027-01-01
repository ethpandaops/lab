import { describe, expect, it } from 'vitest';
import type { Network } from '@/hooks/useConfig';
import { countAlternatives, daysUntil, plannedFork } from './planned-forks';

const at = (time: string): number => Date.parse(time) / 1000;
const network: Network = {
  name: 'mainnet',
  display_name: 'Mainnet',
  chain_id: 1,
  genesis_time: 1606824023,
  genesis_delay: 0,
  forks: { consensus: {} },
  planned_forks: [
    { name: 'gloas', timestamp: at('2027-01-26T14:40:23Z'), confirmed: true },
    {
      name: 'heze',
      timestamp: at('2027-01-27T00:00:00Z'),
      confirmed: false,
      alternatives: [at('2027-04-06T00:00:00Z')],
    },
  ],
};
const withSchedule = (epoch: number): Network => ({ ...network, forks: { consensus: { heze: { epoch } } } });

describe('plannedFork', () => {
  it('turns a confirmed date live at its second', () => {
    expect(plannedFork(network, 'gloas', at('2027-01-26T14:40:22Z')).standing).toBe('scheduled');
    expect(plannedFork(network, 'gloas', at('2027-01-26T14:40:23Z')).standing).toBe('live');
  });

  it('never turns a target live: once its day is over it has no date', () => {
    expect(plannedFork(network, 'heze', at('2027-01-27T23:59:59Z'))).toEqual({
      name: 'heze',
      standing: 'target',
      at: at('2027-01-27T12:00:00Z'),
    });
    expect(plannedFork(network, 'heze', at('2027-01-28T00:00:00Z'))).toEqual({ name: 'heze', standing: 'undated' });
    expect(plannedFork(network, 'izar', at('2027-01-01T00:00:00Z')).standing).toBe('undated');
  });

  it('takes an alternative for a target only, and the target where there is no such alternative', () => {
    const now = at('2027-01-01T00:00:00Z');
    expect(plannedFork(network, 'heze', now, 1).at).toBe(at('2027-04-06T12:00:00Z'));
    expect(plannedFork(network, 'heze', now, 2).at).toBe(at('2027-01-27T12:00:00Z'));
    expect(plannedFork(network, 'gloas', now, 1).at).toBe(at('2027-01-26T14:40:23Z'));
    expect(countAlternatives(network)).toBe(1);
  });

  it("lets the network's fork schedule win once it has an epoch", () => {
    const now = at('2027-01-01T00:00:00Z');
    expect(plannedFork(withSchedule(507_000), 'heze', now, 1)).toEqual({
      name: 'heze',
      standing: 'scheduled',
      at: 1606824023 + 507_000 * 384,
    });
    expect(plannedFork(withSchedule(18446744073709552000), 'heze', now).standing).toBe('target');
  });
});

it('counts days by the calendar', () => {
  expect(daysUntil(at('2027-01-27T12:00:00Z'), at('2027-01-01T23:59:00Z'))).toBe(26);
  expect(daysUntil(at('2027-01-27T12:00:00Z'), at('2027-01-27T00:01:00Z'))).toBe(0);
});

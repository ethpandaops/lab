import { describe, expect, it } from 'vitest';
import type { FctValidatorBlsCredentialByEntityDaily } from '@/api/types.gen';
import { conversionPace, groupHolders, toSquares, validatorsLeft } from './bls-validators';

describe('conversionPace', () => {
  it('averages the last 30 days, and finds the fastest and slowest 30 in a row', () => {
    const quiet = Array<number>(40).fill(1);
    expect(conversionPace([...quiet, 301, ...Array<number>(34).fill(2)])).toEqual({
      now: 2,
      fastest: (301 + 29 * 2) / 30,
      slowest: 1,
    });
    expect(conversionPace(quiet.slice(0, 29))).toBeNull();
  });
});

it('takes the pace off the count until the time, never below none', () => {
  expect(validatorsLeft(100, 8, 0, 2.5 * 86_400)).toBe(80);
  expect(validatorsLeft(100, 8, 86_400, 0)).toBe(100);
  expect(validatorsLeft(100, 8, 0, 20 * 86_400)).toBe(0);
});

it('groups validators by owner, then operator, with the small holders together', () => {
  const row = (
    organisation: string,
    operator_organisation: string,
    state: string,
    validator_count: number
  ): FctValidatorBlsCredentialByEntityDaily => ({
    organisation,
    operator_organisation,
    state,
    validator_count,
    balance: validator_count * 33e9,
  });
  const holders = groupHolders([
    row('small', 'x', 'active', 49),
    row('tiny', 'x', 'exited', 1),
    row('owner', 'x', 'active', 1172),
    row('unknown', 'unknown', 'active', 90),
    row('unknown', 'unknown', 'silent', 10),
    row('whale_0xabc', 'unknown', 'pending', 5),
    row('unknown', 'staked', 'active', 50),
    row('left', 'left', 'active', 0),
  ]);
  expect(holders.map(({ id, others, count, states }) => [id, others, count, states])).toEqual([
    [undefined, undefined, 105, { active: 95, silent: 10, exited: 0 }],
    ['owner', undefined, 1172, { active: 1172, silent: 0, exited: 0 }],
    ['staked', undefined, 50, { active: 50, silent: 0, exited: 0 }],
    [undefined, ['small', 'tiny'], 50, { active: 49, silent: 0, exited: 1 }],
  ]);
  expect(holders[1]!.eth).toBe(1172 * 33);
});

it('splits squares so that they add up to those of the whole', () => {
  expect(toSquares([5024, 356, 139])).toEqual([502, 36, 14]);
  expect(toSquares([26, 26, 26])).toEqual([3, 3, 2]);
  expect(toSquares([3, 0, 0])).toEqual([1, 0, 0]);
  expect(toSquares([0, 0])).toEqual([0, 0]);
});

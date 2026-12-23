import { describe, expect, it } from 'vitest';

import type { FctValidatorStakeByEntityDaily, FctValidatorStakeByWithdrawalAddressDaily } from '@/api/types.gen';

import { coreToday, holdersToday, stakeToday, type TodayRows } from './today';

const GWEI = 1e9;
const kinds = { organisation: new Map(), allocator: new Map() };
const address = (
  organisation: string,
  principal: string,
  large: number[],
  small = 0
): FctValidatorStakeByWithdrawalAddressDaily => ({
  day_start_date: '2026-12-21',
  epoch: 5,
  organisation,
  operator_organisation: 'x',
  principal,
  validator_count: large.length + small,
  effective_balance: (large.reduce((sum, eth) => sum + eth, 0) + small * 32) * GWEI,
  large_effective_balances: large.map(eth => eth * GWEI),
});
const addresses = [
  address('a', 'unknown', Array<number>(600).fill(2048), 10),
  address('a', 'fund', Array<number>(500).fill(1500)),
  address('b', 'unknown', Array<number>(100).fill(1000)),
];
const entity = (organisation: string, validators: number, eth: number): FctValidatorStakeByEntityDaily => ({
  organisation,
  operator_organisation: 'x',
  active_validator_count: validators,
  active_effective_balance: eth * GWEI,
});
const entityRows = [entity('a', 1110 + 40, 600 * 2048 + 320 + 750_000 + 40 * 32), entity('b', 100, 100_000)];
const stake = stakeToday(addresses, entityRows, kinds);
const rows: TodayRows = {
  stake,
  addresses,
  validators: 1250,
  kinds,
  cores: [
    {
      organisation: 'a',
      operator_organisation: 'x',
      principal: 'fund',
      validator_count: 7168,
      effective_balance: 7168e9,
    },
  ].map(row => ({
    ...row,
    top_n: 7168,
    day_start_date: '2026-12-21',
    epoch: 6,
    top_n_effective_balance: 7168e9,
    min_effective_balance: 32e9,
  })),
};

describe('stakeToday', () => {
  it("adds what an entity holds at addresses too small to list to that entity's own stake", () => {
    const owners = holdersToday(stake, 'owner', false);
    expect(owners.get('a')).toEqual({ validators: 610 + 40, eth: 600 * 2048 + 50 * 32 });
    expect(owners.get('fund')).toEqual({ validators: 500, eth: 750_000 });
    expect(holdersToday(stake, 'organisation', false).get('a')?.validators).toBe(1150);
  });
});

describe('coreToday', () => {
  it('reads a recorded size, counted as asked', () => {
    expect(coreToday(rows, 7168, 'owner', false)).toMatchObject({
      entities: [{ entity: 'fund', seats: 7168 }],
      coreEth: 7168,
      minEth: 32,
      validators: 1250,
    });
    expect(coreToday(rows, 7168, 'organisation', false)?.entities[0]?.entity).toBe('a');
  });

  it('takes the largest validators at any other size, and has none when too few are listed', () => {
    const core = coreToday(rows, 1150, 'owner', false);
    expect(core?.entities.map(e => [e.entity, e.seats])).toEqual([
      ['a', 600],
      ['fund', 500],
      ['b', 50],
    ]);
    expect(core).toMatchObject({ coreEth: 600 * 2048 + 750_000 + 50_000, minEth: 1000, day: '2026-12-21' });
    // All stake: a has 1,230,400 ETH of 2,080,400, so it passes a third and a half alone
    expect(core).toMatchObject({ needed: [1, 1, 2], neededOfAll: [1, 1, 2] });
    expect(coreToday(rows, 1201, 'owner', false)).toBeNull();
  });
});

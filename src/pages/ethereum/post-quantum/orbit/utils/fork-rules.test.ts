import { describe, expect, it } from 'vitest';

import type { FctValidatorStakeByWithdrawalAddressDaily } from '@/api/types.gen';
import type { HolderView } from '@/pages/ethereum/post-quantum/orbit/constants';

import { addressGroups, forkRulesCore, mergeGroup, type AddressGroup } from './fork-rules';

const group = (entity: string, eth: number, largeEth: number[], validators: number, compounding = 1): AddressGroup => ({
  entity,
  organisation: entity,
  validators,
  eth,
  compoundingValidators: compounding,
  largeEth,
});

const BY_ORGANISATION: HolderView = { by: 'organisation', split: [], splitBy: 'operator_organisation' };

describe('addressGroups', () => {
  it('skips rows without validators and keys each group by its holder, split or not', () => {
    const rows: FctValidatorStakeByWithdrawalAddressDaily[] = [
      {
        organisation: 'lido',
        operator_organisation: 'p2p',
        validator_count: 2,
        effective_balance: 4096e9,
        large_effective_balances: [2048e9, 2048e9],
      },
      { organisation: 'kraken', operator_organisation: 'staked', validator_count: 1, effective_balance: 64e9 },
      { organisation: 'whale_0xdead', validator_count: 0, effective_balance: 0, large_effective_balances: [] },
    ];
    expect(addressGroups(rows, BY_ORGANISATION)).toEqual([
      {
        entity: 'lido',
        organisation: 'lido',
        validators: 2,
        eth: 4096,
        compoundingValidators: 0,
        largeEth: [2048, 2048],
      },
      { entity: 'kraken', organisation: 'kraken', validators: 1, eth: 64, compoundingValidators: 0, largeEth: [] },
    ]);
    expect(addressGroups(rows, { ...BY_ORGANISATION, split: ['lido'] }).map(g => g.entity)).toEqual([
      'lido>p2p',
      'kraken',
    ]);
  });

  it('gives every group at an address the 0x02 validators of the whole address, whoever holds them', () => {
    const rows: FctValidatorStakeByWithdrawalAddressDaily[] = [
      {
        withdrawal_address: '0xvault',
        organisation: 'lido',
        operator_organisation: 'p2p',
        validator_count: 2,
        effective_balance: 64e9,
        compounding_validator_count: 0,
      },
      {
        withdrawal_address: '0xvault',
        organisation: 'lido',
        operator_organisation: 'kiln',
        validator_count: 3,
        effective_balance: 96e9,
        compounding_validator_count: 4,
      },
      {
        withdrawal_address: '0xother',
        organisation: 'kraken',
        operator_organisation: 'staked',
        validator_count: 1,
        effective_balance: 64e9,
        compounding_validator_count: 0,
      },
    ];
    const split = { ...BY_ORGANISATION, split: ['lido'] };
    expect(addressGroups(rows, split).map(g => [g.entity, g.compoundingValidators])).toEqual([
      ['lido>p2p', 4],
      ['lido>kiln', 4],
      ['kraken', 0],
    ]);
  });

  it("reads only the day's latest snapshot when two were written", () => {
    const rows: FctValidatorStakeByWithdrawalAddressDaily[] = [
      {
        organisation: 'kiln',
        epoch: 10,
        validator_count: 1,
        effective_balance: 2048e9,
        large_effective_balances: [2048e9],
      },
      { organisation: 'kiln', epoch: 11, validator_count: 2, effective_balance: 4096e9, large_effective_balances: [] },
    ];
    expect(addressGroups(rows, { ...BY_ORGANISATION, split: ['lido'] }).map(g => [g.validators, g.eth])).toEqual([
      [2, 4096],
    ]);
  });
});

describe('mergeGroup', () => {
  it('folds a group into full validators and one for the rest, only into a 0x02 validator it has', () => {
    expect(mergeGroup(group('a', 10_000, [], 300), 8192)).toEqual([8192, 1808]);
    expect(mergeGroup(group('a', 16_384, [], 512), 8192)).toEqual([8192, 8192]);
    expect(mergeGroup(group('a', 10_000, [], 300, 0), 8192)).toBeNull();
  });
});

describe('forkRulesCore', () => {
  const groups = [
    group('a', 20_000, [2048, 2048], 300),
    group('b', 6000, [1900, 1900, 1900], 3),
    group('c', 3000, [1500, 1500], 2, 0),
    group('d', 4000, [2000, 2000], 2),
  ];
  const totals = [
    { entity: 'a', validators: 300 },
    { entity: 'd', validators: 10 },
  ];

  it('seats the largest validators, with no merges and no exits', () => {
    const core = forkRulesCore(groups, totals, 10_000, {
      coreSize: 4,
      maxBalanceEth: 2048,
      merge: 'none',
      mergers: [],
      exits: [],
    });
    expect(core.entities.map(e => [e.entity, e.seats])).toEqual([
      ['a', 2],
      ['d', 2],
    ]);
    expect(core.coreEth).toBe(8096);
  });

  it('merges only groups with a 0x02 validator, and takes exited entities out of the core and the totals', () => {
    const core = forkRulesCore(groups, totals, 10_000, {
      coreSize: 4,
      maxBalanceEth: 8192,
      merge: 'all',
      mergers: [],
      exits: ['d'],
    });
    expect(core.entities.map(e => [e.entity, e.seats, e.coreEth])).toEqual([
      ['a', 3, 20_000],
      ['b', 1, 6000],
    ]);
    expect(core.coreEth).toBe(26_000);
  });

  it('merges only the chosen entities, and fills the core from validators the table only counts when the listed ones run out', () => {
    const core = forkRulesCore(groups, totals, 10_000, {
      coreSize: 12,
      maxBalanceEth: 8192,
      merge: 'chosen',
      mergers: ['b'],
      exits: [],
    });
    const unlisted = (20_000 - 4096) / 298;
    expect(core.entities.map(e => [e.entity, e.seats])).toEqual([
      ['b', 1],
      ['a', 7],
      ['d', 2],
      ['c', 2],
    ]);
    expect(core.entities[1]?.coreEth).toBeCloseTo(4096 + 5 * unlisted);
  });

  it('shares the last seats among validators of the same balance by how many each entity has', () => {
    const tied = [group('x', 32 * 300, [], 300, 0), group('y', 32 * 100, [], 100, 0)];
    const core = forkRulesCore(tied, [], 400, {
      coreSize: 10,
      maxBalanceEth: 2048,
      merge: 'none',
      mergers: [],
      exits: [],
    });
    expect(core.entities.map(e => [e.entity, e.seats])).toEqual([
      ['x', 8],
      ['y', 2],
    ]);
  });
});

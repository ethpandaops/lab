import { describe, expect, it } from 'vitest';

import type { DimValidatorLabel } from '@/api/types.gen';

import { holderBehind, ownerOf, type LabelKinds } from './owners';

const labels = (kinds: Record<string, string>): Map<string, DimValidatorLabel> =>
  new Map(Object.entries(kinds).map(([label, kind]) => [label, { label, kind }]));
const kinds: LabelKinds = {
  organisation: labels({ kiln: 'staking_provider', binance: 'exchange', everstake: 'staking_provider' }),
  allocator: labels({
    'kiln/direct': 'direct_staking',
    'binance/staking': 'custodial_staking',
    'everstake/pool': 'pool',
  }),
};

describe('ownerOf', () => {
  it('names the owner where the attribution does, whoever the stake is with', () => {
    expect(ownerOf({ principal: 'fund', organisation: 'kiln', allocator: 'kiln/direct' }, kinds)).toBe('fund');
  });

  it("takes the organisation the stake is with, unless it's a client's", () => {
    expect(ownerOf({ organisation: 'binance', allocator: 'binance/staking' }, kinds)).toBe('binance');
    expect(ownerOf({ organisation: 'everstake', allocator: 'everstake/pool' }, kinds)).toBe('everstake');
    expect(ownerOf({ organisation: 'kiln', allocator: 'kiln/direct' }, kinds)).toBe('unknown');
  });

  it("goes by the company's kind when the product isn't known, and by its name when neither is", () => {
    expect(ownerOf({ organisation: 'kiln', allocator: 'unknown' }, kinds)).toBe('unknown');
    expect(ownerOf({ organisation: 'whale_0x1', allocator: '' }, kinds)).toBe('whale_0x1');
    expect(ownerOf({ organisation: '', principal: 'unknown' }, kinds)).toBe('unknown');
  });
});

describe('holderBehind', () => {
  const lido = { owner: 'lido', organisation: 'lido', operatorOrganisation: 'kiln', operator: 'lido/1/4' };

  it('counts by each view, and by node operator only where Lido is the holder', () => {
    const fund = { owner: 'fund', organisation: 'kiln', operatorOrganisation: 'kiln', operator: 'kiln/1' };
    expect(
      (['owner', 'organisation', 'operator_organisation'] as const).map(by => holderBehind(fund, by, true))
    ).toEqual(['fund', 'kiln', 'kiln']);
    expect(holderBehind(lido, 'owner', false)).toBe('lido');
    expect(holderBehind(lido, 'owner', true)).toBe('lido/1/4');
    expect(holderBehind(lido, 'operator_organisation', true)).toBe('kiln');
    expect(holderBehind({ ...lido, operator: 'unknown' }, 'owner', true)).toBe('lido');
  });
});

import { describe, expect, it } from 'vitest';

import { bunkerSearchSchema } from './constants';

describe('bunkerSearchSchema', () => {
  it('reads holders as the router parses them: ETH bands as numbers, the rest as strings', () => {
    expect(bunkerSearchSchema.parse({ t: '30d', holders: 1000 })).toEqual({ t: '30d', holders: 1000 });
    expect(bunkerSearchSchema.parse({ holders: 10 })).toEqual({ holders: 10 });
    expect(bunkerSearchSchema.parse({ holders: 'usd1m' })).toEqual({ holders: 'usd1m' });
  });

  it('drops holders the page has no option for', () => {
    expect(bunkerSearchSchema.parse({ holders: 999 })).toEqual({});
    expect(bunkerSearchSchema.parse({ holders: 'usd5m' })).toEqual({});
  });

  it('reads the largest-addresses filter as a key exposure and drops anything else', () => {
    expect(bunkerSearchSchema.parse({ largest: 'signed' })).toEqual({ largest: 'signed' });
    expect(bunkerSearchSchema.parse({ largest: 'never_signed', t: '1y' })).toEqual({
      largest: 'never_signed',
      t: '1y',
    });
    expect(bunkerSearchSchema.parse({ largest: 'all' })).toEqual({});
    expect(bunkerSearchSchema.parse({ largest: 'below_1_eth' })).toEqual({});
  });
});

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
});

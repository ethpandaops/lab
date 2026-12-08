import { describe, expect, it } from 'vitest';

import { consolidationChurnEth } from './churn';

describe('consolidationChurnEth', () => {
  it('leaves Electra consolidations what the balance churn has above the 256 ETH activation and exit cap', () => {
    // 44.41M ETH / 65,536 = 677.6, so 677 ETH of balance churn and 421 ETH for consolidations
    expect(consolidationChurnEth(44_410_000, 'electra')).toBe(421);
    expect(consolidationChurnEth(20_000_000, 'electra')).toBe(49);
  });

  it('gives Electra consolidations nothing until the balance churn passes the cap', () => {
    expect(consolidationChurnEth(10_000_000, 'electra')).toBe(0);
    expect(consolidationChurnEth(1_000_000, 'electra')).toBe(0);
  });

  it('derives Gloas consolidation churn from the total stake alone', () => {
    expect(consolidationChurnEth(44_410_000, 'gloas')).toBe(677);
    expect(consolidationChurnEth(10_000_000, 'gloas')).toBe(152);
  });
});

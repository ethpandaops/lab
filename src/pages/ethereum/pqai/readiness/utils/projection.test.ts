import { describe, expect, it } from 'vitest';

import { crossing, crossingAtPace, fullChurnPath } from './projection';

const DAY = 86_400;
const START = 1_800_000_000;

const TOTAL = 65_536_000;
const BALANCE_CHURN = TOTAL / 65_536;
const ELECTRA_PER_DAY = (BALANCE_CHURN - 256) * 225;
const GLOAS_PER_DAY = BALANCE_CHURN * 225;
const start = { seconds: START, compoundingEth: TOTAL / 2, totalEth: TOTAL };
const toMove = (share: number): number => share * TOTAL - TOTAL / 2;
const daysTo = (path: ReturnType<typeof fullChurnPath>, share: number): number =>
  ((crossing(path, share) ?? 0) - START) / DAY;

describe('fullChurnPath', () => {
  it('moves the Electra churn every day until the Gloas limit takes hold, then the Gloas churn', () => {
    const path = fullChurnPath(start, 0, START + 20 * DAY, 2 / 3);
    expect(daysTo(path, 2 / 3)).toBeCloseTo(20 + (toMove(2 / 3) - 20 * ELECTRA_PER_DAY) / GLOAS_PER_DAY, 3);
  });

  it('stays on the Electra churn when no Gloas fork is due', () => {
    const path = fullChurnPath(start, 0, null, 2 / 3);
    expect(daysTo(path, 2 / 3)).toBeCloseTo(toMove(2 / 3) / ELECTRA_PER_DAY, 3);
  });

  it('runs until the highest share it is asked for', () => {
    const path = fullChurnPath(start, 0, START + 20 * DAY, 0.75);
    expect(daysTo(path, 0.75)).toBeCloseTo(20 + (toMove(0.75) - 20 * ELECTRA_PER_DAY) / GLOAS_PER_DAY, 3);
    expect(path.at(-1)?.[1]).toBeGreaterThanOrEqual(0.75);
  });

  it('adds what stake on 0x02 gains besides, on both sides of the raise', () => {
    const path = fullChurnPath(start, 30_000, START + 20 * DAY, 2 / 3);
    const beforeRaise = 20 * (ELECTRA_PER_DAY + 30_000);
    expect(daysTo(path, 2 / 3)).toBeCloseTo(20 + (toMove(2 / 3) - beforeRaise) / (GLOAS_PER_DAY + 30_000), 3);
  });

  it("never crosses while Electra's balance churn stays under its activation and exit cap", () => {
    const path = fullChurnPath({ seconds: START, compoundingEth: 500_000, totalEth: 1_000_000 }, 0, null, 2 / 3);
    expect(crossing(path, 2 / 3)).toBeNull();
  });
});

describe('crossingAtPace', () => {
  it('extends the pace in a straight line', () => {
    expect(((crossingAtPace([START, 0.49], 0.002, 2 / 3) ?? 0) - START) / DAY).toBeCloseTo((2 / 3 - 0.49) / 0.002, 3);
  });

  it('is already there when the share is past the target', () => {
    expect(crossingAtPace([START, 0.8], 0.002, 0.75)).toBe(START);
  });

  it('never gets there without a rising pace', () => {
    expect(crossingAtPace([START, 0.49], 0, 0.75)).toBeNull();
    expect(crossingAtPace([START, 0.49], -0.001, 0.75)).toBeNull();
  });
});

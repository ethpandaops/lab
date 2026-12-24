import type { Flow } from './simulation';

const GWEI = 1e9;
const DAY_MS = 86_400_000;
const MONTH_DAYS = 30;
/** Days of deposits and of exits the expected paces look back over */
export const DEPOSIT_DAYS = 90;
export const EXIT_DAYS = 365;

/** What moved on a day, in Gwei */
interface Moved {
  day: string | undefined;
  gwei: number;
}

/** ETH a day over the last `days` days up to `day` */
function pace(moved: Moved[], day: string, days: number): number {
  const from = new Date(Date.parse(day) - (days - 1) * DAY_MS).toISOString().slice(0, 10);
  return moved.reduce((sum, m) => sum + (m.day && m.day >= from && m.day <= day ? m.gwei : 0), 0) / GWEI / days;
}

/** Deposits hold their pace over a quarter better than over a month */
export const depositFlow = (moved: Moved[], day: string): Flow => ({
  expected: pace(moved, day, DEPOSIT_DAYS),
  lastMonth: pace(moved, day, MONTH_DAYS),
});

/** Bursts of exits fade, so they are expected halfway between the last month's pace and the last year's */
export function exitFlow(moved: Moved[], day: string): Flow {
  const lastMonth = pace(moved, day, MONTH_DAYS);
  return { expected: (lastMonth + pace(moved, day, EXIT_DAYS)) / 2, lastMonth };
}

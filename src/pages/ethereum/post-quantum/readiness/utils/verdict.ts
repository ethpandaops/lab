/** "4 days", "3 weeks": a span of days, rounded to whole weeks from two weeks up */
export function formatSpan(days: number): string {
  const abs = Math.abs(days);
  if (abs < 14) {
    const whole = Math.max(1, Math.round(abs));
    return `${whole} ${whole === 1 ? 'day' : 'days'}`;
  }
  return `${Math.round(abs / 7)} weeks`;
}

export const HOUR = 3600;
export const DAY = 86_400;

/** A time of day where the reader is, as "13:58" */
export const formatClock = (time: number): string =>
  new Date(time * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** "Dec 31": a UTC day, or with `isLocal` the day of a moment where the reader is */
export const formatDate = (time: number, isLocal = false): string =>
  new Date(time * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(!isLocal && { timeZone: 'UTC' }),
  });

/**
 * What a column covers: "Dec 31", "Dec 3 – Dec 9 2026" when the axis spans most of a year, or "Dec 31, 06:00 – 12:00"
 * for hours, without the day on an axis of one day.
 */
export function formatSpan({ from, to }: { from: number; to: number }, axisSeconds: number): string {
  if ((to - from) % DAY !== 0) {
    const clock = `${formatClock(from)} – ${formatClock(to)}`;
    return axisSeconds <= 2 * DAY ? clock : `${formatDate(from, true)}, ${clock}`;
  }
  const last = to - DAY;
  const year = axisSeconds > 300 * DAY ? ` ${new Date(last * 1000).getUTCFullYear()}` : '';
  return (last > from ? `${formatDate(from)} – ${formatDate(last)}` : formatDate(last)) + year;
}

/** `count` neighbours at a time, counted back from the newest, so only the oldest group can be smaller */
export function groupFromNewest<T>(list: readonly T[], count: number): T[][] {
  const groups: T[][] = [];
  for (let end = list.length; end > 0; end -= count) groups.unshift(list.slice(Math.max(0, end - count), end));
  return groups;
}

export interface AxisTick {
  time: number;
  label: string;
}

/** Labels for a time axis: clock times where the reader is on one of a day, else UTC days or months */
export function axisTicks(from: number, to: number, isDay: boolean, isPhone: boolean): AxisTick[] {
  const ticks: AxisTick[] = [];
  if (isDay) {
    const every = isPhone ? 6 : 3;
    for (let time = Math.ceil(from / HOUR) * HOUR; time < to; time += HOUR) {
      if (new Date(time * 1000).getHours() % every === 0) ticks.push({ time, label: formatClock(time) });
    }
    return ticks;
  }
  const days = (to - from) / DAY;
  if (days <= 92) {
    const every = days <= 7 ? (isPhone ? 2 : 1) : days <= 31 ? (isPhone ? 7 : 5) : isPhone ? 21 : 14;
    for (let day = to - (1 + every) * DAY; day >= from; day -= every * DAY) {
      ticks.unshift({ time: day + DAY / 2, label: formatDate(day) });
    }
    return ticks;
  }
  const every = days > 400 ? (isPhone ? 4 : 2) : isPhone ? 3 : 1;
  const first = new Date(from * 1000);
  for (let month = first.getUTCMonth() + 1; ; month += every) {
    const date = new Date(Date.UTC(first.getUTCFullYear(), month, 1));
    if (date.getTime() / 1000 >= to) return ticks;
    const name = date.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    const isNewYear = date.getUTCMonth() < every;
    ticks.push({
      time: date.getTime() / 1000,
      label: isNewYear ? `${name} '${String(date.getUTCFullYear()).slice(-2)}` : name,
    });
  }
}

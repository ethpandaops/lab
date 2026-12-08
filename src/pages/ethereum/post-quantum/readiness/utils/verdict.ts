const DAY = 86_400;

export interface ScheduleCheck {
  label: string;
  share: number;
  /** When the range's pace reaches the share, in Unix seconds; null when it never does */
  atPace: number | null;
  /** The date the schedule names, as YYYY-MM-DD */
  due: string;
  /** Days the pace arrives after `due`, negative when before; null when it never arrives */
  daysLate: number | null;
  /** Share a day it takes from `from` to reach the share by `due`; null when `due` has passed */
  neededPerDay: number | null;
}

/**
 * Each target against the day a schedule names for it: how late the pace arrives and the pace that would make it, from
 * a share at `from` (Unix seconds).
 */
export function checkSchedule(
  targets: Array<{ label: string; share: number; atPace: number | null }>,
  due: Record<string, string>,
  from: { seconds: number; share: number }
): ScheduleCheck[] {
  return targets.flatMap(target => {
    const day = due[target.label];
    if (!day) return [];
    const dueSeconds = Date.parse(`${day}T00:00:00Z`) / 1000;
    const daysLeft = (dueSeconds - from.seconds) / DAY;
    return [
      {
        ...target,
        due: day,
        daysLate: target.atPace === null ? null : (target.atPace - dueSeconds) / DAY,
        neededPerDay: daysLeft > 0 ? Math.max(0, target.share - from.share) / daysLeft : null,
      },
    ];
  });
}

/** "4 days", "3 weeks": a span of days, rounded to whole weeks from two weeks up */
export function formatSpan(days: number): string {
  const abs = Math.abs(days);
  if (abs < 14) {
    const whole = Math.max(1, Math.round(abs));
    return `${whole} ${whole === 1 ? 'day' : 'days'}`;
  }
  return `${Math.round(abs / 7)} weeks`;
}

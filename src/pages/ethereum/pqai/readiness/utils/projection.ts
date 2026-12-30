import { consolidationChurnEth, EPOCHS_PER_DAY } from '@/utils/churn';

const DAY = 86_400;
const MAX_DAYS = 10 * 365;

export interface ShareTarget {
  label: string;
  share: number;
}

/** Shares of stake on compounding credentials that Francesco D'Amato's estimate at ACDT #106 dated */
export const SHARE_TARGETS: ShareTarget[] = [
  { label: '⅔', share: 2 / 3 },
  { label: '75%', share: 0.75 },
  { label: '90%', share: 0.9 },
];

/** A share of stake with what it takes to get there */
export interface Threshold extends ShareTarget {
  remainingEth: number;
  /** When stake on 0x02 gets there at the range's pace, and at full churn, in Unix seconds; null when it never does */
  atPace: number | null;
  atChurn: number | null;
  /** How much later the pace gets there than full churn does; null when it never does */
  daysBehind: number | null;
}

/** A share of stake at a moment, in Unix seconds */
export type SharePoint = [seconds: number, share: number];

export interface ProjectionStart {
  /** Unix seconds of the last observed snapshot */
  seconds: number;
  /** Active effective balance behind compounding credentials, in ETH */
  compoundingEth: number;
  /** All active effective balance, in ETH */
  totalEth: number;
}

/**
 * The compounding share, one point a day, if every epoch's consolidation churn were used while total stake holds still.
 * `otherEthPerDay` is what stake on 0x02 gains besides, from deposits and switches, less exits and the churn that merges
 * validators already on it. Churn follows Electra until `raisedSeconds`, then Gloas.
 * Ends on the first day at or past `untilShare`, or after ten years when the churn can't get there.
 */
export function fullChurnPath(
  start: ProjectionStart,
  otherEthPerDay: number,
  raisedSeconds: number | null,
  untilShare: number
): SharePoint[] {
  const { totalEth } = start;
  let compounding = start.compoundingEth;
  let seconds = start.seconds;
  const path: SharePoint[] = [[seconds, compounding / totalEth]];
  for (let day = 0; day < MAX_DAYS && compounding / totalEth < untilShare; day++) {
    const fork = raisedSeconds !== null && seconds >= raisedSeconds ? 'gloas' : 'electra';
    const churn = consolidationChurnEth(totalEth, fork) * EPOCHS_PER_DAY;
    compounding = Math.min(totalEth, Math.max(0, compounding + churn + otherEthPerDay));
    seconds += DAY;
    path.push([seconds, compounding / totalEth]);
  }
  return path;
}

/** When a path first reaches `share`, interpolated within the day; null when it never does */
export function crossing(path: SharePoint[], share: number): number | null {
  const at = path.findIndex(([, value]) => value >= share);
  if (at === -1) return null;
  const point = path[at];
  const previous = path[at - 1];
  if (!point) return null;
  if (!previous) return point[0];
  return previous[0] + ((share - previous[1]) / (point[1] - previous[1])) * (point[0] - previous[0]);
}

/**
 * When a straight line from `from` at `perDay` share a day reaches `share`: `from`'s time when it is already there,
 * null when the line never rises to it.
 */
export function crossingAtPace(from: SharePoint, perDay: number, share: number): number | null {
  if (from[1] >= share) return from[0];
  if (perDay <= 0) return null;
  return from[0] + ((share - from[1]) / perDay) * DAY;
}

/** "Dec 29", the UTC day a time falls on */
export function formatDay(seconds: number): string {
  return new Date(seconds * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** "14:00", the UTC time of day */
export function formatTime(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(11, 16);
}

/** An operator's name without the one it had before */
export function shortName(name: string): string {
  return name.replace(/ \(formerly .*\)$/, '');
}

/** Active validators from the snapshot to the fork, and after it */
export interface Timeline {
  /** Validators on each day before anything merges */
  days: Array<{ day: string; validators: number }>;
  /** Validators after the fork, one count per run */
  after: number[];
  /** The middle run's count */
  median: number;
}

export interface ForkTimelineProps {
  timeline: Timeline;
  pinned: Timeline | null;
  /** Forks to mark, with whether a date is only expected */
  forks: Array<{ day: string; name: string; expected: boolean }>;
}
